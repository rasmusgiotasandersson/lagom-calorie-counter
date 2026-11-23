/** Turns stored results plus ground truth into per-model scores. Pure. */

import type { IngredientInfo } from './csv';
import { toCandidate } from './match';
import type { Manifest, ManifestDish, ViewName } from './manifest';
import {
  biasCorrectedMape,
  cv,
  errorStats,
  estimateKcal,
  mean,
  median,
  factorStability,
  medianRatio,
  precisionRecall,
  sizeSlope,
  sumRatio,
  totalGrams,
  weeklyError,
  type ErrorStats,
  type FactorRange,
  type Pair,
  type WeeklyError,
} from './metrics';
import type { StoredResult } from './runner';

export interface QuantityScore extends ErrorStats {
  /** Median per-dish pred/truth. Informational; not used for correction. */
  readonly medianRatio: number;
  /** sum(pred) / sum(truth) over the overhead photos. */
  readonly sumRatio: number;
  /** 1 / sumRatio: the multiplier the app would apply to predictions. */
  readonly correctionFactor: number;
  /** 5th-95th percentile of the correction factor over half-samples. */
  readonly factorRange: FactorRange;
  /** MAPE after dividing predictions by sumRatio. */
  readonly biasCorrectedMape: number;
  /** Slope of log(pred) on log(truth); 1 means one factor fits every portion size. */
  readonly sizeSlope: number;
  /** Bootstrapped error of a 21-meal weekly total, raw and after dividing by sumRatio (fractions). */
  readonly weekly: { readonly raw: WeeklyError; readonly corrected: WeeklyError };
}

export interface ModelScore {
  readonly modelId: string;
  readonly reliability: {
    readonly calls: number;
    readonly failures: number;
    readonly failureRate: number;
    readonly emptyResults: number;
    readonly emptyRate: number;
    readonly meanLatencyMs: number;
    readonly totalCostUsd: number;
    readonly costPerImageUsd: number;
    readonly costPer1000Usd: number;
    /** Calls whose cost the provider did not report. */
    readonly callsWithoutCost: number;
  };
  /** Overhead images, total predicted grams against total_mass. */
  readonly mass: QuantityScore;
  /** Overhead images, kcal estimated through ingredient matching against total_calories. */
  readonly kcal: QuantityScore & { readonly unmatchedGramShare: number };
  /** Dishes of the consistency subset with all five images answered. */
  readonly consistency: { readonly dishes: number; readonly meanCvMass: number; readonly meanCvKcal: number };
  readonly ingredients: { readonly dishes: number; readonly precision: number; readonly recall: number };
}

const BOOTSTRAP_SEED = 1;

const quantity = (pairs: readonly Pair[]): QuantityScore => {
  const r = sumRatio(pairs);
  return {
    ...errorStats(pairs),
    medianRatio: medianRatio(pairs),
    sumRatio: r,
    correctionFactor: 1 / r,
    factorRange: factorStability(pairs, 2000, BOOTSTRAP_SEED),
    biasCorrectedMape: biasCorrectedMape(pairs),
    sizeSlope: sizeSlope(pairs),
    weekly: {
      raw: weeklyError(pairs, 1, 21, 4000, BOOTSTRAP_SEED),
      corrected: weeklyError(pairs, r, 21, 4000, BOOTSTRAP_SEED),
    },
  };
};

const finiteMean = (xs: readonly number[]) => mean(xs.filter(Number.isFinite));

export function scoreModel(
  modelId: string,
  results: readonly StoredResult[],
  manifest: Manifest,
  ingredients: readonly IngredientInfo[],
): ModelScore {
  const candidates = ingredients.map((i) => toCandidate(i.name));
  const kcalPerGram = ingredients.map((i) => i.kcalPerGram);
  const fallback = median(kcalPerGram);
  const dishById = new Map<string, ManifestDish>(manifest.dishes.map((d) => [d.id, d]));
  const truthOf = (d: ManifestDish) => ({
    ...d.truth,
    id: d.id,
    ingredients: d.truth.ingredients.map((i, k) => ({ id: String(k), name: i.name, grams: i.grams, kcal: i.kcal, fat: 0, carb: 0, protein: 0 })),
  });

  const ok = results.filter((r) => r.ok);
  const usable = ok.filter((r) => (r.items?.length ?? 0) > 0);
  const byKey = new Map<string, StoredResult>(usable.map((r) => [`${r.dishId}/${r.view}`, r]));

  const kcalOf = (r: StoredResult) => estimateKcal(r.items!, candidates, kcalPerGram, fallback);

  const massPairs: Pair[] = [];
  const kcalPairs: Pair[] = [];
  let unmatched = 0;
  let gramsAll = 0;
  const precisions: number[] = [];
  const recalls: number[] = [];
  for (const d of manifest.dishes) {
    const r = byKey.get(`${d.id}/overhead`);
    if (!r) continue;
    massPairs.push({ pred: totalGrams(r.items!), truth: d.truth.mass });
    const k = kcalOf(r);
    kcalPairs.push({ pred: k.kcal, truth: d.truth.kcal });
    unmatched += k.unmatchedGrams;
    gramsAll += k.grams;
    const pr = precisionRecall(r.items!, truthOf(d));
    precisions.push(pr.precision);
    recalls.push(pr.recall);
  }

  const cvMass: number[] = [];
  const cvKcal: number[] = [];
  for (const d of manifest.dishes) {
    const views: ViewName[] = ['overhead', 'A', 'B', 'C', 'D'];
    if (!views.every((v) => d.images[v])) continue;
    const rs = views.map((v) => byKey.get(`${d.id}/${v}`));
    if (rs.some((r) => !r)) continue;
    cvMass.push(cv(rs.map((r) => totalGrams(r!.items!))));
    cvKcal.push(cv(rs.map((r) => kcalOf(r!).kcal)));
  }

  const known = ok.filter((r) => r.usage?.costUsd !== undefined);
  const totalCost = known.reduce((a, r) => a + r.usage!.costUsd!, 0);
  const perImage = known.length ? totalCost / known.length : NaN;
  const calls = results.filter((r) => dishById.has(r.dishId)).length;

  return {
    modelId,
    reliability: {
      calls,
      failures: results.length - ok.length,
      failureRate: results.length ? (results.length - ok.length) / results.length : NaN,
      emptyResults: ok.length - usable.length,
      emptyRate: ok.length ? (ok.length - usable.length) / ok.length : NaN,
      meanLatencyMs: mean(ok.map((r) => r.latencyMs)),
      totalCostUsd: totalCost,
      costPerImageUsd: perImage,
      costPer1000Usd: perImage * 1000,
      callsWithoutCost: ok.length - known.length,
    },
    mass: quantity(massPairs),
    kcal: { ...quantity(kcalPairs), unmatchedGramShare: gramsAll > 0 ? unmatched / gramsAll : NaN },
    consistency: { dishes: cvMass.length, meanCvMass: finiteMean(cvMass), meanCvKcal: finiteMean(cvKcal) },
    ingredients: { dishes: precisions.length, precision: finiteMean(precisions), recall: finiteMean(recalls) },
  };
}

/** Rank by raw per-dish kcal MAPE, lowest first; models with no score go last. */
export function rankScores(scores: readonly ModelScore[]): ModelScore[] {
  const key = (s: ModelScore) => (Number.isFinite(s.kcal.mape) ? s.kcal.mape : Infinity);
  return [...scores].sort((a, b) => key(a) - key(b) || a.modelId.localeCompare(b.modelId));
}
