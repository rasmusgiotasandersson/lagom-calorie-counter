/**
 * Everything that touches expo-sqlite: opening user.db and installing/opening
 * the bundled foods.db. Kept thin; the logic worth testing lives in platform-free modules.
 */

import * as SQLite from 'expo-sqlite';
import { adaptExpoDb, adaptExpoMemoryDb, BUSY_TIMEOUT_MS, type Db, type ExpoRoot } from './db';
import { readDataVersion, shouldReplaceFoods } from './foods-version';
import { prepareUserDb } from './user-db';
import BUNDLED_FOODS from '../../assets/data/foods-version.json';

const USER_DB = 'user.db';
const FOODS_DB = 'foods.db';


async function open(name: string, directory?: string): Promise<Db> {
  const raw = await SQLite.openDatabaseAsync(name, { useNewConnection: true }, directory);
  await raw.execAsync(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
  return adaptExpoDb(raw as unknown as ExpoRoot);
}

/** Open a database image (a backup to restore) in memory, apart from user.db. */
export async function openImage(bytes: Uint8Array): Promise<Db> {
  const raw = await SQLite.deserializeDatabaseAsync(bytes);
  return adaptExpoMemoryDb(raw as unknown as ExpoRoot);
}

export async function openUserDb(): Promise<Db> {
  const db = await open(USER_DB);
  await prepareUserDb(db);
  return db;
}

/**
 * Make sure the SQLite directory holds the bundled foods.db at the bundled data version, then open it read-only.
 * The bundled version comes from foods-version.json, written by the food import next to foods.db, because a database
 * inside the app bundle cannot reliably be opened in place.
 * expo-sqlite's own native import does the copy: the app may not write to the SQLite directory through
 * expo-file-system (Expo Go refuses it). That copy is not atomic, so an installed database that cannot be read, for
 * example after a launch interrupted mid-copy, is treated as missing and installed again. user.db is never touched.
 */
export async function openFoodsDb(): Promise<Db> {
  const assetId = require('../../assets/data/foods.db') as number; // Metro serves .db files as assets (see metro.config.js)
  const bundledVersion = BUNDLED_FOODS.dataVersion;

  let installedVersion: string | undefined;
  try {
    const db = await open(FOODS_DB);
    installedVersion = await readDataVersion(db);
    await db.close();
  } catch {
    installedVersion = undefined; // missing or unreadable: install it
  }

  if (shouldReplaceFoods(installedVersion, bundledVersion)) {
    await SQLite.importDatabaseFromAssetAsync(FOODS_DB, { assetId, forceOverwrite: true });
  }

  const db = await open(FOODS_DB);
  await db.exec('PRAGMA query_only = ON');
  return db;
}
