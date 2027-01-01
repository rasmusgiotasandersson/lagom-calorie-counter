/** The photos the app still keeps, as one zip file (spec: Export). Pure; reading and sharing them is share-photos.ts. */

import { zipSync, type Zippable } from 'fflate';
import type { PendingPhoto } from './pending-photo';

/** Photos with the time they were taken, or the meal they belong to was saved. */
export interface KeptPhotos {
  readonly at: number;
  readonly photos: readonly PendingPhoto[];
}

const pad = (n: number) => String(n).padStart(2, '0');
/** The phone's clock, sortable and allowed in a file name: 2026-12-11 08.05.09. */
const stamp = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}`;
};

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/**
 * Undefined when there are none. A camera photo is kept both as recent and with its meal: it is in the file once, under
 * the first time given, which is when it was taken if the recent ones come first.
 */
export function photosZip(kept: readonly KeptPhotos[]): { readonly bytes: Uint8Array; readonly count: number } | undefined {
  const seen = new Set<string>();
  const files: Zippable = {};
  for (const { at, photos } of kept) {
    for (const p of photos) {
      if (seen.has(p.base64)) continue;
      seen.add(p.base64);
      let name = `${stamp(at)}.jpg`;
      for (let n = 2; name in files; n++) name = `${stamp(at)} (${n}).jpg`;
      files[name] = [bytesOf(p.detail ?? p.base64), { mtime: at }];
    }
  }
  // Stored as they are: a JPEG does not get smaller.
  return seen.size ? { bytes: zipSync(files, { level: 0 }), count: seen.size } : undefined;
}
