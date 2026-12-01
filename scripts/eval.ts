// Answer tests against the real search and model. They use your Gemini quota.
//
//   npm run eval                          every case
//   npm run eval -- --case hr-joining     one case, or a category such as "hr" (comma-separated for several)
//   npm run eval -- --retrieval-only      check the search only, with no chat model calls
//   npm run eval -- --delay 10000         wait between cases, in milliseconds (default 6000)
//   npm run eval -- --mode full           put every knowledge chunk in the prompt instead of searching
//
// The report is written to evals/report.md (evals/report-full.md in full mode). Chats are not saved
// and visitor limits are not counted, because this calls the chat logic directly.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { profile } from "@/constants";
import { buildBasicFacts } from "@/lib/assistant/basicFacts";
import { chunkMarkdown } from "@/lib/assistant/chunk";
import { checkAnswer, checkRetrieval, formatReport, isQuotaError, parseCases, parseEvalArgs, selectCases, summarize, type EvalCase, type EvalOptions, type EvalResult } from "@/lib/assistant/evals";
import { maskContacts } from "@/lib/assistant/mask";
import { retrieve } from "@/lib/assistant/retrieve";
import { runChat, type ChatResult } from "@/lib/assistant/runChat";
import type { ChatEvent, Match } from "@/lib/assistant/types";
import { embedQueries, streamModel } from "@/lib/server/gemini";
import { searchIndex } from "@/lib/server/pinecone";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function allChunks(): Match[] {
  return readdirSync("knowledge")
    .filter((file) => file.endsWith(".md"))
    .flatMap((file) => chunkMarkdown(file.replace(/\.md$/, ""), readFileSync(join("knowledge", file), "utf8")))
    .map((chunk) => ({ ...chunk, score: 1 }));
}

/** Names the failure without printing a service's message, which could repeat request details. */
const describe = (error: unknown): string => {
  if (error instanceof AggregateError) return error.errors.map(describe).join(", ");
  const { name = "Error", status } = (error ?? {}) as { name?: string; status?: number };
  return status ? `${name} ${status}` : name;
};

async function runCase(c: EvalCase, options: EvalOptions): Promise<EvalResult> {
  const started = Date.now();
  const errors: { stage: string; error: unknown }[] = [];
  const search =
    options.mode === "full"
      ? async () => allChunks()
      : (messages: Parameters<typeof retrieve>[0]) => retrieve(messages, { embed: embedQueries, search: searchIndex });
  const base = { id: c.id, category: c.category, question: c.messages.at(-1)!.text };
  const failed = (answer: string, chunkIds: string[]): EvalResult => ({
    ...base,
    status: errors.every((e) => isQuotaError(e.error)) && errors.length > 0 ? "quota" : "error",
    answer,
    chunkIds,
    problems: errors.map((e) => `${e.stage} failed: ${describe(e.error)}`),
    model: null,
    ms: Date.now() - started,
  });
  const done = (answer: string, chunkIds: string[], problems: string[], model: string | null, tokens?: EvalResult["tokens"]): EvalResult => ({
    ...base,
    status: problems.length ? "fail" : "pass",
    answer,
    chunkIds,
    problems,
    model,
    ms: Date.now() - started,
    tokens,
  });
  // In full mode every chunk is given to the model, so there is no retrieval to check.
  const retrievalProblems = (ids: string[]) => (options.mode === "full" ? [] : checkRetrieval(c.expectChunks, ids));

  if (options.retrievalOnly) {
    try {
      // Masked as in the chat, so the search sees the same text.
      const messages = c.messages.map(({ role, text }) => ({ role, text: maskContacts(text, [profile.email]) }));
      const ids = (await search(messages)).map((m) => m.id);
      return done("", ids, retrievalProblems(ids), null);
    } catch (error) {
      errors.push({ stage: "retrieval", error });
      return failed("", []);
    }
  }

  let tokens: EvalResult["tokens"];
  const chat = runChat(
    { chatId: "00000000-0000-4000-8000-000000000000", ref: "", messages: c.messages },
    {
      retrieve: search,
      stream: (model, system, messages, signal) => streamModel(model, system, messages, signal, (usage) => (tokens = usage)),
      models: [process.env.GEMINI_MODEL, process.env.GEMINI_FALLBACK_MODEL].filter((m): m is string => Boolean(m)),
      basicFacts: buildBasicFacts(profile),
      allowedEmails: [profile.email],
      signal: new AbortController().signal,
      // The tests wait longer than a visitor would, so a slow search is not counted as a wrong answer.
      retrievalTimeoutMs: 30_000,
      logError: (stage, error) => errors.push({ stage, error }),
    },
  );

  const events: ChatEvent[] = [];
  let step = await chat.next();
  while (!step.done) {
    events.push(step.value);
    step = await chat.next();
  }
  const result: ChatResult = step.value;
  // Any logged error means the answer was not produced the normal way.
  if (errors.length > 0 || events.at(-1)?.type !== "done") return failed(result.answer, result.chunkIds);
  return done(result.answer, result.chunkIds, [...retrievalProblems(result.chunkIds), ...checkAnswer(c, result)], result.model, tokens);
}

async function main() {
  const options = parseEvalArgs(process.argv.slice(2));
  const cases = selectCases(parseCases(JSON.parse(readFileSync("evals/cases.json", "utf8"))), options.only);
  const file = options.mode === "full" ? "evals/report-full.md" : "evals/report.md";
  const results: EvalResult[] = [];

  for (const [i, c] of cases.entries()) {
    if (i > 0) await sleep(options.delayMs);
    const result = await runCase(c, options);
    results.push(result);
    console.log(`${i + 1}/${cases.length} ${result.status.padEnd(5)} ${c.id}${result.problems.length ? `: ${result.problems.join("; ")}` : ""}`);
    // Written after every case, so an interrupted run keeps what it has.
    writeFileSync(file, formatReport(results, options));
  }

  const s = summarize(results);
  console.log(`\n${s.pass} passed, ${s.fail} failed, ${s.quota} quota errors, ${s.error} service errors. Report: ${file}`);
  if (s.pass !== results.length) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? `${error.name}: ${error.message}` : "The answer tests failed.");
  process.exitCode = 1;
});
