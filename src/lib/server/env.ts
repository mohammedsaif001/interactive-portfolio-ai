import "server-only";

/** Reads a required setting when it is used, so a build without keys still works. */
export function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  // Name the setting only. Its value must never reach a log.
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}
