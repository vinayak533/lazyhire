import { config } from "dotenv";
import { sql } from "drizzle-orm";
import { openDatabase } from "../lib/db/connection";

config({ path: ".env.local", quiet: true });

async function main() {
  const { db, client } = openDatabase();
  try {
    const row = await db.get<{ ok: number }>(sql`select 1 as ok`);
    if (Number(row?.ok) !== 1) throw new Error("Drizzle libSQL connection failed");
    const result = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('jobs_cache', 'career_briefs', 'applications', 'users', 'sessions', 'audit_logs')",
    );
    const names = new Set(result.rows.map((table) => String(table.name)));
    const required = [
      "jobs_cache",
      "career_briefs",
      "applications",
      "users",
      "sessions",
      "audit_logs",
    ];
    const target = process.env.TURSO_DATABASE_URL ? "Turso" : "local SQLite";
    console.log(
      `Drizzle + ${target} connection OK. Core tables: ${
        required.every((name) => names.has(name))
          ? "present"
          : "missing; run npm run db:migrate"
      }.`,
    );
  } finally {
    client.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
