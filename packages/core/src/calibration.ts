/**
 * Calibration: inferring the user's maintenance, in the app's own kcal, from logged intake and weigh-ins
 * (spec: Calibration loop). The model is plain energy balance:
 *
 *   W(t+1) = W(t) + (I(t) − M(t)) / ρ        weight follows intake minus maintenance
 *   X(t)   = I(t) + η(t)                       logged intake is the true intake plus an error
 *   Y      = W(t) + S·g(t) + E(t) + ε          a weigh-in is the weight, plus water, plus a lingering deviation, plus scatter
 *   E(t+1) = φ·E(t) + ν(t)                     the lingering deviation keeps a share φ of itself from day to day
 *
 * with η, ε and ν normally distributed and independent from day to day. Maintenance moves with weight by the formula's
 * own slope, M(t) = M + k·(W(t) − W₀), and M itself drifts slowly for every other reason (activity, season, the
 * body adapting to a diet), as a random walk. The water term is glycogen and the water bound to it, which follow
 * carbohydrate: g(t) is how far recent carbohydrate is from the person's usual, as a share, computed from the log
 * before the filter runs, and S is how many kg the scale moves between the usual and none. Water carries no energy,
 * so W is tissue only. E is what makes the scale stay high or low for some days for reasons the log does not show
(salt, gut content, training, a menstrual cycle), so that daily weigh-ins are not counted as more independent than
they are. A Kalman filter over five unknowns (and, when a change is asked for, a kept copy of one) computes this model exactly, one day at a time:
 *
 *   W  tissue weight at the start of the day (kg)
 *   M  maintenance at the first weigh-in's weight, drifting (kcal/day as the app counts them)
 *   B  how much more the user eats on days that are not complete than on complete ones (kcal/day)
 *   S  the person's glycogen water, kg from usual carbohydrate to none
 *   E  today's lingering deviation of the scale (kg)
 *
 * The filter also gives the likelihood of the weigh-ins (how probable they are under the model), with the true
 * intakes integrated out. The weigh-in scatter, morning and other, and the size and persistence of the lingering
 * deviation are set where that likelihood is highest: maximum likelihood. How much a day that is not complete may differ from a typical one is the spread of the person's own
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
import type { Meal, MealItem } from './model';
import { KCAL_PER_KG } from './profile';
import { resolveItem, type Lookup } from './resolve';

/**
 * Where a logged amount came from, which sets how far its kcal may be off: judged by the model from a photo, from the
 * user's words ("two slices"), or given as a weight, either of a food from the tables or of a packaged product.
 */
export type AmountSource = 'photo' | 'words' | 'weighed' | 'packaged';
export type AmountSquares = Partial<Record<AmountSource, number>>;

/**
 * An item's amount source. A weight the user gave (`stated`), or an item added by hand without the model, counts as
 * weighed: a typed number is taken as weighed or read off a package, which overstates its precision when it was a
 * guess. Items from before the source was kept count as photo when suggested live, as weighed otherwise.
 */
export function amountSource(item: MealItem, lookup: Lookup): AmountSource {
  const from = item.suggested?.from ?? (item.via === 'live' && item.suggested ? 'photo' : 'stated');
  if (from !== 'stated') return from;
  const food = item.ref?.kind === 'food' ? lookup.foods.get(item.ref.foodId) : undefined;
  return food?.source === 'product' ? 'packaged' : 'weighed';
}

/**
 * The meal's kcal per amount source, each squared: one meal's errors from one source go together (a misjudged plate is
 * misjudged as a whole), different meals' and sources' are independent.
 */
export function amountSquares(meal: Meal, lookup: Lookup): AmountSquares {
  const kcal: AmountSquares = {};
  for (const item of meal.items) {
    const k = resolveItem(item, lookup).nutrients.ENERC_KCAL ?? 0;
    const source = amountSource(item, lookup);
    kcal[source] = (kcal[source] ?? 0) + k;
  }
  const out: AmountSquares = {};
  for (const [source, k] of Object.entries(kcal) as [AmountSource, number][]) out[source] = k * k;
  return out;
}

/** Sums the squares of several meals, per source. */
export function addSquares(a: AmountSquares, b: AmountSquares): AmountSquares {
  const out: AmountSquares = { ...a };
  for (const [source, v] of Object.entries(b) as [AmountSource, number][]) out[source] = (out[source] ?? 0) + v;
  return out;
}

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
  /** When set, the result tells how tissue weight changed from the start of this day to today. */
  readonly changeSince?: LocalDay;
}

/** The noise levels fitted to this person's data. */
export interface CalibrationFit {
  /** Weigh-ins after the first, which the likelihood is made of. */
  readonly weighIns: number;
  /** Scatter of a morning weigh-in around the trend, kg. */
  readonly morningSdKg: number;
  /** Scatter of a weigh-in at another time, kg; undefined when there is none. */
  readonly otherSdKg?: number;
  /** The lingering deviation: its spread (kg) and the share of it left the next day. A spread at the bottom of the search range, or a share near 0, means none was found. */
  readonly lingering: { readonly sdKg: number; readonly persistence: number };
  /**
   * Each weigh-in after the first, as its distance from what the filter predicted divided by the spread of that
   * prediction. Under the model they are independent with spread 1, so `blockVariance` over them is a check of it.
   */
  readonly innovations: readonly number[];
  /** Day-to-day spread of what is eaten, from the complete days, used for days that are not complete, kcal; undefined when there is none. */
  readonly incompleteDaySdKcal?: number;
  /** The glycogen water learnt for this person, kg from usual carbohydrate to none, and its standard error. Undefined without carbohydrate in the log. */
  readonly water?: { readonly kg: number; readonly sd: number; /** How far each day's water stood from usual, as a share of `kg`. */ readonly signal: ReadonlyMap<LocalDay, number> };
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
  /** Trend weight for each day from the first weigh-in: what the scale should show, glycogen water included. */
  readonly trend: readonly { readonly day: LocalDay; readonly kg: number }[];
  readonly completeDays: number;
  /** Undefined before there are two weigh-ins. */
  readonly fit?: CalibrationFit;
  /** What a morning weigh-in today should show, predicted from the days before, and its spread, scatter included. For checking a new entry. */
  readonly expected?: { readonly kg: number; readonly sd: number };
  /** Change in tissue weight (water and lingering deviations left out) from `changeSince` to today, and its standard error. */
  readonly change?: { readonly kg: number; readonly sd: number };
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
  /**
   * The same for an amount judged by the model from the user's words. Portions described in words or household
   * measures are commonly put at 25–30% off per item (portion-estimation studies, not traced to one measurement here),
   * and the food's own composition adds to that: 0.30.
   */
  readonly wordsErrorShare: number;
  /**
   * The same for a weight the user gave of a food from the tables. The amount is right; what is left is how this serving
   * differs from the table's value (the fat in a piece of meat, the water in a cooked dish), of which the part that
   * repeats for the same food is a steady bias that maintenance absorbs. A reasoned judgement: 0.10.
   */
  readonly weighedErrorShare: number;
  /**
   * The same for a weight or package of a product with its own label. The label's deviation from the truth repeats for
   * the product, so it is a steady bias, not noise; what is left is how one package differs from another: the fill,
   * whose spread EU rules on average quantity keep to about 2%, and batch-to-batch variation in contents: 0.05.
   */
  readonly packagedErrorShare: number;
  /**
   * Error of the formula's resting rate (Mifflin-St Jeor) against measured resting rate, one standard deviation as a
   * share. Validation studies put 70–87% of healthy adults within ±10% (Frankenfield 2003, Am J Clin Nutr: 78%;
   * a 2013 study of 337 adults: 87% normal weight, 75% obese; 125 women: 71%, with a spread of 153 kcal), which, read as a
   * normal spread with no bias, is 7.5–10%: 9%.
   */
  readonly restingShare: number;
  /**
   * Error of the activity factor judged from a few answers, as a share. No study measures it for answers like the
   * app's, so it is what is left of the error of whole predicted maintenance against doubly labelled water (the reference
   * measurement of energy use) once the resting rate's is taken out: about 16% for the whole (Porter 2019, Am J Clin
   * Nutr, adults over 65: a spread of 1,400 kJ, about 335 kcal, on about 2,100), so √(16² − 9²) ≈ 13%. The weakest of
   * these numbers: one study, an older population.
   */
  readonly activityShare: number;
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
  /**
   * Glycogen water the filter starts from, kg from usual carbohydrate to none (the prior of S). An adult holds about
   * 400–500 g of glycogen, each gram stored with about 3 g of water: a store of roughly 2 kg on the scale. No ordinary
   * diet empties it completely, so about three quarters of it, 1.5 kg. Gut content, which also falls when less is
   * eaten, is folded in rather than modelled apart: one person's data cannot tell the two apart.
   */
  readonly waterKg: number;
  /** Spread of that prior, kg: half of it, so 0 to 3 kg is the plausible range (stores and diets differ by about that much). */
  readonly waterSdKg: number;
  /**
   * Time constant of the water, days: each day the signal moves this share's inverse of the way toward that day's
   * carbohydrate against the usual. Liver glycogen goes within about a day of little carbohydrate, muscle glycogen in
   * a sedentary person over a few days, and refilling takes one to three: three days.
   */
  readonly waterDays: number;
}

export const DEFAULT_CALIBRATION_SETTINGS: CalibrationSettings = {
  mealErrorShare: 0.4,
  wordsErrorShare: 0.3,
  weighedErrorShare: 0.1,
  packagedErrorShare: 0.05,
  restingShare: 0.09,
  activityShare: 0.13,
  photoBiasShare: (0.081 + 0.067) / (2 * 1.645),
  kcalPerKg: KCAL_PER_KG,
  driftKcalPerDay: 15,
  waterKg: 1.5,
  waterSdKg: 0.75,
  waterDays: 3,
};

/**
 * Spread of the formula's maintenance as a share of it: the resting rate's error, the activity factor's and the photo
 * bias. They multiply and are independent, so for errors this size they add as variances. About 16%.
 */
export const priorShare = (s: CalibrationSettings): number => Math.hypot(s.restingShare, s.activityShare, s.photoBiasShare);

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

/** Where the search for the lingering deviation's persistence stays: from none to nearly permanent, which the drift in maintenance would otherwise have to explain. */
const PERSISTENCE_RANGE = [0, 0.95] as const;
/** At most this many rounds of the search over the noise levels; on simulated people it settles in three to six. */
const MAX_ROUNDS = 12;

// A is tissue weight as it was on `changeSince`: a copy that stays put, which later weigh-ins still inform.
const DIM = 6;
const [WI, MI, BI, SI, EI, AI] = [0, 1, 2, 3, 4, 5];

interface Noise {
  readonly morningKg: number;
  readonly otherKg: number;
  readonly lingerKg: number;
  readonly persistence: number;
}

/** Everything a run of the filter needs that does not depend on the noise levels, worked out once per calibration. */
interface Prepared {
  readonly days: readonly LocalDay[];
  readonly weighIns: readonly (readonly WeighIn[])[];
  readonly g: readonly number[];
  readonly eaten: readonly number[];
  readonly intakeVariance: readonly number[];
  readonly known: readonly boolean[];
  readonly waterKnown: boolean;
  readonly completeDays: number;
  readonly spread: number;
}

interface Run {
  readonly maintenance: number;
  readonly sd: number;
  readonly dataShare: number;
  readonly trend: { day: LocalDay; kg: number }[];
  readonly completeDays: number;
  readonly logLikelihood: number;
  readonly innovations: number[];
  /**
   * What a weigh-in today should show, before its own scatter, and the variance of that, as predicted from the days
   * before: today's own weigh-ins are left out, since a second one shares their lingering deviation and would be judged
   * only by the scatter, which one weigh-in a day cannot tell apart from that deviation. Undefined when the first
   * weigh-in is today.
   */
  readonly expected?: { readonly kg: number; readonly variance: number };
  readonly water?: { readonly kg: number; readonly sd: number };
  readonly change?: { readonly kg: number; readonly sd: number };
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

/**
 * The water signal g for each day: how far recent carbohydrate is from the person's usual (the average of complete
 * days that carry it), as a share. After each day it moves 1/waterDays of the way toward that day's carbohydrate over
 * the usual, less one; a day that is not complete, or carries no carbohydrate, counts as usual, so the signal decays.
 * All zero when no complete day carries carbohydrate, which turns the water term off.
 */
function waterSignal(input: CalibrationInput, days: readonly LocalDay[], s: CalibrationSettings): { g: number[]; known: boolean } {
  const carbs = (d: LocalDay) => {
    const i = input.intake.get(d);
    return i?.complete && i.carbsG !== undefined && d < input.today ? i.carbsG : undefined;
  };
  const known = days.map(carbs).filter((c): c is number => c !== undefined);
  const usual = known.length ? known.reduce((a, c) => a + c, 0) / known.length : 0;
  const g: number[] = [];
  let level = 0;
  for (const d of days) {
    g.push(level);
    const c = carbs(d);
    const target = c !== undefined && usual > 0 ? c / usual - 1 : 0;
    level += (target - level) / s.waterDays;
  }
  return { g, known: usual > 0 };
}

function prepare(input: CalibrationInput, s: CalibrationSettings): Prepared {
  const days: LocalDay[] = [];
  for (let d = input.from; d <= input.today; d = addDays(d, 1)) days.push(d);
  const byDay = new Map<LocalDay, WeighIn[]>();
  for (const w of input.weighIns) byDay.set(w.day, [...(byDay.get(w.day) ?? []), w]);
  const { complete, typical, spread } = completeDays(input);
  const signal = waterSignal(input, days, s);
  const eaten: number[] = [];
  const intakeVariance: number[] = [];
  const known: boolean[] = [];
  for (const day of days) {
    const logged = input.intake.get(day);
    const k = logged?.complete === true;
    known.push(k);
    eaten.push(k ? logged.kcal : Math.max(typical, logged?.kcal ?? 0));
    // The logged meals' own error, on any day; a day that is not complete adds the unknown rest.
    const sq = logged?.squares ?? { photo: (logged?.kcal ?? 0) ** 2 };
    const mealVariance =
      s.mealErrorShare ** 2 * (sq.photo ?? 0) +
      s.wordsErrorShare ** 2 * (sq.words ?? 0) +
      s.weighedErrorShare ** 2 * (sq.weighed ?? 0) +
      s.packagedErrorShare ** 2 * (sq.packaged ?? 0);
    intakeVariance.push(mealVariance + (k ? 0 : spread ** 2));
  }
  return { days, weighIns: days.map((d) => byDay.get(d) ?? []), g: signal.g, eaten, intakeVariance, known, waterKnown: signal.known, completeDays: complete.length, spread };
}

function runFilter(input: CalibrationInput, s: CalibrationSettings, prep: Prepared, noise: Noise): Run {
  const { priorMaintenance } = input;
  const rho = s.kcalPerKg;
  const k = input.maintenancePerKg ?? 0;
  const priorSd = priorMaintenance * priorShare(s);
  const linger = noise.lingerKg ** 2;
  const phi = noise.persistence;

  const x = new Float64Array(DIM);
  const P = Array.from({ length: DIM }, () => new Float64Array(DIM));
  const Ph = new Float64Array(DIM);
  const h = new Float64Array(DIM);
  let started = false;
  let w0 = 0;
  const trend: { day: LocalDay; kg: number }[] = [];
  const innovations: number[] = [];
  let logLikelihood = 0;
  let expected: Run['expected'];
  let anchored = false;
  // Taken before that day's weigh-ins, or at the first weigh-in when the day is earlier than it.
  const anchor = () => {
    anchored = true;
    x[AI] = x[WI]!;
    for (let j = 0; j < DIM; j++) if (j !== AI) P[AI]![j] = P[j]![AI] = P[WI]![j]!;
    P[AI]![AI] = P[WI]![WI]!;
  };
  // The scale shows tissue, plus S times the signal, plus the lingering deviation.
  const observe = (g: number) => {
    h[WI] = 1;
    h[SI] = g;
    h[EI] = 1;
    let hx = 0;
    for (let i = 0; i < DIM; i++) {
      let sum = 0;
      for (let j = 0; j < DIM; j++) sum += P[i]![j]! * h[j]!;
      Ph[i] = sum;
      hx += h[i]! * x[i]!;
    }
    let hPh = 0;
    for (let i = 0; i < DIM; i++) hPh += h[i]! * Ph[i]!;
    return { hx, hPh };
  };

  for (let t = 0; t < prep.days.length; t++) {
    const day = prep.days[t]!;
    const g = prep.g[t]!;
    const due = input.changeSince !== undefined && !anchored && day >= input.changeSince;
    if (due && started) anchor();
    if (day === input.today && started) {
      const { hx, hPh } = observe(g);
      expected = { kg: hx, variance: hPh };
    }
    for (const w of prep.weighIns[t]!) {
      const r = (w.morning ? noise.morningKg : noise.otherKg) ** 2;
      if (!started) {
        // The first weigh-in fixes tissue weight given the priors of S and E: W = Y − S·g − E − ε.
        started = true;
        x[WI] = w.kg - s.waterKg * g;
        x[MI] = priorMaintenance;
        x[SI] = s.waterKg;
        w0 = x[WI]!;
        const sv = s.waterSdKg ** 2;
        P[WI]![WI] = r + g * g * sv + linger;
        P[MI]![MI] = priorSd ** 2;
        P[BI]![BI] = OFFSET_DIFFUSE_KCAL ** 2;
        P[SI]![SI] = sv;
        P[WI]![SI] = P[SI]![WI] = -g * sv;
        P[EI]![EI] = linger;
        P[WI]![EI] = P[EI]![WI] = -linger;
        continue;
      }
      const { hx, hPh } = observe(g);
      const innovation = w.kg - hx;
      const v = hPh + r;
      logLikelihood -= 0.5 * (Math.log(2 * Math.PI * v) + innovation ** 2 / v);
      innovations.push(innovation / Math.sqrt(v));
      for (let i = 0; i < DIM; i++) x[i] = x[i]! + (Ph[i]! / v) * innovation;
      for (let i = 0; i < DIM; i++) for (let j = 0; j < DIM; j++) P[i]![j] = P[i]![j]! - (Ph[i]! * Ph[j]!) / v;
    }
    if (!started) continue;
    if (due && !anchored) anchor();
    trend.push({ day, kg: x[WI]! + x[SI]! * g });
    if (day === input.today) break;

    // W' = W − (M + k·(W − W₀))/ρ + (eaten [+ B])/ρ; M, B and S carry over; E' = φ·E.
    const f0 = 1 - k / rho;
    const f1 = -1 / rho;
    const f2 = prep.known[t] ? 0 : 1 / rho;
    x[WI] = f0 * x[WI]! + f1 * x[MI]! + f2 * x[BI]! + (prep.eaten[t]! + k * w0) / rho;
    x[EI] = phi * x[EI]!;
    // P' = F·P·Fᵀ, where F differs from the identity only in the W row and the E diagonal.
    const fp = new Float64Array(DIM);
    for (let j = 0; j < DIM; j++) fp[j] = f0 * P[WI]![j]! + f1 * P[MI]![j]! + f2 * P[BI]![j]!;
    for (let j = 0; j < DIM; j++) P[WI]![j] = fp[j]!;
    // Then the W column of F·P times Fᵀ; row W is already F·P's, so its own entry comes out right too.
    for (let i = 0; i < DIM; i++) P[i]![WI] = f0 * P[i]![WI]! + f1 * P[i]![MI]! + f2 * P[i]![BI]!;
    for (let j = 0; j < DIM; j++) P[EI]![j] = phi * P[EI]![j]!;
    for (let i = 0; i < DIM; i++) P[i]![EI] = phi * P[i]![EI]!;
    P[WI]![WI] = P[WI]![WI]! + prep.intakeVariance[t]! / rho ** 2;
    P[MI]![MI] = P[MI]![MI]! + s.driftKcalPerDay ** 2;
    P[EI]![EI] = P[EI]![EI]! + linger * (1 - phi * phi);
  }

  if (!started) {
    return { maintenance: priorMaintenance, sd: priorSd, dataShare: 0, trend, completeDays: prep.completeDays, logLikelihood: 0, innovations };
  }
  // Maintenance today is M at today's tissue weight.
  const variance = P[MI]![MI]! + k * k * P[WI]![WI]! + 2 * k * P[WI]![MI]!;
  return {
    maintenance: x[MI]! + k * (x[WI]! - w0),
    sd: Math.sqrt(variance),
    dataShare: Math.max(0, 1 - P[MI]![MI]! / priorSd ** 2),
    trend,
    completeDays: prep.completeDays,
    logLikelihood,
    innovations,
    ...(expected ? { expected } : {}),
    ...(anchored ? { change: { kg: x[WI]! - x[AI]!, sd: Math.sqrt(Math.max(0, P[WI]![WI]! + P[AI]![AI]! - 2 * P[WI]![AI]!)) } } : {}),
    ...(prep.waterKnown ? { water: { kg: x[SI]!, sd: Math.sqrt(P[SI]![SI]!) } } : {}),
  };
}

/** The maximum of a function of one variable on [lo, hi], by golden section, on a log scale when `log` is set. */
function maximize(f: (v: number) => number, lo: number, hi: number, log: boolean, tolerance: number): number {
  const to = log ? Math.log : (v: number) => v;
  const from = log ? Math.exp : (v: number) => v;
  const g = (Math.sqrt(5) - 1) / 2;
  let a = to(lo);
  let b = to(hi);
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  let fc = f(from(c));
  let fd = f(from(d));
  while (b - a > tolerance) {
    if (fc >= fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - g * (b - a);
      fc = f(from(c));
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + g * (b - a);
      fd = f(from(d));
    }
  }
  return from((a + b) / 2);
}

/**
 * Finds the noise levels under which the person's weigh-ins are most probable: the morning scatter, the other scatter
 * (left out when there is no weigh-in at another time), the lingering deviation's spread and its persistence, each in
 * turn until none moves. The lingering deviation starts off (its spread at the bottom of the range), so it is only
 * taken up when the data asks for it.
 */
function fitNoise(input: CalibrationInput, s: CalibrationSettings, prep: Prepared): { noise: Noise; other: boolean } {
  const sorted = [...input.weighIns].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const other = sorted.slice(1).some((w) => !w.morning);
  const ll = (n: Noise) => runFilter(input, s, prep, n).logLikelihood;
  const [lo, hi] = SCATTER_RANGE_KG;
  const scatter = (f: (v: number) => number) => maximize(f, lo, hi, true, SEARCH_TOLERANCE);
  const share = (f: (v: number) => number) => maximize(f, PERSISTENCE_RANGE[0], PERSISTENCE_RANGE[1], false, SEARCH_TOLERANCE);
  const mid = Math.sqrt(lo * hi);
  let noise: Noise = { morningKg: mid, otherKg: mid, lingerKg: lo, persistence: (PERSISTENCE_RANGE[0] + PERSISTENCE_RANGE[1]) / 2 };
  const moved = (a: number, b: number) => Math.abs(Math.log(a / b)) > SEARCH_TOLERANCE;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const before = noise;
    const morningKg = scatter((v) => ll({ ...noise, morningKg: v, otherKg: other ? noise.otherKg : v }));
    noise = { ...noise, morningKg, otherKg: other ? noise.otherKg : morningKg };
    if (other) noise = { ...noise, otherKg: scatter((v) => ll({ ...noise, otherKg: v })) };
    noise = { ...noise, lingerKg: scatter((v) => ll({ ...noise, lingerKg: v })) };
    noise = { ...noise, persistence: share((v) => ll({ ...noise, persistence: v })) };
    const settled =
      !moved(noise.morningKg, before.morningKg) &&
      !moved(noise.otherKg, before.otherKg) &&
      !moved(noise.lingerKg, before.lingerKg) &&
      Math.abs(noise.persistence - before.persistence) <= SEARCH_TOLERANCE;
    if (settled) break;
  }
  return { noise, other };
}

export function calibrate(input: CalibrationInput, settings: CalibrationSettings = DEFAULT_CALIBRATION_SETTINGS): Calibration {
  const prep = prepare(input, settings);
  if (input.weighIns.length < 2) {
    // One weigh-in fixes the trend's start and says nothing about maintenance or the scatter.
    const lo = SCATTER_RANGE_KG[0];
    const r = runFilter(input, settings, prep, { morningKg: lo, otherKg: lo, lingerKg: lo, persistence: 0 });
    return { maintenance: r.maintenance, sd: r.sd, dataShare: r.dataShare, trend: r.trend, completeDays: r.completeDays };
  }
  const { noise, other } = fitNoise(input, settings, prep);
  const r = runFilter(input, settings, prep, noise);
  let incomplete = false;
  for (let d = r.trend[0]?.day ?? input.today; d < input.today; d = addDays(d, 1)) if (!input.intake.get(d)?.complete) incomplete = true;
  return {
    maintenance: r.maintenance,
    sd: r.sd,
    dataShare: r.dataShare,
    trend: r.trend,
    completeDays: r.completeDays,
    fit: {
      weighIns: r.innovations.length,
      morningSdKg: noise.morningKg,
      ...(other ? { otherSdKg: noise.otherKg } : {}),
      lingering: { sdKg: noise.lingerKg, persistence: noise.persistence },
      innovations: r.innovations,
      ...(incomplete ? { incompleteDaySdKcal: prep.spread } : {}),
      ...(r.water ? { water: { ...r.water, signal: new Map(prep.days.map((d, i) => [d, prep.g[i]!])) } } : {}),
      logLikelihood: r.logLikelihood,
    },
    ...(r.change ? { change: r.change } : {}),
    ...(r.expected ? { expected: { kg: r.expected.kg, sd: Math.sqrt(r.expected.variance + noise.morningKg ** 2) } } : {}),
  };
}

/**
 * Variance of the means of consecutive blocks of b values, times b. For independent values of spread 1 it stays near 1
 * whatever b is; values that linger make it grow with b toward 1 + 2·(the sum of their correlations). A check of the
 * model on its standardized innovations, read for its trend over b: with few blocks each figure is itself uncertain.
 */
export function blockVariance(values: readonly number[], b: number): number {
  const blocks = Math.floor(values.length / b);
  if (blocks < 2) return NaN;
  const means = Array.from({ length: blocks }, (_, i) => values.slice(i * b, (i + 1) * b).reduce((a, v) => a + v, 0) / b);
  const m = means.reduce((a, v) => a + v, 0) / blocks;
  return (b * means.reduce((a, v) => a + (v - m) ** 2, 0)) / (blocks - 1);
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
