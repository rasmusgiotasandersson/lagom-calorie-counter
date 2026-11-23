/** node:sqlite adapter for tests. Lives under testing/ so Metro never reaches node:sqlite. */

import { DatabaseSync } from 'node:sqlite';
import type { Db, SqlValue } from '../db';

export function openNodeDb(path = ':memory:', options: { readOnly?: boolean } = {}): Db {
  const raw = new DatabaseSync(path, { readOnly: options.readOnly ?? false });
  let depth = 0;
  const db: Db = {
    exec: async (sql) => void raw.exec(sql),
    run: async (sql, params: readonly SqlValue[] = []) => void raw.prepare(sql).run(...params),
    all: async <T>(sql: string, params: readonly SqlValue[] = []) => raw.prepare(sql).all(...params).map((r) => ({ ...r }) as T),
    get: async <T>(sql: string, params: readonly SqlValue[] = []) => {
      const r = raw.prepare(sql).get(...params);
      return r === undefined ? undefined : ({ ...r } as T);
    },
    transaction: async (fn) => {
      if (depth > 0) return fn(db);
      raw.exec('BEGIN');
      depth++;
      try {
        const result = await fn(db);
        raw.exec('COMMIT');
        return result;
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      } finally {
        depth--;
      }
    },
    close: async () => raw.close(),
  };
  return db;
}
