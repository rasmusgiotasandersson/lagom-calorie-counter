/** Date helpers on top of core's LocalDay. Pure: no React Native, no i18n. */

import { addDays, type LocalDay } from '@scc/core';

/** 12:00 local time on a day. A LocalDay has no time zone, so format it from here, never from `new Date(day)` (UTC midnight). */
export function localNoon(day: LocalDay): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 12).getTime();
}

export const isLocalDay = (s: unknown): s is LocalDay => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(localNoon(s));

/** The browsed day one step on, never past today. */
export function stepDay(day: LocalDay, delta: number, today: LocalDay): LocalDay {
  const next = addDays(day, delta);
  return next > today ? today : next;
}

/** When a meal added for `day` is said to have been eaten: now for today, otherwise noon of that day. */
export const mealTimeForDay = (day: LocalDay, today: LocalDay, now: number): number => (day === today ? now : localNoon(day));

/** Switch time bounds and step, in minutes after midnight (spec: When a day starts and ends). */
export const SWITCH_MAX = 12 * 60;
export const SWITCH_STEP = 30;

export function stepSwitch(minutes: number, direction: 1 | -1): number {
  const next = Math.round(minutes / SWITCH_STEP) * SWITCH_STEP + direction * SWITCH_STEP;
  return Math.min(SWITCH_MAX, Math.max(0, next));
}

/** "04:00". A clock time of the switch, 24-hour like the spec. */
export function clockLabel(minutes: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}
