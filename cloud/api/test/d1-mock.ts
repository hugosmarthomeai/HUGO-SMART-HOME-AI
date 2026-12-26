import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Lightweight D1Database adapter backed by Node's built-in SQLite (in-memory)
 * for running real SQL migration & multi-tenant tests in Vitest.
 */
export function createInMemoryD1(): { db: D1Database; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  const migrationSql = readFileSync(
    resolve(process.cwd(), 'migrations/0001_init.sql'),
    'utf-8'
  );
  raw.exec(migrationSql);
  const migration2Sql = readFileSync(
    resolve(process.cwd(), 'migrations/0002_integrations.sql'),
    'utf-8'
  );
  raw.exec(migration2Sql);

  const db = {
    prepare(query: string) {
      let params: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) {
          params = values;
          return stmt;
        },
        async first<T = Record<string, unknown>>() {
          const row = raw.prepare(query).get(...(params as never[])) as T | undefined;
          return row ?? null;
        },
        async all<T = Record<string, unknown>>() {
          const results = raw.prepare(query).all(...(params as never[])) as T[];
          return { results, success: true, meta: {} };
        },
        async run() {
          const info = raw.prepare(query).run(...(params as never[]));
          return { success: true, meta: { changes: info.changes } };
        },
      };
      return stmt;
    },
  } as unknown as D1Database;

  return { db, raw };
}
