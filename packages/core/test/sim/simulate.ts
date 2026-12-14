/**
 * A simulated person with a known maintenance, eating, logging and weighing with noise, for testing `calibrate`.
 * By default the world is the filter's own model (meal errors as a share of each meal, as DEFAULT_CALIBRATION_SETTINGS
 * says), so a test or the sensitivity sweep can change either side and see what happens when they disagree. The
 * weigh-in scatter and the incomplete days are not settings: the filter estimates them, so the world can set them freely.
 */
import { addDays, calibrate, DEFAULT_CALIBRATION_SETTINGS, type Calibration, type CalibrationSettings, type DayIntake, type LocalDay, type WeighIn } from '../../src';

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
  /** True maintenance at the starting weight, kcal/day. */
  truth: number;
  /** The formula's estimate handed to the filter. */
  prior: number;
  eat?: (i: number) => number;
  complete?: (i: number) => boolean;
  weigh?: (i: number) => boolean;
  /** Whether day i's weigh-in is in the morning. Default always. */
  morning?: (i: number) => boolean;
  /** Water on the scale on day i, kg. */
  water?: (i: number) => number;
  /** Scatter of a morning weigh-in, kg. Default 0.7. */
  weighSd?: number;
  /** Scatter of a weigh-in at another time, kg. Default 1.2. */
  otherWeighSd?: number;
  /** Day-to-day variation of what is really eaten, kcal. Default 350. */
  eatSd?: number;
  /** Meals a day, eaten in equal parts. Default 3. */
  meals?: number;
  /** Error of a logged meal as a share of it. Default: what the filter assumes. */
  mealErrorShare?: number;
  /** Logged total as a share of what was eaten on complete days (a steady under- or over-estimate). Default 1. */
  logFactor?: number;
  /** What is logged on a day that is not complete, as a share of what was eaten. Default 0.4. */
  incompleteShare?: number;
  /** True maintenance wandering, kcal per day. Default 0. */
  driftSd?: number;
  /** A weekly rhythm in the scale (higher at weekends), amplitude in kg. Default 0. */
  weekRhythmKg?: number;
  /** A change of true maintenance on day i on top of the rest (a new habit), kcal/day. Default 0. */
  shift?: (i: number) => number;
  /** How true maintenance changes per kg of weight, kcal/day; also handed to the filter. Default 0. */
  perKg?: number;
}

export interface Run {
  readonly result: Calibration;
  /** What maintenance should come out as today, in the app's own kcal: the true value times the logging factor. */
  readonly truth: number;
}

export function simulateRun(s: Sim, seed: number, settings?: CalibrationSettings): Run {
  const gauss = rng(seed);
  const from: LocalDay = '2026-11-27';
  const intake = new Map<LocalDay, DayIntake>();
  const weighIns: WeighIn[] = [];
  const factor = s.logFactor ?? 1;
  const meals = s.meals ?? 3;
  const share = s.mealErrorShare ?? DEFAULT_CALIBRATION_SETTINGS.mealErrorShare;
  const perKg = s.perKg ?? 0;
  const start = 85;
  let m = s.truth;
  let w = start;
  for (let i = 0; i <= s.days; i++) {
    const day = addDays(from, i);
    if (s.weigh?.(i) ?? true) {
      const morning = s.morning?.(i) ?? true;
      const scatter = morning ? (s.weighSd ?? 0.7) : (s.otherWeighSd ?? 1.2);
      weighIns.push({ day, kg: w + (s.water?.(i) ?? 0) + (s.weekRhythmKg ?? 0) * Math.cos((2 * Math.PI * (i - 5)) / 7) + gauss(scatter), morning });
    }
    const eaten = (s.eat?.(i) ?? s.truth) + gauss(s.eatSd ?? 350);
    const complete = s.complete?.(i) ?? true;
    const shown = complete ? 1 : (s.incompleteShare ?? 0.4);
    const logged = Array.from({ length: meals }, () => {
      const meal = (eaten * shown) / meals;
      return factor * (meal + gauss(share * meal));
    });
    intake.set(day, { kcal: logged.reduce((a, x) => a + x, 0), complete, kcalSquares: logged.reduce((a, x) => a + x * x, 0) });
    if (s.driftSd) m += gauss(s.driftSd);
    w += (eaten - (m + (s.shift?.(i) ?? 0) + perKg * (w - start))) / 7700;
  }
  const first = weighIns[0]?.kg ?? start;
  const result = calibrate({ from, today: addDays(from, s.days), intake, weighIns, priorMaintenance: s.prior + perKg * (first - start), maintenancePerKg: perKg }, settings);
  return { result, truth: factor * (m + (s.shift?.(s.days) ?? 0) + perKg * (w - start)) };
}

export const simulate = (s: Sim, seed: number, settings?: CalibrationSettings): Calibration => simulateRun(s, seed, settings).result;

export const mean = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0) / xs.length;

/** How a batch of simulated people fared: error of maintenance, how often the stated uncertainty covered the truth, and the fitted morning scatter. */
export function score(s: Sim, n = 100, settings?: CalibrationSettings) {
  const rs = Array.from({ length: n }, (_, i) => simulateRun(s, i + 1, settings));
  return {
    rmse: Math.sqrt(mean(rs.map((r) => (r.result.maintenance - r.truth) ** 2))),
    bias: mean(rs.map((r) => r.result.maintenance - r.truth)),
    coverage: mean(rs.map((r) => (Math.abs(r.result.maintenance - r.truth) < 2 * r.result.sd ? 1 : 0))),
    sd: mean(rs.map((r) => r.result.sd)),
    scatter: mean(rs.map((r) => r.result.fit?.morningSdKg ?? NaN)),
  };
}
