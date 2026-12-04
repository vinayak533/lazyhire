import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { createClient as createRemoteClient, type Client, type Config } from "@libsql/client/web";
import { drizzle } from "drizzle-orm/libsql/web";
import * as schema from "./schema";

/**
 * Where the database lives.
 *
 * - TURSO_DATABASE_URL (libsql://…) points at a hosted Turso database. This is
 *   what serverless hosts such as Netlify need: their disk is read-only and is
 *   not shared between function instances.
 * - Otherwise DATABASE_PATH (default ./data/orvio.sqlite) is a local SQLite
 *   file, which keeps local development working offline.
 * - ":memory:" gives tests a private, throwaway database.
 */
export function databaseUrl(filename?: string) {
  if (filename === ":memory:") return ":memory:";
  if (!filename && process.env.TURSO_DATABASE_URL) return process.env.TURSO_DATABASE_URL;
  // turbopackIgnore: a runtime path, so the bundler must not trace (and ship)
  // the whole project into the server function because of it.
  const path = resolve(
    /* turbopackIgnore: true */ filename ?? process.env.DATABASE_PATH ?? "./data/orvio.sqlite",
  );
  mkdirSync(dirname(path), { recursive: true });
  return `file:${path}`;
}

/**
 * Local files need @libsql/client's Node entry, which loads libSQL's native
 * SQLite binary as soon as it is imported, through a platform-specific require
 * that bundlers cannot trace. It is therefore loaded only here, at run time and
 * only for local databases. Remote Turso URLs use the pure-JavaScript web client
 * (HTTP), so a serverless deploy never needs the native binary.
 */
function createLocalClient(config: Config): Client {
  const load = createRequire(/* turbopackIgnore: true */ resolve("package.json"));
  const local = load("@libsql/client") as typeof import("@libsql/client");
  return local.createClient(config);
}

export function openDatabase(filename?: string) {
  const url = databaseUrl(filename);
  const local = url === ":memory:" || url.startsWith("file:");
  const client = local
    ? createLocalClient({ url })
    : createRemoteClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  if (local) {
    // A local client keeps one connection open (we never call
    // client.transaction(), which would hand that connection away), so these
    // pragmas stay in force. The local driver runs them synchronously.
    void client.execute("PRAGMA foreign_keys = ON");
    void client.execute("PRAGMA busy_timeout = 5000");
    if (url !== ":memory:") void client.execute("PRAGMA journal_mode = WAL");
  }
  return { client, db: drizzle(client, { schema }) };
}

export type Database = ReturnType<typeof openDatabase>["db"];
