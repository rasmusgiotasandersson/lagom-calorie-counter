/**
 * Full backup and restore of user.db. A backup is the database itself, as one SQLite file; restoring checks that the
 * file is one, brings it up to this app's schema with the same migrations user.db runs, and replaces every user table's
 * rows with the backup's in one transaction, so a failed restore leaves the data as it was. Platform-free: the app
 * opens the backup through expo-sqlite, the tests through node:sqlite.
 */

import { USER_MIGRATIONS } from '@scc/core';
import { migrate, type Db, type SqlValue } from './db';

export type BackupProblem = 'notBackup' | 'newer';

/** Why a file cannot be restored: it is not a backup of this app, or one from a newer version of it. */
export class BackupError extends Error {
  constructor(readonly problem: BackupProblem) {
    super(problem === 'newer' ? 'The backup is from a newer version of the app.' : 'The file is not a backup of this app.');
  }
}

/**
 * A copy of a database image marked as a plain rollback-journal database. user.db runs in WAL mode, which bytes 18
 * and 19 of the header record; a WAL-marked image cannot be read as an in-memory database, and a file sent elsewhere
 * should not depend on a -wal file that is not sent with it.
 */
export function rollbackImage(bytes: Uint8Array): Uint8Array {
  const copy = bytes.slice();
  if (copy.length >= 20 && copy[18] === 2 && copy[19] === 2) {
    copy[18] = 1;
    copy[19] = 1;
  }
  return copy;
}

/** Check that `backup` is a user.db from this app or an older one, and migrate it to this app's schema. */
export async function prepareBackup(backup: Db): Promise<void> {
  let version: number;
  let tables: string[];
  try {
    version = (await backup.get<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
    tables = (await backup.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map((r) => r.name);
  } catch {
    throw new BackupError('notBackup'); // not an SQLite file at all
  }
  if (version > USER_MIGRATIONS.length) throw new BackupError('newer');
  if (version < 1 || !tables.includes('meals') || !tables.includes('settings')) throw new BackupError('notBackup');
  await migrate(backup, USER_MIGRATIONS);
}

/** Rows per INSERT: a few hundred bound values per statement, well under SQLite's limit, and few calls over the bridge. */
const ROWS_PER_INSERT = 50;

/**
 * Replace every user table's rows in `live` with those in `backup`, which prepareBackup has brought to the same
 * schema. Columns are named from `live`, so the copy does not depend on the order columns were added in.
 */
export async function replaceUserData(live: Db, backup: Db): Promise<void> {
  const tables = (await live.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")).map((r) => r.name);
  const copies: { table: string; columns: string[]; rows: SqlValue[][] }[] = [];
  for (const table of tables) {
    const columns = (await live.all<{ name: string }>(`PRAGMA table_info(${quote(table)})`)).map((c) => c.name);
    const list = columns.map(quote).join(', ');
    const rows = await backup.all<Record<string, SqlValue>>(`SELECT ${list} FROM ${quote(table)}`);
    copies.push({ table, columns, rows: rows.map((r) => columns.map((c) => r[c] ?? null)) });
  }
  await live.transaction(async (tx) => {
    // Tables are emptied and filled in name order, not dependency order; references are checked at commit instead.
    await tx.exec('PRAGMA defer_foreign_keys = ON');
    for (const { table } of copies) await tx.run(`DELETE FROM ${quote(table)}`);
    for (const { table, columns, rows } of copies) {
      const list = columns.map(quote).join(', ');
      const row = `(${columns.map(() => '?').join(', ')})`;
      for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) {
        const chunk = rows.slice(i, i + ROWS_PER_INSERT);
        await tx.run(`INSERT INTO ${quote(table)} (${list}) VALUES ${chunk.map(() => row).join(', ')}`, chunk.flat());
      }
    }
  });
}

function quote(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}
