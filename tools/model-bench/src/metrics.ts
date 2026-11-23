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

export interface WeeklyError {
  /** Mean of |sum(pred / factor) / sum(truth) - 1| over the bootstrap weeks, as a fraction. */
  readonly mean: number;
  /** 90th percentile of the same. */
  readonly p90: number;
}

/**
 * Bootstrap of the error of a week's total intake: draw `mealsPerWeek` pairs with replacement and compare the
 * corrected predicted total with the true total. Deterministic for a given seed.
 */
export function weeklyError(pairs: readonly Pair[], factor: number, mealsPerWeek = 21, samples = 4000, seed = 1): WeeklyError {
  const ok = usable(pairs);
  if (ok.length === 0 || !(factor > 0)) return { mean: NaN, p90: NaN };
  const rand = mulberry32(seed);
  const errs: number[] = [];
  for (let s = 0; s < samples; s++) {
    let p = 0;
    let t = 0;
    for (let i = 0; i < mealsPerWeek; i++) {
      const d = ok[Math.floor(rand() * ok.length)]!;
      p += d.pred / factor;
      t += d.truth;
    }
    errs.push(Math.abs(p / t - 1));
  }
  return { mean: mean(errs), p90: quantile(errs, 0.9) };
}

export interface FactorRange {
  readonly lo: number;
  readonly hi: number;
}

/**
 * How precisely the dishes pin the correction factor 1 / sumRatio: the 5th-95th percentile over seeded random
 * half-samples (drawn without replacement). Half-samples are noisier than the full sample, so this is conservative.
 */
export function factorStability(pairs: readonly Pair[], samples = 2000, seed = 1): FactorRange {
  const ok = usable(pairs);
  if (ok.length < 2) return { lo: NaN, hi: NaN };
  const rand = mulberry32(seed);
  const half = Math.floor(ok.length / 2);
  const factors: number[] = [];
  for (let s = 0; s < samples; s++) {
    const pool = [...ok];
    for (let i = 0; i < half; i++) {
      const j = i + Math.floor(rand() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    factors.push(1 / sumRatio(pool.slice(0, half)));
  }
  return { lo: quantile(factors, 0.05), hi: quantile(factors, 0.95) };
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
