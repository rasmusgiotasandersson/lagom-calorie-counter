/**
 * Everything that touches expo-sqlite, expo-asset and expo-file-system: opening user.db and installing/opening
 * the bundled foods.db. Kept thin; the logic worth testing lives in platform-free modules.
 */

import { Asset } from 'expo-asset';
import { Directory, File } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import { adaptExpoDb, type Db, type ExpoRoot } from './db';
import { readDataVersion, shouldReplaceFoods } from './foods-version';
import { prepareUserDb } from './user-db';

const USER_DB = 'user.db';
const FOODS_DB = 'foods.db';
const FOODS_STAGING = 'foods.db.new';

/** expo-sqlite takes plain paths; expo-file-system takes file:// URIs. */
const toPath = (uri: string) => decodeURI(uri.replace(/^file:\/\//, ''));
const toUri = (path: string) => (path.startsWith('file://') ? path : `file://${path}`);
const sqlitePath = () => SQLite.defaultDatabaseDirectory as string;

async function open(name: string, directory?: string): Promise<Db> {
  const raw = await SQLite.openDatabaseAsync(name, { useNewConnection: true }, directory);
  return adaptExpoDb(raw as unknown as ExpoRoot);
}

export async function openUserDb(): Promise<Db> {
  const db = await open(USER_DB);
  await prepareUserDb(db);
  return db;
}

// Metro serves .db files as assets (see metro.config.js).
const bundledFoods = () => Asset.fromModule(require('../../assets/data/foods.db') as number);

/**
 * Make sure the SQLite directory holds the bundled foods.db at the bundled data version, then open it read-only.
 * The copy goes to a staging file first and replaces the installed one only once complete, so an interrupted
 * launch never leaves a half-written database. user.db is never touched.
 */
export async function openFoodsDb(): Promise<Db> {
  const dir = new Directory(toUri(sqlitePath()));
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const installed = new File(dir, FOODS_DB);

  const asset = await bundledFoods().downloadAsync();
  if (!asset.localUri) throw new Error('The bundled food database could not be located.');
  const bundled = new File(asset.localUri);

  let installedVersion: string | undefined;
  if (installed.exists) {
    const db = await open(FOODS_DB);
    installedVersion = await readDataVersion(db);
    await db.close();
  }

  // Read the bundled version straight from the asset file, without copying it first.
  const bundledDb = await open(bundled.name, toPath(bundled.parentDirectory.uri));
  const bundledVersion = await readDataVersion(bundledDb);
  await bundledDb.close();
  if (bundledVersion === undefined) throw new Error('The bundled food database is unreadable.');

  if (shouldReplaceFoods(installedVersion, bundledVersion)) {
    const staging = new File(dir, FOODS_STAGING);
    if (staging.exists) staging.delete();
    await bundled.copy(staging);
    await staging.move(installed, { overwrite: true });
    // A stale write-ahead log from the replaced database must not be applied to the new one.
    for (const suffix of ['-wal', '-shm', '-journal']) {
      const stale = new File(dir, FOODS_DB + suffix);
      if (stale.exists) stale.delete();
    }
  }

  const db = await open(FOODS_DB);
  await db.exec('PRAGMA query_only = ON');
  return db;
}
