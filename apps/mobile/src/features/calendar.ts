/** The month grid of the date picker. Pure: days are dates without time zones, never the device's clock. */

import { addDays, weekdayOf, type LocalDay } from '@scc/core';

const pad = (n: number) => String(n).padStart(2, '0');

/** The first day of a month; `month` is 1-12. */
export const firstOfMonth = (year: number, month: number): LocalDay => `${year}-${pad(month)}-01`;

/** The month `delta` months from the one given. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** The weeks of a month, Monday first, as rows of seven: the day, or null before the 1st and after the last day. `month` is 1-12. */
export function monthGrid(year: number, month: number): (LocalDay | null)[][] {
  const first = firstOfMonth(year, month);
  const next = shiftMonth(year, month, 1);
  const lead = (weekdayOf(first) + 6) % 7;
  const days: (LocalDay | null)[] = Array.from({ length: lead }, () => null);
  for (let d = first; d < firstOfMonth(next.year, next.month); d = addDays(d, 1)) days.push(d);
  while (days.length % 7 !== 0) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
}
