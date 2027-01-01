/**
 * Takes the photos the app still keeps out of it, as one zip file: to the phone's share menu, or to a folder the user
 * picks. False when there are none, or when the user cancels.
 */

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { storedSources } from './photo-cache';
import { photosZip } from './photo-zip';
import { storedRecent } from './recent-photos';
import { saveToFolder } from './share-backup';

const ZIP = 'application/zip';
const shared = () => new File(Paths.cache, 'calorie-counter-photos.zip');

// The recent ones first, since those know when they were taken.
const keptZip = async () => photosZip([...(await storedRecent()), ...(await storedSources())]);

export type PhotosResult = 'done' | 'canceled' | 'none';

export async function sharePhotos(dialogTitle: string): Promise<PhotosResult> {
  const zip = await keptZip();
  if (!zip) return 'none';
  const file = shared();
  file.create({ overwrite: true });
  await file.write(zip.bytes);
  await Sharing.shareAsync(file.uri, { mimeType: ZIP, dialogTitle });
  return 'done';
}

export async function savePhotosToPhone(now = new Date()): Promise<PhotosResult> {
  const zip = await keptZip();
  if (!zip) return 'none';
  return (await saveToFolder(`calorie-counter-photos-${now.getTime()}.zip`, ZIP, () => zip.bytes)) ? 'done' : 'canceled';
}

/**
 * The shared file must not outlive the photos in it (spec: Privacy). It cannot go when the share menu closes, since the
 * receiving app may still be reading it, so it goes at the next start.
 */
export function purgeSharedPhotos(): void {
  try {
    const file = shared();
    if (file.exists) file.delete();
  } catch {
    // Tried again at the next start.
  }
}
