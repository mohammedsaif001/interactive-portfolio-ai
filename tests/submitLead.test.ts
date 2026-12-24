import { describe, expect, it, vi } from "vitest";
import { alertEmail, sentOrThrow, submitLead, type LeadDeps } from "@/lib/assistant/submitLead";

const form = {
  name: "Asha Recruiter",
  email: "asha@acme.com",
  phone: "+91 98765 43210",
  company: "Acme",
  role: "Senior Engineer",
  message: "Line one\nLine two",
  chatId: "3f2b8c1e-9a4d-4f6b-8c2a-1d5e7f9a0b3c",
  ref: "acme-1",
};

function setup(overrides: Partial<LeadDeps> = {}) {
  const calls: string[] = [];
  const step =
    <A extends unknown[], R>(name: string, result: R) =>
    async (...args: A) => {
      void args;
      calls.push(name);
      return result;
    };
  const deps = {
    checkLimit: vi.fn(overrides.checkLimit ?? step("limit", "ok" as const)),
    save: vi.fn(overrides.save ?? step("save", "7")),
    sendAlert: vi.fn(overrides.sendAlert ?? step("send", undefined)),
    setAlertStatus: vi.fn(overrides.setAlertStatus ?? step("status", undefined)),
    contactEmail: "me@mohammed.test",
    logError: vi.fn(),
  };
  return { deps, calls };
}

describe("submitLead", () => {
  it("checks the limit, saves, sends the alert and records that it was sent, in that order", async () => {
    const { deps, calls } = setup();

    expect(await submitLead(form, deps)).toEqual({ status: 200, body: { ok: true } });
    expect(calls).toEqual(["limit", "save", "send", "status"]);
    expect(deps.save).toHaveBeenCalledWith(form);
    expect(deps.setAlertStatus).toHaveBeenCalledWith("7", "sent");
  });

  it("rejects invalid details before counting or saving anything", async () => {
    const { deps, calls } = setup();

    expect(await submitLead({ ...form, email: "nope" }, deps)).toEqual({ status: 400, body: { ok: false, error: "invalid" } });
    expect(await submitLead(undefined, deps)).toEqual({ status: 400, body: { ok: false, error: "invalid" } });
    expect(calls).toEqual([]);
  });

  it("tells spam it succeeded without counting, saving or sending", async () => {
    const { deps, calls } = setup();

    expect(await submitLead({ ...form, website: "http://spam.test" }, deps)).toEqual({ status: 200, body: { ok: true } });
    expect(calls).toEqual([]);
  });

  it("saves and sends nothing over the limit, and gives the email address", async () => {
    const { deps } = setup({ checkLimit: async () => "limit" });

    expect(await submitLead(form, deps)).toEqual({ status: 429, body: { ok: false, error: "limit", email: "me@mohammed.test" } });
    expect(deps.save).not.toHaveBeenCalled();
    expect(deps.sendAlert).not.toHaveBeenCalled();
  });

  it.each(["checkLimit", "save"] as const)("never shows false success when %s fails", async (failing) => {
    const { deps } = setup({ [failing]: async () => Promise.reject(new Error("db down")) });

    expect(await submitLead(form, deps)).toEqual({ status: 503, body: { ok: false, error: "failed", email: "me@mohammed.test" } });
    expect(deps.sendAlert).not.toHaveBeenCalled();
    expect(deps.logError).toHaveBeenCalledWith("lead save", expect.any(Error));
  });

  it("still reports success when the email fails after saving, and records the failure", async () => {
    const { deps } = setup({ sendAlert: async () => Promise.reject(new Error("mail down")) });

    expect(await submitLead(form, deps)).toEqual({ status: 200, body: { ok: true } });
    expect(deps.setAlertStatus).toHaveBeenCalledWith("7", "failed");
    expect(deps.logError).toHaveBeenCalledWith("lead alert", expect.any(Error));
  });

  it("still reports success when the alert status cannot be recorded", async () => {
    const { deps } = setup({ setAlertStatus: async () => Promise.reject(new Error("db down")) });

    expect(await submitLead(form, deps)).toEqual({ status: 200, body: { ok: true } });
    expect(deps.logError).toHaveBeenCalledWith("lead status", expect.any(Error));
  });
});

describe("alertEmail", () => {
  it("lists every field, the link tag and the chat ID as plain text", () => {
    const { subject, text } = alertEmail(form);

    expect(subject).toBe("Portfolio lead: Asha Recruiter (Acme)");
    for (const value of Object.values(form)) expect(text).toContain(value);
  });

  it("says when a field was left empty", () => {
    const { subject, text } = alertEmail({ ...form, company: "", phone: "", chatId: "", ref: "" });

    expect(subject).toBe("Portfolio lead: Asha Recruiter");
    expect(text).toContain("Phone: -");
    expect(text).toContain("Chat ID: -");
  });
});

describe("sentOrThrow", () => {
  it("throws when Resend returns an error instead of throwing one", () => {
    let thrown: unknown;
    try {
      sentOrThrow({ data: null, error: { name: "validation_error", statusCode: 403, message: "to asha@acme.com refused" } });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toMatchObject({ name: "validation_error", status: 403 });
    // The message can repeat addresses, so it is not carried over.
    expect((thrown as Error).message).not.toContain("asha@acme.com");
  });

  it("accepts a successful send", () => {
    expect(() => sentOrThrow({ data: { id: "1" }, error: null })).not.toThrow();
  });
});
