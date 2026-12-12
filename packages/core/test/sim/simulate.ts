/**
 * A simulated person with a known maintenance, eating, logging and weighing with noise, for testing `calibrate`.
 * Every setting of the world defaults to what the filter assumes (see DEFAULT_CALIBRATION_PARAMS), so a test or the
 * sensitivity sweep can change either side and see what happens when they disagree.
 */
import { addDays, calibrate, type Calibration, type CalibrationParams, type DayIntake, type LocalDay, type WeighIn } from '../../src';

export function rng(seed: number) {
  let a = seed;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (sd: number) => sd * Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
}

export interface Sim {
  days: number;
  /** True maintenance, kcal/day. */
  truth: number;
  /** The formula's estimate handed to the filter. */
  prior: number;
  eat?: (i: number) => number;
  complete?: (i: number) => boolean;
  weigh?: (i: number) => boolean;
  /** Water on the scale on day i, kg. */
  water?: (i: number) => number;
  /** Scatter of a weigh-in, kg. Default 0.7. */
  weighSd?: number;
  /** Day-to-day variation of what is really eaten, kcal. Default 350. */
  eatSd?: number;
  /** Random error of a complete day's logged total, kcal. Default 200. */
  logSd?: number;
  /** Logged total as a share of what was eaten on complete days (a steady under- or over-estimate). Default 1. */
  logFactor?: number;
  /** What is logged on a day that is not complete, as a share of what was eaten. Default 0.4. */
  incompleteShare?: number;
  /** True maintenance wandering, kcal per day. Default 0. */
  driftSd?: number;
  /** A weekly rhythm in the scale (higher at weekends), amplitude in kg. Default 0. */
  weekRhythmKg?: number;
}

export interface Run {
  readonly result: Calibration;
  /** What maintenance should come out as, in the app's own kcal: the true value times the logging factor. */
  readonly truth: number;
}

export function simulateRun(s: Sim, seed: number, params?: CalibrationParams): Run {
  const gauss = rng(seed);
  const from: LocalDay = '2026-11-27';
  const intake = new Map<LocalDay, DayIntake>();
  const weighIns: WeighIn[] = [];
  const factor = s.logFactor ?? 1;
  let m = s.truth;
  let w = 85;
  for (let i = 0; i <= s.days; i++) {
    const day = addDays(from, i);
    if (s.weigh?.(i) ?? true) weighIns.push({ day, kg: w + (s.water?.(i) ?? 0) + (s.weekRhythmKg ?? 0) * Math.cos((2 * Math.PI * (i - 5)) / 7) + gauss(s.weighSd ?? 0.7), morning: true });
    const eaten = (s.eat?.(i) ?? s.truth) + gauss(s.eatSd ?? 350);
    const complete = s.complete?.(i) ?? true;
    intake.set(day, { kcal: complete ? factor * (eaten + gauss(s.logSd ?? 200)) : eaten * (s.incompleteShare ?? 0.4), complete });
    if (s.driftSd) m += gauss(s.driftSd);
    w += (eaten - m) / 7700;
  }
  const result = calibrate({ from, today: addDays(from, s.days), intake, weighIns, priorMaintenance: s.prior }, params);
  return { result, truth: factor * m };
}

export const simulate = (s: Sim, seed: number, params?: CalibrationParams): Calibration => simulateRun(s, seed, params).result;

export const mean = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0) / xs.length;

/** How a batch of simulated people fared: error of maintenance, how often the stated uncertainty covered the truth, and the fit diagnostic. */
export function score(s: Sim, n = 100, params?: CalibrationParams) {
  const rs = Array.from({ length: n }, (_, i) => simulateRun(s, i + 1, params));
  return {
    rmse: Math.sqrt(mean(rs.map((r) => (r.result.maintenance - r.truth) ** 2))),
    coverage: mean(rs.map((r) => (Math.abs(r.result.maintenance - r.truth) < 2 * r.result.sd ? 1 : 0))),
    sd: mean(rs.map((r) => r.result.sd)),
    surprise: mean(rs.map((r) => r.result.consistency?.meanSquaredSurprise ?? NaN)),
  };
}
