import "server-only";

/**
 * Records what failed, without messages from services: they can repeat visitor text.
 * Only the error type and status code are written.
 */
export function logError(stage: string, error: unknown): void {
  // `stage` is a fixed word chosen by our code, never visitor text.
  const causes = error instanceof AggregateError ? error.errors : [error];
  const summary = causes.map((cause) => {
    const { name = "Error", status } = (cause ?? {}) as { name?: string; status?: number };
    return status ? `${name} ${status}` : name;
  });
  console.error(`[chat] ${stage} failed: ${summary.join(", ")}`);
}
