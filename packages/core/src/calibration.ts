/**
 * Calibration: inferring the user's maintenance, in the app's own kcal, from logged intake and weigh-ins
 * (spec: Calibration loop). The model is plain energy balance:
 *
 *   W(t+1) = W(t) + (I(t) − M(t)) / ρ        weight follows intake minus maintenance
 *   X(t)   = I(t) + η(t)                       logged intake is the true intake plus an error
 *   Y      = W(t) + ε                          a weigh-in is the weight plus scatter
 *
 * with η and ε normally distributed and independent from day to day. Maintenance moves with weight by the formula's
 * own slope, M(t) = M + k·(W(t) − W₀), and M itself drifts slowly for every other reason (activity, season, the
 * body adapting to a diet), as a random walk. A Kalman filter over
 * three unknowns computes this model exactly, one day at a time:
 *
 *   W  trend weight at the start of the day (kg)
 *   M  maintenance at the first weigh-in's weight, drifting (kcal/day as the app counts them)
 *   B  how much more the user eats on days that are not complete than on complete ones (kcal/day)
 *
 * The filter also gives the likelihood of the weigh-ins (how probable they are under the model), with the true
 * intakes integrated out. The weigh-in scatter, morning and other, is set where that likelihood is highest: maximum
 * likelihood. How much a day that is not complete may differ from a typical one is the spread of the person's own
 * complete days (a day's intake moves the weight by too little against the scale's scatter for the likelihood to see
 * it). The error of
 * a logged meal comes from the model benchmark, and the formula's estimate is the prior for M, so the result blends
 * from the formula toward the data exactly as fast as the data earns it.
 *
 * B is why a day that is not complete cannot simply be given a typical intake with some noise: noise would average
 * out over many such days, and the filter would grow confident from days it knows nothing about. An unknown offset
 * shared by all of them does not average out, so with mostly incomplete days M stays near the prior. B starts with
 * no prior of its own: only the data says what it is.
 */

import { addDays, type LocalDay } from './days';
import type { DayIntake } from './budget';
import { KCAL_PER_KG } from './profile';

export interface WeighIn {
  readonly day: LocalDay;
  readonly kg: number;
  /** Weighed before eating; others may scatter more, which is estimated separately. */
  readonly morning: boolean;
}

export interface CalibrationInput {
  /** First day with any logging or weigh-in. */
  readonly from: LocalDay;
  /** Today: its weigh-in counts, its intake does not yet. */
  readonly today: LocalDay;
  readonly intake: ReadonlyMap<LocalDay, DayIntake>;
  readonly weighIns: readonly WeighIn[];
  /** The formula's estimate, at the first weigh-in's weight. */
  readonly priorMaintenance: number;
  /** How much the formula's estimate changes per kg of body weight, kcal/day (its slope at the first weigh-in). 0 when unknown. */
  readonly maintenancePerKg?: number;
}

/** The noise levels fitted to this person's data. */
export interface CalibrationFit {
  /** Weigh-ins after the first, which the likelihood is made of. */
  readonly weighIns: number;
  /** Scatter of a morning weigh-in around the trend, kg. */
  readonly morningSdKg: number;
  /** Scatter of a weigh-in at another time, kg; undefined when there is none. */
  readonly otherSdKg?: number;
  /** Day-to-day spread of what is eaten, from the complete days, used for days that are not complete, kcal; undefined when there is none. */
  readonly incompleteDaySdKcal?: number;
  /** Natural log of the likelihood at the fitted levels, for comparing models on the same data. */
  readonly logLikelihood: number;
}

export interface Calibration {
  /** Maintenance today, at today's trend weight. */
  readonly maintenance: number;
  /** One standard error, kcal/day. */
  readonly sd: number;
  /** 0 = the formula alone, 1 = the formula no longer matters. */
  readonly dataShare: number;
  /** Trend weight for each day from the first weigh-in. */
  readonly trend: readonly { readonly day: LocalDay; readonly kg: number }[];
  readonly completeDays: number;
  /** Undefined before there are two weigh-ins. */
  readonly fit?: CalibrationFit;
  /** What a morning weigh-in today should show: the trend and its spread, scatter included. For checking a new entry. */
  readonly expected?: { readonly kg: number; readonly sd: number };
}

/**
 * The numbers calibration takes as given, each with where it comes from. A parameter so the sensitivity sweep and the
 * tests can vary them.
 */
export interface CalibrationSettings {
  /**
   * Error of one logged meal's kcal, as a share of the logged value (one standard deviation). From the model benchmark:
   * the chosen model on 80 Nutrition5k plates, gram factor applied, its mean error removed (that part is a steady bias,
   * which maintenance absorbs because it is counted in the app's own kcal). See tools/model-bench, per-dish.csv. The
   * measures of that spread agree on 0.40: the log of estimate over truth 0.39, the error as a share of the truth 0.39,
   * the mean absolute error of 31.7% read as a normal spread 0.40; as a share of the estimate it is 0.45, raised by two
   * plates the model misjudged two- to threefold, and 0.39 without them.
   */
  readonly mealErrorShare: number;
  /** Error of the formula's maintenance as a share of it: the round 10% such formulas are commonly quoted at (spec: Calibration needs). */
  readonly formulaShare: number;
  /**
   * Long-run bias of the photo estimates left after the gram factor, as a share: the benchmark's 90% range of −8.1% to
   * +6.7% (spec: Models), read as a normal spread (its width over 2 × 1.645).
   */
  readonly photoBiasShare: number;
  /** Energy of a kilogram of weight change: the common rule of thumb for fat tissue (3,500 kcal per pound). */
  readonly kcalPerKg: number;
  /**
   * How fast maintenance may change for reasons other than weight, kcal/day per day as a random walk (so its spread
   * after N days is this times √N). Weight's own effect is in the model already; this is the rest. A reasoned
   * judgement, not a measurement: activity changes (5,000 more steps a day is about 170 kcal by the app's own step
   * formula; three 45-minute sessions a week about 110), seasons (100–200 kcal, mostly steps) and the body saving
   * energy during a long deficit (commonly put at 100–200 kcal beyond what weight explains) can each move it by
   * 100–200 kcal over one to three months; ageing is negligible, and a menstrual cycle or a short illness comes and
   * goes within days, which is noise rather than drift. 150 kcal as one standard deviation over 90 days gives
   * 150/√90 ≈ 15: about 80 kcal over a month, 140 over a quarter, 290 over a year.
   */
  readonly driftKcalPerDay: number;
}

export const DEFAULT_CALIBRATION_SETTINGS: CalibrationSettings = {
  mealErrorShare: 0.4,
  formulaShare: 0.1,
  photoBiasShare: (0.081 + 0.067) / (2 * 1.645),
  kcalPerKg: KCAL_PER_KG,
  driftKcalPerDay: 15,
};

/** Spread of the formula's maintenance as a share of it: its own error and the photo bias, independent, so they add as variances. */
export const priorShare = (s: CalibrationSettings): number => Math.hypot(s.formulaShare, s.photoBiasShare);

/**
 * Where the search for the weigh-in scatter stays, kg. The lower end is the rounding of a weight entered to 0.1 kg
 * (0.1/√12), below which no scatter can be; the upper end is far above any bathroom scale, only to give the search an end.
 */
const SCATTER_RANGE_KG = [0.1 / Math.sqrt(12), 10] as const;
/**
 * B's starting spread: far wider than any daily intake, so the data alone says what it is. Checked when written: at ten
 * times this width, maintenance moved by under 10 kcal on simulated people with incomplete days, against a standard
 * error above 200.
 */
const OFFSET_DIFFUSE_KCAL = 10_000;
/** The search stops when no level moves by more than this share: well below what the data can tell apart. */
const SEARCH_TOLERANCE = 0.005;

type Vec = [number, number, number];
type Mat = [Vec, Vec, Vec];

interface Noise {
  readonly morningKg: number;
  readonly otherKg: number;
}

interface Run {
  readonly maintenance: number;
  readonly sd: number;
  readonly dataShare: number;
  readonly trend: { day: LocalDay; kg: number }[];
  readonly completeDays: number;
  readonly weighIns: number;
  readonly logLikelihood: number;
  readonly trendVariance: number;
}

/** The complete days before today, their average and their spread (sample standard deviation; 0 with fewer than two). */
function completeDays(input: CalibrationInput): { complete: LocalDay[]; typical: number; spread: number } {
  const complete: LocalDay[] = [];
  for (let d = input.from; d < input.today; d = addDays(d, 1)) if (input.intake.get(d)?.complete) complete.push(d);
  const kcal = complete.map((d) => input.intake.get(d)!.kcal);
  const typical = kcal.length ? kcal.reduce((a, x) => a + x, 0) / kcal.length : input.priorMaintenance;
  const spread = kcal.length > 1 ? Math.sqrt(kcal.reduce((a, x) => a + (x - typical) ** 2, 0) / (kcal.length - 1)) : 0;
  return { complete, typical, spread };
}

function runFilter(input: CalibrationInput, s: CalibrationSettings, noise: Noise): Run {
  const { intake, priorMaintenance } = input;
  const rho = s.kcalPerKg;
  const k = input.maintenancePerKg ?? 0;
  const priorSd = priorMaintenance * priorShare(s);
  const days: LocalDay[] = [];
  for (let d = input.from; d <= input.today; d = addDays(d, 1)) days.push(d);
  const weighIns = new Map<LocalDay, WeighIn[]>();
  for (const w of input.weighIns) weighIns.set(w.day, [...(weighIns.get(w.day) ?? []), w]);

  const { complete, typical, spread } = completeDays(input);

  let x: Vec | undefined;
  let P: Mat = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  let w0 = 0;
  const trend: { day: LocalDay; kg: number }[] = [];
  let logLikelihood = 0;
  let used = 0;

  for (const day of days) {
    for (const w of weighIns.get(day) ?? []) {
      const r = (w.morning ? noise.morningKg : noise.otherKg) ** 2;
      if (!x) {
        x = [w.kg, priorMaintenance, 0];
        w0 = w.kg;
        P = [
          [r, 0, 0],
          [0, priorSd ** 2, 0],
          [0, 0, OFFSET_DIFFUSE_KCAL ** 2],
        ];
        continue;
      }
      const innovation = w.kg - x[0];
      const v = P[0][0] + r;
      logLikelihood -= 0.5 * (Math.log(2 * Math.PI * v) + innovation ** 2 / v);
      used++;
      const gain: Vec = [P[0][0] / v, P[1][0] / v, P[2][0] / v];
      x = [x[0] + gain[0] * innovation, x[1] + gain[1] * innovation, x[2] + gain[2] * innovation];
      const row = P[0];
      P = P.map((p, i) => p.map((q, j) => q - gain[i]! * row[j]!)) as Mat;
    }
    if (!x) continue;
    trend.push({ day, kg: x[0] });
    if (day === input.today) break;

    const logged = intake.get(day);
    const known = logged?.complete === true;
    const eaten = known ? logged.kcal : Math.max(typical, logged?.kcal ?? 0);
    // The logged meals' own error, on any day; a day that is not complete adds the unknown rest.
    const mealVariance = s.mealErrorShare ** 2 * (logged?.kcalSquares ?? (logged?.kcal ?? 0) ** 2);
    const intakeVariance = mealVariance + (known ? 0 : spread ** 2);
    // W' = W − (M + k·(W − W₀))/ρ + (eaten [+ B])/ρ
    const f: Vec = [1 - k / rho, -1 / rho, known ? 0 : 1 / rho];
    const next = f[0] * x[0] + f[1] * x[1] + f[2] * x[2] + (eaten + k * w0) / rho;
    const F: Mat = [f, [0, 1, 0], [0, 0, 1]];
    const FP = F.map((fr) => [0, 1, 2].map((j) => fr[0] * P[0][j]! + fr[1] * P[1][j]! + fr[2] * P[2][j]!)) as Mat;
    P = FP.map((row) => F.map((fr) => row[0] * fr[0] + row[1] * fr[1] + row[2] * fr[2])) as Mat;
    P[0][0] += intakeVariance / rho ** 2;
    P[1][1] += s.driftKcalPerDay ** 2;
    x = [next, x[1], x[2]];
  }

  if (!x) return { maintenance: priorMaintenance, sd: priorSd, dataShare: 0, trend, completeDays: complete.length, weighIns: 0, logLikelihood: 0, trendVariance: 0 };
  // Maintenance today is M at today's trend weight.
  const variance = P[1][1] + k * k * P[0][0] + 2 * k * P[0][1];
  return {
    maintenance: x[1] + k * (x[0] - w0),
    sd: Math.sqrt(variance),
    dataShare: Math.max(0, 1 - P[1][1] / priorSd ** 2),
    trend,
    completeDays: complete.length,
    weighIns: used,
    logLikelihood,
    trendVariance: P[0][0],
  };
}

/** The maximum of a function of one variable on [lo, hi], searched on a log scale by golden section. */
function maximizeLog(f: (v: number) => number, lo: number, hi: number): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let a = Math.log(lo);
  let b = Math.log(hi);
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  let fc = f(Math.exp(c));
  let fd = f(Math.exp(d));
  while (b - a > SEARCH_TOLERANCE) {
    if (fc >= fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - g * (b - a);
      fc = f(Math.exp(c));
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + g * (b - a);
      fd = f(Math.exp(d));
    }
  }
  return Math.exp((a + b) / 2);
}

/**
 * Finds the weigh-in scatter under which the person's weigh-ins are most probable: the morning one, then the other,
 * in turn until neither moves. The other is left out when there is no weigh-in at another time.
 */
function fitNoise(input: CalibrationInput, s: CalibrationSettings): { noise: Noise; other: boolean } {
  const sorted = [...input.weighIns].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const other = sorted.slice(1).some((w) => !w.morning);
  const ll = (n: Noise) => runFilter(input, s, n).logLikelihood;
  // Each search covers its whole range, so the start only orders the first pass: the middle of the range on a log scale.
  const mid = Math.sqrt(SCATTER_RANGE_KG[0] * SCATTER_RANGE_KG[1]);
  let noise: Noise = { morningKg: mid, otherKg: mid };
  const moved = (a: number, b: number) => Math.abs(Math.log(a / b)) > SEARCH_TOLERANCE;
  for (;;) {
    const before = noise;
    const morningKg = maximizeLog((v) => ll({ morningKg: v, otherKg: other ? noise.otherKg : v }), ...SCATTER_RANGE_KG);
    noise = { morningKg, otherKg: other ? noise.otherKg : morningKg };
    if (!other) break;
    noise = { ...noise, otherKg: maximizeLog((v) => ll({ ...noise, otherKg: v }), ...SCATTER_RANGE_KG) };
    if (!moved(noise.morningKg, before.morningKg) && !moved(noise.otherKg, before.otherKg)) break;
  }
  return { noise, other };
}

export function calibrate(input: CalibrationInput, settings: CalibrationSettings = DEFAULT_CALIBRATION_SETTINGS): Calibration {
  if (input.weighIns.length < 2) {
    // One weigh-in fixes the trend's start and says nothing about maintenance or the scatter.
    const r = runFilter(input, settings, { morningKg: SCATTER_RANGE_KG[0], otherKg: SCATTER_RANGE_KG[0] });
    return { maintenance: r.maintenance, sd: r.sd, dataShare: r.dataShare, trend: r.trend, completeDays: r.completeDays };
  }
  const { noise, other } = fitNoise(input, settings);
  const r = runFilter(input, settings, noise);
  const { spread } = completeDays(input);
  let incomplete = false;
  for (let d = r.trend[0]?.day ?? input.today; d < input.today; d = addDays(d, 1)) if (!input.intake.get(d)?.complete) incomplete = true;
  const today = r.trend.at(-1);
  return {
    maintenance: r.maintenance,
    sd: r.sd,
    dataShare: r.dataShare,
    trend: r.trend,
    completeDays: r.completeDays,
    fit: {
      weighIns: r.weighIns,
      morningSdKg: noise.morningKg,
      ...(other ? { otherSdKg: noise.otherKg } : {}),
      ...(incomplete ? { incompleteDaySdKcal: spread } : {}),
      logLikelihood: r.logLikelihood,
    },
    ...(today ? { expected: { kg: today.kg, sd: Math.sqrt(r.trendVariance + noise.morningKg ** 2) } } : {}),
  };
}

/**
 * How rarely an honest weigh-in may be questioned at entry: once in a thousand, about once in three years of daily
 * weighing. A product choice, not a measurement. The matching distance is the normal distribution's two-sided
 * quantile for it.
 */
export const WEIGH_IN_FALSE_ALARM = 0.001;
const WEIGH_IN_QUESTION_Z = 3.2905;

/** Whether a new weigh-in today is far enough from what the data expects to ask the user whether it was typed right. */
export function questionableWeighIn(calibration: Calibration, kg: number, morning = true): boolean {
  const e = calibration.expected;
  const fit = calibration.fit;
  if (e === undefined || fit === undefined) return false;
  const trendVariance = e.sd ** 2 - fit.morningSdKg ** 2;
  const scatter = morning ? fit.morningSdKg : (fit.otherSdKg ?? fit.morningSdKg);
  return Math.abs(kg - e.kg) > WEIGH_IN_QUESTION_Z * Math.sqrt(trendVariance + scatter ** 2);
}
