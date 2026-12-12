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
import { estimateWeighInScatter } from './weigh-in-noise';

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
  /**
   * How well the noise settings fit this person's weigh-ins: the mean of each weigh-in's surprise squared, in units of
   * the spread the filter predicted for it, each capped at 3 spreads (9 squared) so one typo cannot dominate. About 1
   * when the settings are right; well above 1 means the filter is overconfident, well below that it is too cautious.
   * Undefined before there are two weigh-ins.
   */
  readonly consistency?: { readonly weighIns: number; readonly meanSquaredSurprise: number };
  /** How much the weigh-in scatter was scaled to fit this person's own weigh-ins (1 = as set). */
  readonly scatterScale: number;
}

/**
 * The noise settings. These are judgements, not measurements: none has a recorded empirical source yet (see
 * plans/calibration-constants.md), and the simulated people in the tests use the same numbers. They are a parameter so
 * the sensitivity sweep and the tests can vary them.
 */
export interface CalibrationParams {
  /** Error of the formula's maintenance as a share of it: the formula's own (about 10%) plus the photo estimates' long-run bias (about 5%). */
  readonly priorShare: number;
  /** Scatter of a weigh-in around the trend weight, kg; the second applies when not weighed in the morning. */
  readonly scatterKg: number;
  readonly scatterNotMorningKg: number;
  /**
   * The weigh-in scatter is then scaled to what the person's own weigh-ins show around a weekly straight line (see
   * weigh-in-noise.ts), as if the setting above had been seen on this many degrees of freedom: with few weigh-ins it
   * barely moves, with many it follows the data. Infinity turns it off.
   */
  readonly scatterPriorWeighIns: number;
  /** Random error of one day's total intake, kcal; complete days and others. */
  readonly completeDaySd: number;
  readonly incompleteDaySd: number;
  /** Prior spread of B, the extra eaten on days that are not complete, kcal. */
  readonly incompleteOffsetSd: number;
  /** Drift of maintenance per day, kcal. */
  readonly driftSd: number;
  /** A change of weekly average intake larger than this shifts water and glycogen, kcal. */
  readonly waterTriggerKcal: number;
  /** For how many days after the change the trend weight is given extra freedom. */
  readonly waterDays: number;
  /** The freedom given to the trend weight per day while water shifts, kg. */
  readonly waterSdKg: number;
}

export const DEFAULT_CALIBRATION_PARAMS: CalibrationParams = {
  priorShare: 0.12,
  scatterKg: 0.7,
  scatterNotMorningKg: 1.2,
  scatterPriorWeighIns: 12,
  completeDaySd: 400,
  incompleteDaySd: 700,
  incompleteOffsetSd: 600,
  driftSd: 8,
  waterTriggerKcal: 400,
  waterDays: 10,
  waterSdKg: 0.4,
};

type Vec = [number, number, number];
type Mat = [Vec, Vec, Vec];

/** The days on which a large change of intake is shifting water, judged by complete days only. */
function waterDays(days: readonly LocalDay[], intake: ReadonlyMap<LocalDay, DayIntake>, params: CalibrationParams): Set<LocalDay> {
  const out = new Set<LocalDay>();
  const mean = (xs: readonly LocalDay[]): number | undefined => {
    const k = xs.flatMap((d) => (intake.get(d)?.complete ? [intake.get(d)!.kcal] : []));
    return k.length >= 4 ? k.reduce((a, x) => a + x, 0) / k.length : undefined;
  };
  for (let i = 7; i + 7 <= days.length; i++) {
    const before = mean(days.slice(i - 7, i));
    const after = mean(days.slice(i, i + 7));
    if (before === undefined || after === undefined || Math.abs(after - before) <= params.waterTriggerKcal) continue;
    for (const d of days.slice(i, i + params.waterDays)) out.add(d);
  }
  return out;
}

function runFilter(input: CalibrationInput, params: CalibrationParams): Omit<Calibration, 'scatterScale'> {
  const { intake, priorMaintenance } = input;
  const priorSd = priorMaintenance * params.priorShare;
  const days: LocalDay[] = [];
  for (let d = input.from; d <= input.today; d = addDays(d, 1)) days.push(d);
  const weighIns = new Map<LocalDay, WeighIn[]>();
  for (const w of input.weighIns) weighIns.set(w.day, [...(weighIns.get(w.day) ?? []), w]);

  const complete = days.filter((d) => d < input.today && intake.get(d)?.complete);
  const typical = complete.length ? complete.reduce((a, d) => a + intake.get(d)!.kcal, 0) / complete.length : priorMaintenance;
  const water = waterDays(days.slice(0, -1), intake, params);

  let x: Vec | undefined;
  let P: Mat = [
    [0, 0, 0],
    [0, priorSd ** 2, 0],
    [0, 0, params.incompleteOffsetSd ** 2],
  ];
  const trend: { day: LocalDay; kg: number; sd: number }[] = [];
  let surpriseSum = 0;
  let surprises = 0;

  for (const day of days) {
    for (const w of weighIns.get(day) ?? []) {
      let r = (w.morning ? params.scatterKg : params.scatterNotMorningKg) ** 2;
      if (!x) {
        x = [w.kg, priorMaintenance, 0];
        P[0][0] = r;
        continue;
      }
      const innovation = w.kg - x[0];
      const z = Math.abs(innovation) / Math.sqrt(P[0][0] + r);
      surpriseSum += Math.min(z * z, 9);
      surprises++;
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
    P[0][0] += ((known ? params.completeDaySd : params.incompleteDaySd) / KCAL_PER_KG) ** 2 + (water.has(day) ? params.waterSdKg ** 2 : 0);
    P[1][1] += params.driftSd ** 2;
    x = [x0, x[1], x[2]];
  }

  const sd = Math.sqrt(P[1][1]);
  return {
    maintenance: x ? x[1] : priorMaintenance,
    sd: x ? sd : priorSd,
    dataShare: x ? Math.max(0, 1 - P[1][1] / priorSd ** 2) : 0,
    trend,
    completeDays: complete.length,
    ...(surprises ? { consistency: { weighIns: surprises, meanSquaredSurprise: surpriseSum / surprises } } : {}),
  };
}

/** Bounds on how far the scatter may be scaled: a safety limit, so a strange stretch of data cannot switch the filter off or make it ignore the scale. */
const SCATTER_SCALE_RANGE = [0.5, 3] as const;

/** A weigh-in this far from its week's line is left out of the scatter: well above any real scatter. */
const GROSS_ERROR_SCATTERS = 4;

/**
 * Runs the filter with the weigh-in scatter scaled to this person. The scatter is the one setting that is both visible
 * in the person's own data and a poor fit for some of them (a scale that varies, weighing at different times); the
 * sweep in test/sim shows the others change little or cannot be seen. It is read from the weigh-ins alone, around a
 * straight line per week, so a misjudged intake cannot pass for a noisy scale; `consistency` then says how well the
 * result fits.
 */
export function calibrate(input: CalibrationInput, params: CalibrationParams = DEFAULT_CALIBRATION_PARAMS): Calibration {
  const seen = Number.isFinite(params.scatterPriorWeighIns) ? estimateWeighInScatter(input.weighIns, GROSS_ERROR_SCATTERS * params.scatterKg) : undefined;
  if (!seen) return { ...runFilter(input, params), scatterScale: 1 };
  const variance = (seen.dof * seen.variance + params.scatterPriorWeighIns * params.scatterKg ** 2) / (seen.dof + params.scatterPriorWeighIns);
  const scale = Math.min(SCATTER_SCALE_RANGE[1], Math.max(SCATTER_SCALE_RANGE[0], Math.sqrt(variance) / params.scatterKg));
  const scaled = { ...params, scatterKg: params.scatterKg * scale, scatterNotMorningKg: params.scatterNotMorningKg * scale };
  return { ...runFilter(input, scaled), scatterScale: scale };
}
