import { USER_MIGRATIONS } from '@scc/core';
import { migrate, type Db } from './db';

/** Pragmas and migrations for user.db; platform-free so tests run the same path as the app. */
export async function prepareUserDb(db: Db): Promise<void> {
  await db.exec('PRAGMA foreign_keys = ON');
  // journal_mode returns a row, which exec ignores; WAL is a no-op for :memory: databases.
  await db.get('PRAGMA journal_mode = WAL');
  await migrate(db, USER_MIGRATIONS);
}
