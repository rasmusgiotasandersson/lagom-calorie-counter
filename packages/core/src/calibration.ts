/**
 * Calibration: inferring the user's maintenance, in the app's own kcal, from logged intake and weigh-ins
 * (spec: Calibration loop). A Kalman filter over days with three unknowns:
 *
 *   W  trend weight at the start of the day (kg)
 *   M  maintenance (kcal/day as the app counts them), drifting slowly
 *   B  how much more the user eats on days that are not complete than on complete ones (kcal/day)
 *
 * Each day: W changes by (intake - M) / 7700. Each weigh-in observes W with scatter. The formula's estimate is the
 * prior for M, so the result blends from the formula toward the data exactly as fast as the data earns it.
 *
 * B is why a day that is not complete cannot simply be given a typical intake with some noise: noise would average
 * out over many such days, and the filter would grow confident from days it knows nothing about. An unknown offset
 * shared by all of them does not average out, so with mostly incomplete days M stays near the prior.
 */

import { addDays, type LocalDay } from './days';
import type { DayIntake } from './budget';
import { KCAL_PER_KG } from './profile';

export interface WeighIn {
  readonly day: LocalDay;
  readonly kg: number;
  /** Weighed before eating; others scatter more. */
  readonly morning: boolean;
}

export interface CalibrationInput {
  /** First day with any logging or weigh-in. */
  readonly from: LocalDay;
  /** Today: its weigh-in counts, its intake does not yet. */
  readonly today: LocalDay;
  readonly intake: ReadonlyMap<LocalDay, DayIntake>;
  readonly weighIns: readonly WeighIn[];
  /** The formula's estimate. */
  readonly priorMaintenance: number;
}

export interface Calibration {
  readonly maintenance: number;
  /** One standard error, kcal/day. */
  readonly sd: number;
  /** 0 = the formula alone, 1 = the formula no longer matters. */
  readonly dataShare: number;
  /** Trend weight for each day from the first weigh-in. */
  readonly trend: readonly { readonly day: LocalDay; readonly kg: number; readonly sd: number }[];
  readonly completeDays: number;
}

/** Formula error (about 10%) plus the uncertainty of the photo estimates' long-run bias (about 5%). */
const PRIOR_SHARE = 0.12;
const SCATTER_KG = 0.7;
const SCATTER_NOT_MORNING_KG = 1.2;
/** Random error of one complete day's total, kcal. */
const COMPLETE_DAY_SD = 400;
const INCOMPLETE_DAY_SD = 700;
/** Prior for B. */
const INCOMPLETE_OFFSET_SD = 600;
/** Drift of maintenance per day. */
const DRIFT_SD = 8;
/** A change of weekly average intake larger than this shifts water and glycogen. */
const WATER_TRIGGER_KCAL = 400;
const WATER_DAYS = 10;
/** Freedom given to the trend weight per day while water shifts. */
const WATER_SD_KG = 0.4;

type Vec = [number, number, number];
type Mat = [Vec, Vec, Vec];

/** The days on which a large change of intake is shifting water, judged by complete days only. */
function waterDays(days: readonly LocalDay[], intake: ReadonlyMap<LocalDay, DayIntake>): Set<LocalDay> {
  const out = new Set<LocalDay>();
  const mean = (xs: readonly LocalDay[]): number | undefined => {
    const k = xs.flatMap((d) => (intake.get(d)?.complete ? [intake.get(d)!.kcal] : []));
    return k.length >= 4 ? k.reduce((a, x) => a + x, 0) / k.length : undefined;
  };
  for (let i = 7; i + 7 <= days.length; i++) {
    const before = mean(days.slice(i - 7, i));
    const after = mean(days.slice(i, i + 7));
    if (before === undefined || after === undefined || Math.abs(after - before) <= WATER_TRIGGER_KCAL) continue;
    for (const d of days.slice(i, i + WATER_DAYS)) out.add(d);
  }
  return out;
}

export function calibrate(input: CalibrationInput): Calibration {
  const { intake, priorMaintenance } = input;
  const priorSd = priorMaintenance * PRIOR_SHARE;
  const days: LocalDay[] = [];
  for (let d = input.from; d <= input.today; d = addDays(d, 1)) days.push(d);
  const weighIns = new Map<LocalDay, WeighIn[]>();
  for (const w of input.weighIns) weighIns.set(w.day, [...(weighIns.get(w.day) ?? []), w]);

  const complete = days.filter((d) => d < input.today && intake.get(d)?.complete);
  const typical = complete.length ? complete.reduce((a, d) => a + intake.get(d)!.kcal, 0) / complete.length : priorMaintenance;
  const water = waterDays(days.slice(0, -1), intake);

  let x: Vec | undefined;
  let P: Mat = [
    [0, 0, 0],
    [0, priorSd ** 2, 0],
    [0, 0, INCOMPLETE_OFFSET_SD ** 2],
  ];
  const trend: { day: LocalDay; kg: number; sd: number }[] = [];

  for (const day of days) {
    for (const w of weighIns.get(day) ?? []) {
      let r = (w.morning ? SCATTER_KG : SCATTER_NOT_MORNING_KG) ** 2;
      if (!x) {
        x = [w.kg, priorMaintenance, 0];
        P[0][0] = r;
        continue;
      }
      const innovation = w.kg - x[0];
      const z = Math.abs(innovation) / Math.sqrt(P[0][0] + r);
      if (z > 3) r *= (z / 3) ** 4; // an implausible value (a typo, another person) barely counts
      const s = P[0][0] + r;
      const k: Vec = [P[0][0] / s, P[1][0] / s, P[2][0] / s];
      x = [x[0] + k[0] * innovation, x[1] + k[1] * innovation, x[2] + k[2] * innovation];
      const row = P[0];
      P = P.map((p, i) => p.map((v, j) => v - k[i]! * row[j]!)) as Mat;
    }
    if (!x) continue;
    trend.push({ day, kg: x[0], sd: Math.sqrt(P[0][0]) });
    if (day === input.today) break;

    const logged = intake.get(day);
    const known = logged?.complete === true;
    const eaten = known ? logged.kcal : Math.max(typical, logged?.kcal ?? 0);
    const f: Vec = [1, -1 / KCAL_PER_KG, known ? 0 : 1 / KCAL_PER_KG];
    const x0: number = f[0] * x[0] + f[1] * x[1] + f[2] * x[2] + eaten / KCAL_PER_KG;
    const F: Mat = [f, [0, 1, 0], [0, 0, 1]];
    const FP = F.map((fr) => [0, 1, 2].map((j) => fr[0] * P[0][j]! + fr[1] * P[1][j]! + fr[2] * P[2][j]!)) as Mat;
    P = FP.map((r) => F.map((fr) => r[0] * fr[0] + r[1] * fr[1] + r[2] * fr[2])) as Mat;
    P[0][0] += ((known ? COMPLETE_DAY_SD : INCOMPLETE_DAY_SD) / KCAL_PER_KG) ** 2 + (water.has(day) ? WATER_SD_KG ** 2 : 0);
    P[1][1] += DRIFT_SD ** 2;
    x = [x0, x[1], x[2]];
  }

  const sd = Math.sqrt(P[1][1]);
  return {
    maintenance: x ? x[1] : priorMaintenance,
    sd: x ? sd : priorSd,
    dataShare: x ? Math.max(0, 1 - P[1][1] / priorSd ** 2) : 0,
    trend,
    completeDays: complete.length,
  };
}
