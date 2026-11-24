/** Metric primitives. Pure. */

import { bestMatch, assignOneToOne, type Candidate } from './match';
import type { TruthDish } from './csv';

export const mean = (xs: readonly number[]): number => (xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length);

export function median(xs: readonly number[]): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** Coefficient of variation (population standard deviation over mean). */
export function cv(xs: readonly number[]): number {
  const m = mean(xs);
  if (xs.length < 2 || !(m > 0)) return NaN;
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))) / m;
}

export interface Pair {
  readonly pred: number;
  readonly truth: number;
}

export interface ErrorStats {
  readonly n: number;
  /** Mean absolute error, in the unit of the quantity. */
  readonly mae: number;
  /** Mean absolute percentage error, percent. */
  readonly mape: number;
  /** Mean signed percentage error, percent; negative = under-estimates. */
  readonly bias: number;
}

export function errorStats(pairs: readonly Pair[]): ErrorStats {
  const ok = pairs.filter((p) => p.truth > 0 && Number.isFinite(p.pred));
  return {
    n: ok.length,
    mae: mean(ok.map((p) => Math.abs(p.pred - p.truth))),
    mape: mean(ok.map((p) => (Math.abs(p.pred - p.truth) / p.truth) * 100)),
    bias: mean(ok.map((p) => ((p.pred - p.truth) / p.truth) * 100)),
  };
}

/** Median of pred/truth per dish. Informational only: corrections use `sumRatio`. */
export function medianRatio(pairs: readonly Pair[]): number {
  return median(pairs.filter((p) => p.truth > 0 && p.pred > 0).map((p) => p.pred / p.truth));
}

const usable = (pairs: readonly Pair[]): Pair[] => pairs.filter((p) => p.truth > 0 && Number.isFinite(p.pred));

/**
 * Ratio of sums, sum(pred) / sum(truth), over pairs with truth > 0. The app's correction and calibration act on
 * totals over many meals, so this is the factor that matters: dividing predictions by it makes the totals agree.
 */
export function sumRatio(pairs: readonly Pair[]): number {
  const ok = usable(pairs);
  const t = ok.reduce((a, p) => a + p.truth, 0);
  return ok.length === 0 || !(t > 0) ? NaN : ok.reduce((a, p) => a + p.pred, 0) / t;
}

/** MAPE after dividing every prediction by the sum ratio. */
export function biasCorrectedMape(pairs: readonly Pair[]): number {
  const r = sumRatio(pairs);
  if (!(r > 0)) return NaN;
  return errorStats(pairs.map((p) => ({ pred: p.pred / r, truth: p.truth }))).mape;
}

/**
 * Least-squares slope b of log(pred) on log(truth), over pairs with both positive. b = 1: the bias is the same at
 * every portion size, so one factor suffices. b < 1: small portions are over-estimated relative to large ones.
 */
export function sizeSlope(pairs: readonly Pair[]): number {
  const ok = pairs.filter((p) => p.truth > 0 && p.pred > 0);
  if (ok.length < 2) return NaN;
  const xs = ok.map((p) => Math.log(p.truth));
  const ys = ok.map((p) => Math.log(p.pred));
  const mx = mean(xs);
  const my = mean(ys);
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  if (!(sxx > 0)) return NaN;
  return xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0) / sxx;
}

/** Small seeded PRNG (mulberry32): uniform in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Linear-interpolated quantile, q in [0, 1]. */
export function quantile(xs: readonly number[], q: number): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const pos = q * (s.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}

export interface PeriodError {
  /** Mean of |sum(pred / ratio) / sum(truth) - 1| over the draws, as a fraction. */
  readonly mean: number;
  /** 90th percentile of the same. */
  readonly p90: number;
}

/**
 * Error of the total over a period of `meals` meals, by nested bootstrap. Outer: resample the dishes, which stands in
 * for another sample of dishes and so carries the uncertainty of the correction, whose ratio was fitted on these
 * dishes and stays fixed. Inner: draw the meals from that resample. `ratio` is sum(pred) / sum(truth), or 1 for
 * uncorrected. Deterministic for a given seed.
 */
export function periodError(pairs: readonly Pair[], ratio: number, meals: number, samples = 4000, seed = 1): PeriodError {
  const ok = usable(pairs);
  if (ok.length === 0 || !(ratio > 0)) return { mean: NaN, p90: NaN };
  const rand = mulberry32(seed);
  const pick = (n: number) => Math.floor(rand() * n);
  const errs: number[] = [];
  for (let s = 0; s < samples; s++) {
    const population = ok.map(() => ok[pick(ok.length)]!);
    let p = 0;
    let t = 0;
    for (let i = 0; i < meals; i++) {
      const d = population[pick(population.length)]!;
      p += d.pred;
      t += d.truth;
    }
    errs.push(Math.abs(p / ratio / t - 1));
  }
  return { mean: mean(errs), p90: quantile(errs, 0.9) };
}

export const MEALS_PER_WEEK = 21;

/** Three meals a day. */
export const PERIODS = [
  { label: '1 meal', meals: 1 },
  { label: '1 day', meals: 3 },
  { label: '1 week', meals: MEALS_PER_WEEK },
  { label: '1 month', meals: 90 },
  { label: '3 months', meals: 270 },
  { label: '1 year', meals: 1095 },
] as const;

export interface Interval {
  readonly lo: number;
  readonly hi: number;
}

/** 5th-95th percentile over bootstrap resamples of the dishes of any statistic of them. */
export function bootstrapInterval(pairs: readonly Pair[], stat: (sample: readonly Pair[]) => number, samples = 4000, seed = 1): Interval {
  const ok = usable(pairs);
  if (ok.length < 2) return { lo: NaN, hi: NaN };
  const rand = mulberry32(seed);
  const xs: number[] = [];
  for (let s = 0; s < samples; s++) xs.push(stat(ok.map(() => ok[Math.floor(rand() * ok.length)]!)));
  return { lo: quantile(xs, 0.05), hi: quantile(xs, 0.95) };
}

/** How precisely the dishes pin the correction factor 1 / sumRatio. */
export const factorInterval = (pairs: readonly Pair[], samples = 4000, seed = 1): Interval =>
  bootstrapInterval(pairs, (x) => 1 / sumRatio(x), samples, seed);

/** The bias left in a very long total after dividing by `ratio`: the estimate and its interval, as fractions. */
export function longRunBias(pairs: readonly Pair[], ratio: number, samples = 4000, seed = 1): Interval & { readonly estimate: number } {
  const stat = (x: readonly Pair[]) => sumRatio(x) / ratio - 1;
  return { estimate: stat(pairs), ...bootstrapInterval(pairs, stat, samples, seed) };
}

export interface PredItem {
  readonly name: string;
  readonly grams: number;
}

export const totalGrams = (items: readonly PredItem[]): number => items.reduce((a, i) => a + i.grams, 0);

export interface KcalEstimate {
  readonly kcal: number;
  readonly grams: number;
  readonly unmatchedGrams: number;
}

/**
 * kcal = sum of grams x cal/g of the matched Nutrition5k ingredient; unmatched items use `fallbackKcalPerGram`
 * (the median cal/g over all ingredients).
 */
export function estimateKcal(
  items: readonly PredItem[],
  candidates: readonly Candidate[],
  kcalPerGram: readonly number[],
  fallbackKcalPerGram: number,
): KcalEstimate {
  let kcal = 0;
  let unmatchedGrams = 0;
  for (const it of items) {
    const m = bestMatch(it.name, candidates);
    if (m) kcal += it.grams * kcalPerGram[m.index]!;
    else {
      kcal += it.grams * fallbackKcalPerGram;
      unmatchedGrams += it.grams;
    }
  }
  return { kcal, grams: totalGrams(items), unmatchedGrams };
}

export const NEAR_INVISIBLE_G = 5;
export const NEAR_INVISIBLE_SHARE = 0.03;

export interface PrecisionRecall {
  /** NaN when there were no predicted items. */
  readonly precision: number;
  /** NaN when no truth ingredient is visible enough to count. */
  readonly recall: number;
}

/**
 * Items are matched one-to-one to truth ingredients (all of them). Precision = matched items / predicted items, so
 * naming a tiny but real ingredient is not a false positive. Recall counts only truth ingredients of at least 5 g
 * and 3% of the dish mass.
 */
export function precisionRecall(items: readonly PredItem[], truth: TruthDish): PrecisionRecall {
  const pairs = assignOneToOne(items.map((i) => i.name), truth.ingredients.map((i) => i.name));
  const visible = truth.ingredients.map((i) => i.grams >= NEAR_INVISIBLE_G && i.grams >= NEAR_INVISIBLE_SHARE * truth.mass);
  const nVisible = visible.filter(Boolean).length;
  const hitVisible = pairs.filter(([, t]) => visible[t]).length;
  return {
    precision: items.length === 0 ? NaN : pairs.length / items.length,
    recall: nVisible === 0 ? NaN : hitVisible / nVisible,
  };
}
