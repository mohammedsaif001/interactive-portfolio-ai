import type { ChatEvent } from "./types";

/** Reads a request body as text. Returns null as soon as it is known to be over the limit. */
export async function readBody(request: Request, maxBytes: number): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  if (!request.body) return "";

  // The header can be missing or wrong, so the bytes are counted too.
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** Returns undefined for text that is not valid JSON, which validation then rejects. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Streams chat events, one JSON object per line. If the visitor leaves, the work is aborted and
 * then run to its end, so that `onResult` still gets the partial result.
 */
export function ndjsonResponse<R>(
  events: AsyncGenerator<ChatEvent, R>,
  abort: AbortController,
  onResult?: (result: R) => void,
): Response {
  const encoder = new TextEncoder();
  const line = (event: ChatEvent) => encoder.encode(`${JSON.stringify(event)}\n`);
  let cancelled = false;
  let reported = false;

  const next = async () => {
    const step = await events.next();
    if (step.done && !reported && step.value !== undefined) {
      reported = true;
      onResult?.(step.value);
    }
    return step;
  };

  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const step = await next();
        if (cancelled) return;
        if (step.done) controller.close();
        else controller.enqueue(line(step.value));
      } catch {
        // Internal error details never reach the browser.
        if (cancelled) return;
        controller.enqueue(line({ type: "interrupted" }));
        controller.close();
      }
    },
    async cancel() {
      cancelled = true;
      abort.abort();
      try {
        while (!(await next()).done);
      } catch {
        // The work failed while being stopped. There is nobody left to tell.
      }
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      // no-transform also stops compression from holding the stream back.
      "Cache-Control": "no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
