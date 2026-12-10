/**
 * The day-by-day export (spec: Export): one CSV row per day from the first logged meal or weigh-in to today, for looking
 * at one's own data elsewhere. Pure, so it is tested in Node; sharing the file is in share-export.ts.
 *
 * The file is data, not interface text: column names are fixed English identifiers, numbers use a decimal point and
 * days are ISO dates, whatever the app's language, so a spreadsheet or script reads it the same way every time.
 */

import { addDays, type LocalDay, type WeightEntry } from '@scc/core';
import type { HomeData } from './plan';
import { dayTotals } from './totals';

export const EXPORT_COLUMNS = ['day', 'kcal', 'protein_g', 'fat_g', 'carbs_g', 'fibre_g', 'alcohol_g', 'complete', 'weight_kg', 'weight_morning', 'trend_kg'] as const;

export type ExportRow = Record<(typeof EXPORT_COLUMNS)[number], string>;

/** The day's weigh-in to show: the first one before eating, else the first one. Others the same day are left out. */
function weighInOf(entries: readonly WeightEntry[]): WeightEntry | undefined {
  const byTime = [...entries].sort((a, b) => a.measuredAt - b.measuredAt);
  return byTime.find((w) => w.morning) ?? byTime[0];
}

const fixed = (n: number, digits: number) => String(Number(n.toFixed(digits)));

export function exportRows(home: HomeData): ExportRow[] {
  const { today, meals, lookup, completed, weights } = home;
  const trend = new Map((home.result.ready ? home.result.plan.calibration.trend : []).map((t) => [t.day, t.kg]));
  const days = [...meals.map((m) => m.day), ...weights.map((w) => w.day), ...completed].filter((d) => d <= today);
  if (days.length === 0) return [];
  const rows: ExportRow[] = [];
  for (let day: LocalDay = days.reduce((a, b) => (a < b ? a : b)); day <= today; day = addDays(day, 1)) {
    const ofDay = meals.filter((m) => m.day === day);
    const totals = ofDay.length ? dayTotals(ofDay, lookup) : undefined;
    const w = weighInOf(weights.filter((x) => x.day === day));
    const t = trend.get(day);
    rows.push({
      day,
      kcal: totals ? fixed(totals.kcal, 0) : '',
      protein_g: totals ? fixed(totals.protein, 1) : '',
      fat_g: totals ? fixed(totals.fat, 1) : '',
      carbs_g: totals ? fixed(totals.carbs, 1) : '',
      fibre_g: totals ? fixed(totals.fibre, 1) : '',
      alcohol_g: totals ? fixed(totals.alcohol, 1) : '',
      complete: completed.has(day) ? '1' : '0',
      weight_kg: w ? fixed(w.kg, 2) : '',
      weight_morning: w ? (w.morning ? '1' : '0') : '',
      trend_kg: t !== undefined ? fixed(t, 2) : '',
    });
  }
  return rows;
}

export function toCsv(rows: readonly ExportRow[]): string {
  return [EXPORT_COLUMNS.join(','), ...rows.map((r) => EXPORT_COLUMNS.map((c) => r[c]).join(','))].join('\n') + '\n';
}
