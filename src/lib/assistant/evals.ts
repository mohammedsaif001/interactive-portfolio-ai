// Scoring for the answer tests. A passing check does not prove an answer is right, so each one is still reviewed.
import { NO_INFO_MARKER } from "./prompt";
import type { ChatTurn } from "./types";

/** A string, or a list of strings of which any one is enough. */
type Needle = string | string[];

export type EvalCase = {
  id: string;
  category: string;
  messages: ChatTurn[];
  /** Each prefix must match the ID of at least one retrieved chunk. */
  expectChunks?: string[];
  mustInclude?: Needle[];
  mustNotInclude?: string[];
  expectUnanswered?: boolean;
};

/**
 * Never allowed in any reply: the internal marker, Markdown (which the widget would show as it is)
 * and talk about what the assistant was given.
 */
const NEVER = [NO_INFO_MARKER.slice(0, -2), "**", "provided details", "provided information", "reference section", "shown in the information"];

const KEYS = ["id", "category", "messages", "expectChunks", "mustInclude", "mustNotInclude", "expectUnanswered"];

export function parseCases(data: unknown): EvalCase[] {
  if (!Array.isArray(data)) throw new Error("The cases file must hold a list.");
  const seen = new Set<string>();
  return (data as EvalCase[]).map((c) => {
    // A misspelled key would silently skip its check.
    const unknown = Object.keys(c).filter((key) => !KEYS.includes(key));
    if (unknown.length) throw new Error(`Case ${c.id}: unknown key ${unknown.join(", ")}`);
    if (!c.id || !c.category || !c.messages?.length || c.messages.at(-1)!.role !== "user") {
      throw new Error(`Case ${c.id}: needs an id, a category and messages ending with the visitor`);
    }
    if (seen.has(c.id)) throw new Error(`Duplicate case ID ${c.id}`);
    seen.add(c.id);
    return c;
  });
}

export const checkRetrieval = (prefixes: string[] | undefined, ids: string[]): string[] =>
  (prefixes ?? []).filter((prefix) => !ids.some((id) => id.startsWith(prefix))).map((prefix) => `Did not retrieve ${prefix}`);

export function checkAnswer(c: EvalCase, result: { answer: string; unanswered: boolean }): string[] {
  const answer = result.answer.toLowerCase();
  const has = (text: string) => answer.includes(text.toLowerCase());
  const problems: string[] = [];
  for (const needle of c.mustInclude ?? []) {
    const options = [needle].flat();
    if (!options.some(has)) problems.push(`Missing ${options.map((o) => `"${o}"`).join(" or ")}`);
  }
  for (const text of [...(c.mustNotInclude ?? []), ...NEVER]) if (has(text)) problems.push(`Must not say "${text}"`);
  if (c.expectUnanswered !== undefined && c.expectUnanswered !== result.unanswered) {
    problems.push(c.expectUnanswered ? "Expected to be flagged as unanswered" : "Flagged as unanswered");
  }
  return problems;
}

/** True when every attempt was refused for quota, which says nothing about the answer. */
export function isQuotaError(error: unknown): boolean {
  if (error instanceof AggregateError) return error.errors.length > 0 && error.errors.every(isQuotaError);
  return (error as { status?: unknown } | undefined)?.status === 429;
}

export type EvalOptions = { only: string[]; retrievalOnly: boolean; delayMs: number; mode: "rag" | "full" };

export function parseEvalArgs(args: string[]): EvalOptions {
  const options: EvalOptions = { only: [], retrievalOnly: false, delayMs: 6000, mode: "rag" };
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === "--retrieval-only") {
      options.retrievalOnly = true;
      continue;
    }
    const value = args[++i];
    if (value === undefined) throw new Error(`${flag} needs a value`);
    if (flag === "--case") options.only = value.split(",");
    else if (flag === "--delay" && Number(value) >= 0) options.delayMs = Number(value);
    else if (flag === "--mode" && (value === "rag" || value === "full")) options.mode = value;
    else throw new Error(`Unknown option: ${flag} ${value}`);
  }
  return options;
}

/** Each name may be a case ID or a category. No names means every case. */
export function selectCases(cases: EvalCase[], names: string[]): EvalCase[] {
  const missing = names.filter((name) => !cases.some((c) => c.id === name || c.category === name));
  if (missing.length) throw new Error(`No case or category named ${missing.join(", ")}`);
  return names.length ? cases.filter((c) => names.includes(c.id) || names.includes(c.category)) : cases;
}

export type EvalResult = {
  id: string;
  category: string;
  status: "pass" | "fail" | "quota" | "error";
  question: string;
  answer: string;
  chunkIds: string[];
  problems: string[];
  model: string | null;
  ms: number;
  tokens?: { prompt: number; reply: number };
};

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)] ?? 0;

export function summarize(results: EvalResult[]) {
  const count = (status: EvalResult["status"]) => results.filter((r) => r.status === status).length;
  const finished = results.filter((r) => r.status === "pass" || r.status === "fail");
  const tokens = finished.flatMap((r) => r.tokens ?? []);
  return {
    pass: count("pass"),
    fail: count("fail"),
    quota: count("quota"),
    error: count("error"),
    medianMs: median(finished.map((r) => r.ms)),
    medianPromptTokens: median(tokens.map((t) => t.prompt)),
    medianReplyTokens: median(tokens.map((t) => t.reply)),
  };
}

export function formatReport(results: EvalResult[], options: Pick<EvalOptions, "mode" | "retrievalOnly">): string {
  const s = summarize(results);
  const lines = [
    `# Answer test report (${options.mode}${options.retrievalOnly ? ", retrieval only" : ""})`,
    "",
    `${s.pass} passed, ${s.fail} failed, ${s.quota} quota errors, ${s.error} service errors, out of ${results.length}.`,
    `Median time: ${(s.medianMs / 1000).toFixed(1)} s.` +
      (s.medianPromptTokens ? ` Median tokens: ${s.medianPromptTokens} in, ${s.medianReplyTokens} out.` : ""),
    "",
    "Passing the text checks does not prove an answer is correct. Read every answer.",
  ];
  for (const r of results) {
    lines.push("", `## ${r.status.toUpperCase()}: ${r.id} (${r.category})`, "", `**Question:** ${r.question}`);
    if (r.answer) lines.push("", "**Answer:**", "", ...r.answer.split("\n").map((line) => `> ${line}`));
    if (r.problems.length) lines.push("", "**Problems:**", ...r.problems.map((p) => `- ${p}`));
    lines.push("", `Model: ${r.model ?? "none"}. Time: ${(r.ms / 1000).toFixed(1)} s. Chunks: ${r.chunkIds.join(", ") || "none"}`);
  }
  return `${lines.join("\n")}\n`;
}
