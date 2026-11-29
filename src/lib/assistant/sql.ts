/**
 * Splits a SQL file into statements, because Neon's HTTP client sends one at a time.
 * A statement ends at a semicolon at the end of a line. Whole-line comments are removed.
 */
export function splitStatements(sql: string): string[] {
  return sql
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;[ \t]*(?:\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}
