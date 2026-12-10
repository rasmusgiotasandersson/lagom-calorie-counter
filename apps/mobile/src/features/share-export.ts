/**
 * Writes the day-by-day export (export.ts) to the app's cache folder and opens the phone's share sheet with it. The
 * file is replaced on each export and lives in the cache, which is outside backups and the system may clear.
 */

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { AppData } from '../data';
import { exportRows, toCsv } from './export';
import { loadHome } from './plan';

export async function shareExport(data: AppData, dialogTitle: string, now = Date.now()): Promise<void> {
  const home = await loadHome(data, now);
  const file = new File(Paths.cache, `calories-${home.today}.csv`);
  file.create({ overwrite: true });
  await file.write(toCsv(exportRows(home)));
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle });
}
