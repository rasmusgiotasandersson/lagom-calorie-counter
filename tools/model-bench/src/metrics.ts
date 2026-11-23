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

/** Median of pred/truth: the constant factor the app's calibration would learn. */
export function medianRatio(pairs: readonly Pair[]): number {
  return median(pairs.filter((p) => p.truth > 0 && p.pred > 0).map((p) => p.pred / p.truth));
}

/** MAPE after dividing every prediction by the model's own median ratio. */
export function biasCorrectedMape(pairs: readonly Pair[]): number {
  const r = medianRatio(pairs);
  if (!(r > 0)) return NaN;
  return errorStats(pairs.map((p) => ({ pred: p.pred / r, truth: p.truth }))).mape;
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
