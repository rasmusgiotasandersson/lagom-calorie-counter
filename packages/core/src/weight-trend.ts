/**
 * The weight trend the user sees: a straight line fitted to the weigh-ins of a chosen interval. The calibration's
 * filter answers another question (tissue weight and maintenance, with water and noise modelled); a person asking
 * "how fast am I losing?" needs pace and change over a period they pick, which a line gives directly. Pure.
 */

import { addDays, daysBetween, type LocalDay } from './days';
import type { WeightEntry } from './model';

/** Fewest weigh-ins, and fewest days from the first to the last of them, for a line to say anything. */
const MIN_WEIGHINS = 3;
const MIN_SPAN_DAYS = 7;
const DAYS_PER_MONTH = 365.25 / 12;

export interface TrendFit {
  /** Weigh-ins in the interval. */
  readonly n: number;
  readonly from: LocalDay;
  readonly to: LocalDay;
  readonly perDay: number;
  readonly perWeek: number;
  readonly perMonth: number;
  /** The change along the line over the whole interval, from `from` to `to`. */
  readonly change: number;
  /** The line's value at `from` and at `to`. */
  readonly startKg: number;
  readonly endKg: number;
  /** Standard error of the slope, kg per day. */
  readonly se: number;
  /** The pace is at least two standard errors from zero: the weigh-ins show a direction. */
  readonly clear: boolean;
  /** The pace per week plus and minus two standard errors. */
  readonly perWeekRange: readonly [number, number];
}

/**
 * Ordinary least squares of kg on days since `from`, over the weigh-ins from `from` to `to` (several on one day all
 * count). Undefined with fewer than three weigh-ins or when they span less than a week.
 */
export function fitTrend(weights: readonly Pick<WeightEntry, 'day' | 'kg'>[], from: LocalDay, to: LocalDay): TrendFit | undefined {
  const points = weights.filter((w) => w.day >= from && w.day <= to).map((w) => ({ x: daysBetween(from, w.day), y: w.kg }));
  const n = points.length;
  if (n < MIN_WEIGHINS) return undefined;
  const xs = points.map((p) => p.x);
  if (Math.max(...xs) - Math.min(...xs) < MIN_SPAN_DAYS) return undefined;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = points.reduce((a, p) => a + p.y, 0) / n;
  const sxx = points.reduce((a, p) => a + (p.x - meanX) ** 2, 0);
  const sxy = points.reduce((a, p) => a + (p.x - meanX) * (p.y - meanY), 0);
  const perDay = sxy / sxx;
  const intercept = meanY - perDay * meanX;
  const rss = points.reduce((a, p) => a + (p.y - intercept - perDay * p.x) ** 2, 0);
  const se = Math.sqrt(rss / (n - 2) / sxx);
  const startKg = intercept;
  const endKg = intercept + perDay * daysBetween(from, to);
  const clear = se > 0 ? Math.abs(perDay) >= 2 * se : perDay !== 0;
  const perWeek = perDay * 7;
  return {
    n,
    from,
    to,
    perDay,
    perWeek,
    perMonth: perDay * DAYS_PER_MONTH,
    change: endKg - startKg,
    startKg,
    endKg,
    se,
    clear,
    perWeekRange: [perWeek - 2 * se * 7, perWeek + 2 * se * 7],
  };
}

const SAME_RATE = 1e-9;
const MAX_WEEKS_BACK = 52;

export interface TrendStartInput {
  readonly today: LocalDay;
  /** The first day with logging. */
  readonly firstDay: LocalDay | undefined;
  readonly firstWeigh: LocalDay | undefined;
  /** The goal rate of the current week, kg a week; 0 for maintaining or the baseline. */
  readonly rate: number;
  /** The first day of the current week. */
  readonly weekStart: LocalDay;
  /** The goal rate saved for the week starting on a day, or undefined when none was saved. */
  readonly rateOfWeek: (weekStart: LocalDay) => Promise<number | undefined>;
}

/**
 * The default start of the interval. With a goal, the first day of the earliest week in the unbroken run of weeks
 * up to this one that had the same goal rate; otherwise the first logged day, which is where calibration starts.
 * Never after today, and with a goal never before the first logged day.
 */
export async function trendStart(input: TrendStartInput): Promise<LocalDay> {
  const { today, firstDay, firstWeigh, rate, weekStart, rateOfWeek } = input;
  const notAfterToday = (day: LocalDay): LocalDay => (day > today ? today : day);
  if (rate === 0 || firstDay === undefined) return notAfterToday(firstDay ?? firstWeigh ?? today);
  let earliest = weekStart;
  for (let i = 1; i <= MAX_WEEKS_BACK; i++) {
    const previous = addDays(weekStart, -7 * i);
    const r = await rateOfWeek(previous);
    if (r === undefined || Math.abs(r - rate) > SAME_RATE) break;
    earliest = previous;
  }
  return notAfterToday(earliest < firstDay ? firstDay : earliest);
}
