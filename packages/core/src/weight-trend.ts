/**
 * The weight trend the user sees: one rate of change over a chosen interval, meant to be the rate at which body tissue
 * is gained or lost. It is a straight line fitted to the weigh-ins, after taking out the water that follows
 * carbohydrate and counting weigh-ins on nearby days as partly sharing their deviation, both at the levels the
 * calibration has learnt for this person (generalized least squares). The calorie log plays no part beyond its
 * carbohydrate. Without a calibration it is an ordinary least squares line over the scale's readings. Pure.
 */

import { addDays, daysBetween, type LocalDay } from './days';
import type { CalibrationFit } from './calibration';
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
  /** The range does not include zero. */
  readonly clear: boolean;
  /** Where the pace per week lies with 95 % probability, as far as the model holds. */
  readonly perWeekRange: readonly [number, number];
}

/** The 97.5 % point of Student's t for 1 to 30 degrees of freedom: how many standard errors a 95 % range takes. */
const T975 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];
const t975 = (df: number): number => T975[df - 1] ?? 1.96 + 2.4 / df;

/** Solves C·x = b for a symmetric positive definite C, by Cholesky decomposition. */
function solve(C: readonly (readonly number[])[], b: readonly number[]): number[] {
  const n = b.length;
  const L = C.map((row) => row.map(() => 0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let v = C[i]![j]!;
      for (let k = 0; k < j; k++) v -= L[i]![k]! * L[j]![k]!;
      L[i]![j] = i === j ? Math.sqrt(v) : v / L[j]![j]!;
    }
  const x = b.slice();
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < i; k++) x[i]! -= L[i]![k]! * x[k]!;
    x[i]! /= L[i]![i]!;
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) x[i]! -= L[k]![i]! * x[k]!;
    x[i]! /= L[i]![i]!;
  }
  return x;
}

/**
 * kg against days since `from`, over the weigh-ins from `from` to `to` (several on one day all count). With a
 * calibration's fitted levels, the learnt water is taken out of each weigh-in (its own uncertainty widening the
 * result) and two weigh-ins share what lingers between their days. The levels are learnt from limited data, so the
 * standard error grows when the weigh-ins stray from the line more than they allow, never shrinks when they stray
 * less, and the range is Student's t, wide when there are few weigh-ins. Undefined with fewer than three weigh-ins or
 * when they span less than a week.
 */
export function fitTrend(weights: readonly (Pick<WeightEntry, 'day' | 'kg'> & { readonly morning?: boolean })[], from: LocalDay, to: LocalDay, model?: CalibrationFit): TrendFit | undefined {
  const points = weights.filter((w) => w.day >= from && w.day <= to).map((w) => ({ x: daysBetween(from, w.day), y: w.kg, day: w.day, morning: w.morning !== false }));
  const n = points.length;
  if (n < MIN_WEIGHINS) return undefined;
  const xs = points.map((p) => p.x);
  if (Math.max(...xs) - Math.min(...xs) < MIN_SPAN_DAYS) return undefined;

  const water = model?.water;
  const g = points.map((p) => water?.signal.get(p.day) ?? 0);
  const ys = points.map((p, i) => p.y - (water ? water.kg * g[i]! : 0));
  const scatter = (morning: boolean) => (morning ? model!.morningSdKg : (model!.otherSdKg ?? model!.morningSdKg));
  const C = points.map((a, i) =>
    points.map((b, j) => {
      if (!model) return i === j ? 1 : 0;
      const lingering = model.lingering.sdKg ** 2 * model.lingering.persistence ** Math.abs(a.x - b.x);
      return lingering + (water ? water.sd ** 2 * g[i]! * g[j]! : 0) + (i === j ? scatter(a.morning) ** 2 : 0);
    }),
  );

  const dot = (u: readonly number[], v: readonly number[]) => u.reduce((a, x, i) => a + x * v[i]!, 0);
  const one = solve(C, points.map(() => 1));
  const cx = solve(C, xs);
  const s11 = one.reduce((a, v) => a + v, 0);
  const s1x = dot(xs, one);
  const sxx = dot(xs, cx);
  const det = s11 * sxx - s1x ** 2;
  const perDay = (s11 * dot(ys, cx) - s1x * dot(ys, one)) / det;
  const intercept = (dot(ys, one) - perDay * s1x) / s11;
  const residuals = ys.map((y, i) => y - intercept - perDay * xs[i]!);
  const spread = Math.sqrt(Math.max(0, dot(residuals, solve(C, residuals))) / (n - 2));
  const se = Math.sqrt(s11 / det) * (model ? Math.max(1, spread) : spread);

  const half = t975(n - 2) * se;
  const endKg = intercept + perDay * daysBetween(from, to);
  const perWeek = perDay * 7;
  return {
    n,
    from,
    to,
    perDay,
    perWeek,
    perMonth: perDay * DAYS_PER_MONTH,
    change: endKg - intercept,
    startKg: intercept,
    endKg,
    se,
    clear: half > 0 ? Math.abs(perDay) >= half : perDay !== 0,
    perWeekRange: [perWeek - 7 * half, perWeek + 7 * half],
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
