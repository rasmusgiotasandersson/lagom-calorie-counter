/**
 * Days and weeks (spec: When a day starts and ends). A day carries the calendar date the user wakes up on and runs
 * from its switch time to the next one, so 02:00 on Sunday belongs to Saturday. A meal's day is decided once, from the
 * phone's local time when it is logged, and stored as a date; everything after that is date arithmetic without time
 * zones.
 */

/** A calendar date, "2026-11-27". Compares correctly as a string. */
export type LocalDay = string;

/** 0 = Sunday ... 6 = Saturday, as in JavaScript. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface DayPrefs {
  /** Minutes after midnight at which the next day starts. */
  readonly switchMinutes: number;
  readonly weekStart: Weekday;
}

/** 04:00, and weeks from Friday. */
export const DEFAULT_DAY_PREFS: DayPrefs = { switchMinutes: 240, weekStart: 5 };

const DAY_MS = 86_400_000;
const toUtc = (day: LocalDay): number => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
};
const fromUtc = (ms: number): LocalDay => new Date(ms).toISOString().slice(0, 10);

export const addDays = (day: LocalDay, n: number): LocalDay => fromUtc(toUtc(day) + n * DAY_MS);
/** Whole days from a to b. */
export const daysBetween = (a: LocalDay, b: LocalDay): number => Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
export const weekdayOf = (day: LocalDay): Weekday => new Date(toUtc(day)).getUTCDay() as Weekday;

/** The day a moment belongs to, from the device's local clock. */
export function dayOf(at: number, switchMinutes: number): LocalDay {
  const d = new Date(at);
  const date = fromUtc(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  return d.getHours() * 60 + d.getMinutes() < switchMinutes ? addDays(date, -1) : date;
}

/**
 * Within two hours of the switch time, the other day the moment could reasonably belong to, so the user can be
 * offered the choice; otherwise undefined.
 */
export function alternativeDay(at: number, switchMinutes: number): LocalDay | undefined {
  const d = new Date(at);
  const minutes = d.getHours() * 60 + d.getMinutes();
  // Signed distance past the switch, in (-720, 720], so a switch near midnight works.
  const past = ((minutes - switchMinutes + 720 + 1440) % 1440) - 720;
  if (Math.abs(past) > 120) return undefined;
  return addDays(dayOf(at, switchMinutes), past >= 0 ? -1 : 1);
}

/** The seven days of the week containing `day`. */
export function weekOf(day: LocalDay, weekStart: Weekday): LocalDay[] {
  const start = addDays(day, -((weekdayOf(day) - weekStart + 7) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}
