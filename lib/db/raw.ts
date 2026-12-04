import type { InValue } from "@libsql/client/web";
import type { Database } from "./connection";

/**
 * Small helpers for the hand-written SQL the career tutor uses (FTS5, bm25).
 * libSQL returns rows that can be read by column name, so callers type them.
 */
export async function queryAll<T>(db: Database, sql: string, ...args: InValue[]): Promise<T[]> {
  const result = await db.$client.execute({ sql, args });
  return result.rows as unknown as T[];
}

export async function queryOne<T>(db: Database, sql: string, ...args: InValue[]): Promise<T | undefined> {
  return (await queryAll<T>(db, sql, ...args))[0];
}

/** Runs a write and returns how many rows it changed. */
export async function execute(db: Database, sql: string, ...args: InValue[]): Promise<number> {
  const result = await db.$client.execute({ sql, args });
  return result.rowsAffected;
}
