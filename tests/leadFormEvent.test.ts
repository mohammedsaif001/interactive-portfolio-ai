import { describe, expect, it, vi } from "vitest";
import { onLeadFormRequest, requestLeadForm } from "@/lib/leadFormEvent";

describe("lead form requests", () => {
  it("tells a listener that the form was asked for", () => {
    const target = new EventTarget();
    const handler = vi.fn();
    onLeadFormRequest(handler, target);
    requestLeadForm(target);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("stops telling a listener once it unsubscribes", () => {
    const target = new EventTarget();
    const handler = vi.fn();
    const stop = onLeadFormRequest(handler, target);
    stop();
    requestLeadForm(target);
    expect(handler).not.toHaveBeenCalled();
  });
});
