import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

/**
 * The database client is created lazily, on the first query, instead of at import time.
 *
 * `next build` imports every route module to collect its configuration, and on Vercel that
 * build step may run before (or without) runtime environment variables. Throwing at module
 * scope therefore broke the build with `DATABASE_URL is required`, so the check now happens
 * when a query is actually executed, and callers use `getDb()` inside the request handler.
 */
export type Database = NodePgDatabase<Record<string, never>>;

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
  __arenaNextJsPostgresqlDb?: Database;
};

export function getPool(): Pool {
  if (!globalForDb.__arenaNextJsPostgresqlPool) {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error(
        "DATABASE_URL is required: set it in your environment (.env locally) or in the Vercel project environment variables.",
      );
    }
    globalForDb.__arenaNextJsPostgresqlPool = new Pool({ connectionString: databaseUrl });
  }
  return globalForDb.__arenaNextJsPostgresqlPool;
}

/**
 * The two tables this app needs, created on first use.
 *
 * The repo ships no migration folder and `drizzle-kit` was never wired into a script, so a fresh
 * database used to leave `/api/push` answering 503 forever ("push unavailable") with nothing in
 * the logs. `CREATE TABLE IF NOT EXISTS` is idempotent, so this self-heals any environment.
 */
let schemaReady: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = getDb();
      await db.execute(sql`
        create table if not exists "push_subscriptions" (
          "endpoint" text primary key,
          "member_id" text not null,
          "p256dh" text not null,
          "auth" text not null,
          "prefs" jsonb not null default '{}'::jsonb,
          "created_at" timestamp not null default now()
        )`);
      await db.execute(sql`
        create table if not exists "app_secrets" (
          "key" text primary key,
          "value" text not null
        )`);
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

export function getDb(): Database {
  if (!globalForDb.__arenaNextJsPostgresqlDb) {
    globalForDb.__arenaNextJsPostgresqlDb = drizzle(getPool());
  }
  return globalForDb.__arenaNextJsPostgresqlDb;
}
