/**
 * The phone's side of a full backup (spec: Export): writing user.db's image to a file and opening the share
 * sheet with it, and picking a backup file to read back. What a backup holds and how it is restored is in
 * data/backup.ts. Both files go through the app's cache folder and are deleted or replaced there; the backup itself
 * lives wherever the user sends it.
 */

import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { AppData } from '../data';

/** Today's date on the phone's clock, for the file name: 2026-12-11. */
function localDate(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export async function shareBackup(data: AppData, dialogTitle: string, now = new Date()): Promise<void> {
  const image = await data.backup();
  const file = new File(Paths.cache, `calorie-counter-backup-${localDate(now)}.db`);
  file.create({ overwrite: true });
  await file.write(image);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/octet-stream', dialogTitle });
}

/** Let the user pick a file and read it; undefined when they cancel. Any file can be picked: restoring checks it. */
export async function pickBackup(): Promise<Uint8Array | undefined> {
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (picked.canceled || picked.assets.length === 0) return undefined;
  const file = new File(picked.assets[0].uri);
  try {
    return await file.bytes();
  } finally {
    try {
      file.delete();
    } catch {
      // the cache copy is cleared by the system anyway
    }
  }
}
