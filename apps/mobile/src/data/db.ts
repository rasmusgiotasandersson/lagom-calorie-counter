/**
 * A tiny async SQL interface, so repository code is platform-free and testable off-device. The app adapts
 * expo-sqlite below; tests adapt node:sqlite (testing/node-db.ts).
 */

import { pendingMigrations } from '@scc/core';

export type SqlValue = string | number | null;

export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<void>;
  all<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  get<T>(sql: string, params?: readonly SqlValue[]): Promise<T | undefined>;
  /** Runs `fn` in one transaction: commits when it resolves, rolls back when it throws. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** The part of expo-sqlite's SQLiteDatabase (and its exclusive Transaction) the adapter uses. */
export interface ExpoDbLike {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: SqlValue[]): Promise<unknown>;
  getAllAsync<T>(sql: string, params: SqlValue[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, params: SqlValue[]): Promise<T | null>;
}

export interface ExpoRoot extends ExpoDbLike {
  withExclusiveTransactionAsync(task: (txn: ExpoDbLike) => Promise<void>): Promise<void>;
  closeAsync(): Promise<void>;
}

function wrap(db: ExpoDbLike, transaction: Db['transaction'], close: Db['close']): Db {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params = []) => {
      await db.runAsync(sql, [...params]);
    },
    all: (sql, params = []) => db.getAllAsync(sql, [...params]),
    get: async (sql, params = []) => (await db.getFirstAsync(sql, [...params])) ?? undefined,
    transaction,
    close,
  };
}

/** How long a write waits for another connection's write to finish before SQLite gives up with "database is locked". */
export const BUSY_TIMEOUT_MS = 5000;

/**
 * Adapt an open expo-sqlite database. Transactions run on expo's exclusive connection so other queries can't interleave.
 * Each such transaction is a connection of its own, so two of them (saving a food while the call log is written) contend
 * for the write lock; SQLite's default is to fail at once, so every connection is told to wait instead.
 */
export function adaptExpoDb(raw: ExpoRoot): Db {
  return wrap(
    raw,
    async (fn) => {
      let result!: Awaited<ReturnType<typeof fn>>;
      await raw.withExclusiveTransactionAsync(async (txn) => {
        await txn.execAsync(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
        const tx = wrap(
          txn,
          (inner) => inner(tx), // already in a transaction: join it
          async () => {},
        );
        result = await fn(tx);
      });
      return result;
    },
    () => raw.closeAsync(),
  );
}

/** Run the migrations a database has not seen yet, tracking progress in PRAGMA user_version. */
export async function migrate(db: Db, migrations: readonly string[]): Promise<void> {
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  for (const m of pendingMigrations(migrations, row?.user_version ?? 0)) {
    await db.transaction(async (tx) => {
      await tx.exec(m.sql);
      await tx.exec(`PRAGMA user_version = ${m.version}`);
    });
  }
}
