/**
 * The phone's side of a full backup (spec: Export): writing user.db's image to a file and opening the share
 * sheet with it, and picking a backup file to read back. What a backup holds and how it is restored is in
 * data/backup.ts. The written file goes through the app's cache folder and is replaced there; the backup itself
 * lives wherever the user sends it.
 */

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

/**
 * Let the user pick a file and read it; undefined when they cancel. Any file can be picked: restoring checks it. The
 * file system's own picker is used, since it grants reading what was picked (Expo Go refused the cache copy the
 * document picker makes). The file is the user's own, so it is left where it is.
 */
export async function pickBackup(): Promise<Uint8Array | undefined> {
  const picked = await File.pickFileAsync();
  return picked.canceled ? undefined : picked.result.bytes();
}
