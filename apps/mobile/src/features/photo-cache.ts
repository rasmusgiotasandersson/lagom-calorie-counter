/**
 * What a saved meal was recognized from, kept for a short while so that correcting it can start from the photo again
 * (spec: Privacy). In the app's cache folder: private to the app, outside backups, and the system may clear it.
 */

import { Directory, File, Paths } from 'expo-file-system';
import type { KeptPhotos } from './photo-zip';
import type { MealSource } from './rerecognize';

export const KEEP_HOURS = 48;

const dir = () => new Directory(Paths.cache, 'meal-photos');
const fileOf = (mealId: string) => new File(dir(), `${mealId}.json`);

interface Stored {
  readonly until: number;
  readonly source: MealSource;
}

export async function keepSource(mealId: string, source: MealSource, now = Date.now()): Promise<void> {
  const before = await read(mealId);
  // Editing a meal does not prolong how long its photo is kept.
  const until = before?.until ?? now + KEEP_HOURS * 3_600_000;
  dir().create({ idempotent: true, intermediates: true });
  const f = fileOf(mealId);
  f.create({ overwrite: true });
  await f.write(JSON.stringify({ until, source } satisfies Stored));
}

async function read(mealId: string): Promise<Stored | null> {
  try {
    const f = fileOf(mealId);
    return f.exists ? (JSON.parse(await f.text()) as Stored) : null;
  } catch {
    return null;
  }
}

export async function loadSource(mealId: string, now = Date.now()): Promise<MealSource | null> {
  const s = await read(mealId);
  if (s && s.until > now) return s.source;
  if (s) await dropSource(mealId);
  return null;
}

/** The photos of every saved meal still kept, with when it was saved. */
export async function storedSources(now = Date.now()): Promise<KeptPhotos[]> {
  const d = dir();
  if (!d.exists) return [];
  const out: KeptPhotos[] = [];
  for (const f of d.list()) {
    const s = f instanceof File ? await read(f.name.replace(/\.json$/, '')) : null;
    if (s && s.until > now) out.push({ at: s.until - KEEP_HOURS * 3_600_000, photos: s.source.photos });
  }
  return out.sort((a, b) => b.at - a.at);
}

export async function dropSource(mealId: string): Promise<void> {
  try {
    const f = fileOf(mealId);
    if (f.exists) await f.delete();
  } catch {
    // Already gone.
  }
}

/** Delete what is past its time, and anything unreadable. Runs at each start of the app. */
export async function purgeSources(now = Date.now()): Promise<void> {
  try {
    const d = dir();
    if (!d.exists) return;
    for (const f of d.list()) {
      if (!(f instanceof File)) continue;
      const s = await read(f.name.replace(/\.json$/, ''));
      if (!s || !(s.until > now)) await f.delete();
    }
  } catch {
    // Tried again at the next start.
  }
}
