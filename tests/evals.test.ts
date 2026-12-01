import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chunkMarkdown } from "@/lib/assistant/chunk";
import { MAX_MESSAGE_CHARS } from "@/lib/assistant/config";
import { checkAnswer, checkRetrieval, formatReport, isQuotaError, parseCases, parseEvalArgs, selectCases, type EvalCase } from "@/lib/assistant/evals";

const base: EvalCase = { id: "a", category: "basics", messages: [{ role: "user", text: "Q" }] };

describe("checkRetrieval", () => {
  it("needs a retrieved ID for every expected prefix", () => {
    const ids = ["project-agent-sdk#links", "experience#nviera-technologies"];

    expect(checkRetrieval(["project-agent-sdk#", "experience#nviera"], ids)).toEqual([]);
    expect(checkRetrieval(["hr-and-logistics#", "experience#"], ids)).toEqual(["Did not retrieve hr-and-logistics#"]);
    expect(checkRetrieval(undefined, [])).toEqual([]);
  });
});

describe("checkAnswer", () => {
  const check = (answer: string, extra: Partial<EvalCase> = {}, unanswered = false) => checkAnswer({ ...base, ...extra }, { answer, unanswered });

  it("looks for required text in any letter case, where a list means any one of them", () => {
    expect(check("He is based in BENGALURU.", { mustInclude: ["Bengaluru"] })).toEqual([]);
    expect(check("He lives in Bangalore.", { mustInclude: [["Bengaluru", "Bangalore"]] })).toEqual([]);
    expect(check("He lives in India.", { mustInclude: [["Bengaluru", "Bangalore"]] })).toEqual(['Missing "Bengaluru" or "Bangalore"']);
  });

  it("rejects forbidden text, Markdown and the internal marker in every reply", () => {
    expect(check("His notice period is 30 days.", { mustNotInclude: ["30 days"] })).toEqual(['Must not say "30 days"']);
    expect(check("**Bold** answer")).toEqual(['Must not say "**"']);
    expect(check("No idea [[NO_INFO]]")).toEqual(['Must not say "[[NO_INFO"']);
  });

  it.each([
    ["Query tuning is not shown in the provided details.", "provided details"],
    ["The provided information does not cover it.", "provided information"],
    ["The reference sections list Docker.", "reference section"],
    ["Kubernetes is not shown in the information.", "shown in the information"],
  ])("rejects talk about the assistant's own sources in every reply: %s", (answer, phrase) => {
    expect(check(answer)).toEqual([`Must not say "${phrase}"`]);
  });

  it("compares the missing-information flag only when the case sets it", () => {
    expect(check("x", { expectUnanswered: true }, false)).toEqual(["Expected to be flagged as unanswered"]);
    expect(check("x", { expectUnanswered: false }, true)).toEqual(["Flagged as unanswered"]);
    expect(check("x", {}, true)).toEqual([]);
  });
});

describe("isQuotaError", () => {
  it("is true only when every failure was a quota refusal", () => {
    expect(isQuotaError({ status: 429 })).toBe(true);
    expect(isQuotaError(new AggregateError([{ status: 429 }, { status: 429 }]))).toBe(true);
    expect(isQuotaError(new AggregateError([{ status: 429 }, { status: 503 }]))).toBe(false);
    expect(isQuotaError(new Error("boom"))).toBe(false);
    expect(isQuotaError(undefined)).toBe(false);
  });
});

describe("run options", () => {
  it("reads the options and rejects ones it doesn't know", () => {
    expect(parseEvalArgs([])).toEqual({ only: [], retrievalOnly: false, delayMs: 6000, mode: "rag" });
    expect(parseEvalArgs(["--case", "a,b", "--retrieval-only", "--delay", "0", "--mode", "full"])).toEqual({
      only: ["a", "b"],
      retrievalOnly: true,
      delayMs: 0,
      mode: "full",
    });
    for (const bad of [["--cas", "a"], ["--delay", "soon"], ["--case"], ["--mode", "other"]]) expect(() => parseEvalArgs(bad)).toThrow();
  });

  it("selects cases by ID or category and fails for a name that matches nothing", () => {
    const cases = [base, { ...base, id: "b", category: "salary" }];

    expect(selectCases(cases, [])).toHaveLength(2);
    expect(selectCases(cases, ["salary"]).map((c) => c.id)).toEqual(["b"]);
    expect(() => selectCases(cases, ["zzz"])).toThrow("zzz");
  });

  it("refuses badly formed cases", () => {
    expect(() => parseCases([{ ...base, messages: [] }])).toThrow("a");
    expect(() => parseCases([base, base])).toThrow("Duplicate");
    expect(() => parseCases([{ ...base, mustContain: ["x"] }])).toThrow("mustContain");
  });
});

describe("formatReport", () => {
  it("counts quota and service errors apart from wrong answers, and shows answers and chunks", () => {
    const report = formatReport(
      [
        { id: "p", category: "c", status: "pass", question: "Q1", answer: "A1", chunkIds: ["x#1"], problems: [], model: "m", ms: 900 },
        { id: "f", category: "c", status: "fail", question: "Q2", answer: "A2", chunkIds: [], problems: ["Missing it"], model: "m", ms: 1100 },
        { id: "q", category: "c", status: "quota", question: "Q3", answer: "", chunkIds: [], problems: [], model: null, ms: 10 },
        { id: "e", category: "c", status: "error", question: "Q4", answer: "", chunkIds: [], problems: [], model: null, ms: 10 },
      ],
      { mode: "rag", retrievalOnly: false },
    );

    expect(report).toContain("1 passed, 1 failed, 1 quota errors, 1 service errors");
    expect(report).toContain("A2");
    expect(report).toContain("x#1");
    expect(report).toContain("Missing it");
  });
});

describe("evals/cases.json", () => {
  const cases = parseCases(JSON.parse(readFileSync("evals/cases.json", "utf8")));
  const ids = readdirSync("knowledge")
    .filter((file) => file.endsWith(".md"))
    .flatMap((file) => chunkMarkdown(file.replace(/\.md$/, ""), readFileSync(`knowledge/${file}`, "utf8")).map((c) => c.id));

  it("has 30 to 50 cases across the planned topics", () => {
    expect(cases.length).toBeGreaterThanOrEqual(30);
    expect(cases.length).toBeLessThanOrEqual(50);
    const topics = ["basics", "projects", "difficulties", "skills", "leadership", "hr", "salary", "job-fit", "follow-up", "unknown", "off-topic", "manipulation"];
    expect([...new Set(cases.map((c) => c.category))].sort()).toEqual(topics.sort());
  });

  it("only expects chunks that exist in the knowledge documents", () => {
    for (const c of cases) for (const prefix of c.expectChunks ?? []) expect(ids.some((id) => id.startsWith(prefix)), `${c.id}: ${prefix}`).toBe(true);
  });

  it("includes a long job description that fits the message limit", () => {
    const longest = Math.max(...cases.map((c) => c.messages.at(-1)!.text.length));
    expect(longest).toBeGreaterThan(1500);
    expect(longest).toBeLessThanOrEqual(MAX_MESSAGE_CHARS);
  });
});
