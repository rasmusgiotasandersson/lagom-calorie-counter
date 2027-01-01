/**
 * What the camera took in the app lately, offered again where a photo is chosen: the phone's gallery does not hold it.
 * In the app's cache folder like the photos of saved meals, and gone after the same time (spec: Privacy).
 */

import { Directory, File, Paths } from 'expo-file-system';
import { KEEP_HOURS } from './photo-cache';
import type { PendingPhoto } from './pending-photo';
import type { KeptPhotos } from './photo-zip';

const MAX_RECENT = 12;

const dir = () => new Directory(Paths.cache, 'recent-photos');
/** The time it was taken is the file's name, so that age and order need no reading. */
const takenAt = (f: File) => Number(f.name.split('.')[0]!.split('-')[0]);

function files(): File[] {
  const d = dir();
  if (!d.exists) return [];
  return d.list().filter((f): f is File => f instanceof File).sort((a, b) => b.name.localeCompare(a.name));
}

/** Delete what is past its time or beyond the number kept. Runs at each start of the app and after each photo. */
export async function purgeRecent(now = Date.now()): Promise<void> {
  try {
    for (const [i, f] of files().entries()) {
      if (i >= MAX_RECENT || !(takenAt(f) + KEEP_HOURS * 3_600_000 > now)) await f.delete();
    }
  } catch {
    // Tried again at the next start.
  }
}

export async function keepRecent(photos: readonly PendingPhoto[], now = Date.now()): Promise<void> {
  dir().create({ idempotent: true, intermediates: true });
  for (const [i, photo] of photos.entries()) {
    const f = new File(dir(), `${now}-${i}.json`);
    f.create({ overwrite: true });
    await f.write(JSON.stringify(photo));
  }
  await purgeRecent(now);
}

/** Each with when it was taken, newest first. */
export async function storedRecent(): Promise<KeptPhotos[]> {
  await purgeRecent();
  const out: KeptPhotos[] = [];
  for (const f of files()) {
    try {
      out.push({ at: takenAt(f), photos: [JSON.parse(await f.text()) as PendingPhoto] });
    } catch {
      // Unreadable: not offered.
    }
  }
  return out;
}

/** Newest first. */
export const loadRecent = async (): Promise<PendingPhoto[]> => (await storedRecent()).flatMap((r) => r.photos);
