import type { Db } from './db';

/** The installed copy is replaced whenever its data version differs from the bundled one (either direction). */
export function shouldReplaceFoods(installedVersion: string | undefined, bundledVersion: string): boolean {
  return installedVersion !== bundledVersion;
}

/** meta.data_version of a foods.db, or undefined when the file is not a foods database. */
export async function readDataVersion(db: Db): Promise<string | undefined> {
  try {
    const row = await db.get<{ value: string }>("SELECT value FROM meta WHERE key = 'data_version'");
    return row?.value;
  } catch {
    return undefined;
  }
}
