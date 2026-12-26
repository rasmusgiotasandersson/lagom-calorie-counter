/**
 * A simulated person with a known maintenance, eating, logging and weighing with noise, for testing `calibrate`.
 * By default the world is the filter's own model (meal errors as a share of each meal, as DEFAULT_CALIBRATION_SETTINGS
 * says), so a test or the sensitivity sweep can change either side and see what happens when they disagree. The
 * weigh-in scatter and the incomplete days are not settings: the filter estimates them, so the world can set them freely.
 */
import { addDays, calibrate, type AmountSource, DEFAULT_CALIBRATION_SETTINGS, type Calibration, type CalibrationSettings, type DayIntake, type LocalDay, type WeighIn } from '../../src';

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
  /** Share of energy eaten as carbohydrate on day i. Default 0.45. */
  carbShare?: (i: number) => number;
  /**
   * True glycogen water, kg from the usual carbohydrate (day 0's plan) to none. Default 1.5. It moves on the scale by
   * the same physiology the filter assumes, with its own time constant.
   */
  waterKg?: number;
  /** True time constant of the water, days. Default 3. */
  waterDays?: number;
  /** A lingering deviation of the scale, kg (its spread), carried from day to day with the share `lingerPersistence`. Default 0. */
  lingerKg?: number;
  /** Share of the lingering deviation left the next day. Default 0.5. */
  lingerPersistence?: number;
  /** Whether carbohydrate is logged. Default true. */
  logCarbs?: boolean;
  /** Scatter of a morning weigh-in, kg. Default 0.7. */
  weighSd?: number;
  /** Scatter of a weigh-in at another time, kg. Default 1.2. */
  otherWeighSd?: number;
  /** Day-to-day variation of what is really eaten, kcal. Default 350. */
  eatSd?: number;
  /** Meals a day, eaten in equal parts. Default 3. */
  meals?: number;
  /** Where every meal's amount comes from. Default photo. */
  amountSource?: AmountSource;
  /** Error of a logged meal as a share of it. Default: what the filter assumes for the amount source. */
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
  /** Energy eaten on day i and left out of the log, although the day is marked complete. Default 0. */
  unlogged?: (i: number) => number;
  /** Ask for the change in weight over the last this many days. */
  changeDays?: number;
}

export interface Run {
  readonly result: Calibration;
  /** What maintenance should come out as today, in the app's own kcal: the true value times the logging factor. */
  readonly truth: number;
  readonly weighIns: readonly WeighIn[];
  /** True change in tissue weight over the last `changeDays`, kg. */
  readonly change: number;
  readonly since: LocalDay;
}

export function simulateRun(s: Sim, seed: number, settings?: CalibrationSettings): Run {
  const gauss = rng(seed);
  const from: LocalDay = '2026-11-27';
  const intake = new Map<LocalDay, DayIntake>();
  const weighIns: WeighIn[] = [];
  const factor = s.logFactor ?? 1;
  const meals = s.meals ?? 3;
  const source = s.amountSource ?? 'photo';
  const d = DEFAULT_CALIBRATION_SETTINGS;
  const share = s.mealErrorShare ?? { photo: d.mealErrorShare, words: d.wordsErrorShare, weighed: d.weighedErrorShare, packaged: d.packagedErrorShare }[source];
  const perKg = s.perKg ?? 0;
  const start = 85;
  const carbShare = s.carbShare ?? (() => 0.45);
  const usualCarbs = ((s.eat?.(0) ?? s.truth) * carbShare(0)) / 4;
  let m = s.truth;
  let w = start;
  let water = 0;
  const phi = s.lingerPersistence ?? 0.5;
  let linger = s.lingerKg ? gauss(s.lingerKg) : 0;
  const sinceDay = s.days - (s.changeDays ?? s.days);
  let atSince = start;
  let atEnd = start;
  for (let i = 0; i <= s.days; i++) {
    if (i === sinceDay) atSince = w;
    if (i === s.days) atEnd = w;
    const day = addDays(from, i);
    if (s.weigh?.(i) ?? true) {
      const morning = s.morning?.(i) ?? true;
      const scatter = morning ? (s.weighSd ?? 0.7) : (s.otherWeighSd ?? 1.2);
      weighIns.push({ day, kg: w + (s.waterKg ?? 1.5) * water + linger + (s.weekRhythmKg ?? 0) * Math.cos((2 * Math.PI * (i - 5)) / 7) + gauss(scatter), morning });
    }
    const eaten = (s.eat?.(i) ?? s.truth) + gauss(s.eatSd ?? 350);
    const complete = s.complete?.(i) ?? true;
    const shown = complete ? 1 : (s.incompleteShare ?? 0.4);
    // Each meal logged with one error factor, which carries to its carbohydrate as well (a misjudged portion).
    const logged = Array.from({ length: meals }, () => {
      const meal = ((eaten - (s.unlogged?.(i) ?? 0)) * shown) / meals;
      return factor * (meal + gauss(share * meal));
    });
    const kcal = logged.reduce((a, x) => a + x, 0);
    intake.set(day, { kcal, complete, squares: { [source]: logged.reduce((a, x) => a + x * x, 0) }, ...(s.logCarbs === false ? {} : { carbsG: (kcal * carbShare(i)) / 4 }) });
    if (s.lingerKg) linger = phi * linger + gauss(s.lingerKg * Math.sqrt(1 - phi * phi));
    water += ((eaten * carbShare(i)) / 4 / usualCarbs - 1 - water) / (s.waterDays ?? 3);
    if (s.driftSd) m += gauss(s.driftSd);
    w += (eaten - (m + (s.shift?.(i) ?? 0) + perKg * (w - start))) / 7700;
  }
  const first = weighIns[0]?.kg ?? start;
  const since = addDays(from, sinceDay);
  const result = calibrate({ changeSince: since, from, today: addDays(from, s.days), intake, weighIns, priorMaintenance: s.prior + perKg * (first - start), maintenancePerKg: perKg }, settings);
  return { result, weighIns, since, change: atEnd - atSince, truth: factor * (m + (s.shift?.(s.days) ?? 0) + perKg * (w - start)) };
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
