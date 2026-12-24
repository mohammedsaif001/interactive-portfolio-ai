import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { splitStatements } from "@/lib/assistant/sql";

describe("splitStatements", () => {
  it("splits on the semicolon that ends a line and removes comment lines", () => {
    const sql = "-- a note; with a semicolon\r\ncreate table a (\r\n  x text default ';'\r\n);\r\n\r\ncreate table b (y int);\r\n";

    expect(splitStatements(sql)).toEqual(["create table a (\n  x text default ';'\n)", "create table b (y int)"]);
  });

  it("keeps a last statement that has no semicolon", () => {
    expect(splitStatements("select 1;\nselect 2")).toEqual(["select 1", "select 2"]);
  });
});

describe("scripts/schema.sql", () => {
  const statements = splitStatements(readFileSync("scripts/schema.sql", "utf8"));

  it("creates the four tables", () => {
    const tables = statements.flatMap((s) => /^create table if not exists (\w+)/.exec(s)?.[1] ?? []);

    expect(tables).toEqual(["chats", "messages", "leads", "usage"]);
  });

  it("only creates things that are missing, so it can run again without losing data", () => {
    for (const statement of statements) expect(statement).toMatch(/^create (table|index) if not exists /);
  });
});
