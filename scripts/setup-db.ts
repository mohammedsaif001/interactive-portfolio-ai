// Creates any missing database tables. Run: npm run db:setup
import { readFileSync } from "node:fs";
import { splitStatements } from "@/lib/assistant/sql";
import { db } from "@/lib/server/db";

async function main() {
  const sql = db();
  const statements = splitStatements(readFileSync("scripts/schema.sql", "utf8"));
  // One transaction, so that a failure leaves nothing half made.
  await sql.transaction(statements.map((statement) => sql.query(statement)));

  const rows = await sql`select table_name from information_schema.tables where table_schema = current_schema() order by table_name`;
  console.log(`Ran ${statements.length} statements. Tables: ${rows.map((row) => row.table_name).join(", ")}.`);
}

main().catch((error: unknown) => {
  // A database message could repeat the connection string, so any URL in it is hidden.
  const message = error instanceof Error ? `${error.name}: ${error.message}` : "Database setup failed.";
  console.error(message.replace(/postgres(ql)?:\/\/\S+/gi, "[connection string]"));
  process.exitCode = 1;
});
