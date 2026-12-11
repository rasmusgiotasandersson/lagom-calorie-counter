/** node:sqlite adapter for tests. Lives under testing/ so Metro never reaches node:sqlite. */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Db, SqlValue } from '../db';

/** Open a database image (a backup) as a node:sqlite database, through a temporary file. */
export function openNodeImage(bytes: Uint8Array): Db {
  const dir = mkdtempSync(join(tmpdir(), 'scc-'));
  const path = join(dir, 'image.db');
  writeFileSync(path, bytes);
  return openNodeDb(path);
}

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
    serialize: async () => {
      // node:sqlite has no serialize; VACUUM INTO writes the same consistent image to a file.
      const dir = mkdtempSync(join(tmpdir(), 'scc-'));
      try {
        raw.prepare('VACUUM INTO ?').run(join(dir, 'copy.db'));
        return new Uint8Array(readFileSync(join(dir, 'copy.db')));
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    close: async () => raw.close(),
  };
  return db;
}
