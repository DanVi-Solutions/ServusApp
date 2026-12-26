import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "@jest/globals";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../prisma/migrations");

const allMigrationsSql = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => readFileSync(path.join(MIGRATIONS_DIR, entry.name, "migration.sql"), "utf8"))
  .join("\n");

const tablesMatching = (pattern) => new Set([...allMigrationsSql.matchAll(pattern)].map(([, table]) => table));

describe("Row Level Security", () => {
  test("every table created by a migration has RLS enabled", () => {
    const created = tablesMatching(/CREATE TABLE\s+"(\w+)"/g);
    const secured = tablesMatching(/ALTER TABLE\s+"(\w+)"\s+ENABLE ROW LEVEL SECURITY/g);

    expect(created.size).toBeGreaterThan(0);
    expect([...created].filter((table) => !secured.has(table))).toEqual([]);
  });
});
