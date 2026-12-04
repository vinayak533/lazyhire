import { config } from "dotenv";
import { migrate } from "drizzle-orm/libsql/migrator";
import { openDatabase } from "../lib/db/connection";

config({ path: ".env.local", quiet: true });

async function main() {
  const { client, db } = openDatabase();
  try {
    await migrate(db, { migrationsFolder: "./drizzle" });
    const target = process.env.TURSO_DATABASE_URL ? "Turso" : "local SQLite";
    console.log(`${target} migrations applied successfully.`);
  } finally {
    client.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
