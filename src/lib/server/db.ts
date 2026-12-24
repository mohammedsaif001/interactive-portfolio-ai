import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { requireEnv } from "./env";

let sql: NeonQueryFunction<false, false> | undefined;

/** The Neon client. Tagged values and query() parameters are sent apart from the SQL text. */
export const db = () => (sql ??= neon(requireEnv("DATABASE_URL")));
