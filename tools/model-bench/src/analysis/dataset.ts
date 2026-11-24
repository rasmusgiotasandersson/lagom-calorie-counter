/**
 * Data shaping for the full report: turns stored results plus the manifest into flat rows (one per call, one per
 * model x dish) and per-model collections. Pure; all I/O lives in report-cmd.ts.
 */

import type { IngredientInfo } from '../csv';
import { toCandidate, type Candidate } from '../match';
import { VIEW_NAMES, type Manifest, type ManifestDish, type ViewName } from '../manifest';
import { cv, estimateKcal, median, totalGrams, type KcalEstimate, type PredItem } from '../metrics';
import type { StoredResult } from '../runner';
import { rankScores, scoreModel, type ModelScore } from '../scoring';

export interface CallRow {
  readonly modelId: string;
  readonly dishId: string;
  readonly view: ViewName;
  readonly ok: boolean;
  /** ok with at least one item: the calls the accuracy figures use. */
  readonly usable: boolean;
  readonly error: string;
  readonly status: number | undefined;
  readonly attempts: number;
  readonly items: readonly PredItem[];
  readonly predGrams: number;
  readonly predKcal: number;
  readonly unmatchedGrams: number;
  readonly truthGrams: number;
  readonly truthKcal: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costUsd: number;
  readonly costEstimated: boolean;
  readonly latencyMs: number;
  /** The model id the provider reported (may differ from the requested one). */
  readonly responseModelId: string;
}

export interface DishRow {
  readonly modelId: string;
  readonly dishId: string;
  readonly usable: boolean;
  readonly truthGrams: number;
  readonly truthKcal: number;
  readonly predGrams: number;
  readonly predKcal: number;
  readonly massErrG: number;
  readonly massErrPct: number;
  readonly massRatio: number;
  readonly kcalErrKcal: number;
  readonly kcalErrPct: number;
  readonly kcalRatio: number;
  readonly nItems: number;
  readonly unmatchedGrams: number;
}

export interface ViewRow {
  readonly dishId: string;
  readonly truthGrams: number;
  readonly truthKcal: number;
  /** Predicted grams per view; undefined when that view had no usable answer. */
  readonly grams: Partial<Record<ViewName, number>>;
  readonly cvGrams: number;
}

export interface ModelData {
  readonly modelId: string;
  /** 1-based rank by raw per-dish kcal MAPE. */
  readonly rank: number;
  readonly score: ModelScore;
  readonly calls: readonly CallRow[];
  readonly dishes: readonly DishRow[];
  readonly views: readonly ViewRow[];
}

export interface Dataset {
  readonly manifest: Manifest;
  /** Best-first. */
  readonly models: readonly ModelData[];
  readonly kcalEstimator: KcalEstimator;
}

export type KcalEstimator = (items: readonly PredItem[]) => KcalEstimate;

export function makeKcalEstimator(ingredients: readonly IngredientInfo[]): KcalEstimator {
  const candidates: Candidate[] = ingredients.map((i) => toCandidate(i.name));
  const perGram = ingredients.map((i) => i.kcalPerGram);
  const fallback = median(perGram);
  return (items) => estimateKcal(items, candidates, perGram, fallback);
}

const NAN = Number.NaN;

export function callRows(
  modelId: string,
  results: readonly StoredResult[],
  manifest: Manifest,
  estimate: KcalEstimator,
): CallRow[] {
  const byKey = new Map(results.map((r) => [`${r.dishId}/${r.view}`, r]));
  const rows: CallRow[] = [];
  for (const d of manifest.dishes) {
    for (const view of VIEW_NAMES) {
      const r = byKey.get(`${d.id}/${view}`);
      if (!r) continue;
      const items = r.ok ? (r.items ?? []).map((i) => ({ name: i.name, grams: i.grams })) : [];
      const usable = r.ok && items.length > 0;
      const k = usable ? estimate(items) : undefined;
      rows.push({
        modelId,
        dishId: d.id,
        view,
        ok: r.ok,
        usable,
        error: r.error ?? '',
        status: r.status,
        attempts: r.attempts,
        items,
        predGrams: usable ? totalGrams(items) : NAN,
        predKcal: k ? k.kcal : NAN,
        unmatchedGrams: k ? k.unmatchedGrams : NAN,
        truthGrams: d.truth.mass,
        truthKcal: d.truth.kcal,
        inputTokens: r.usage?.inputTokens ?? NAN,
        outputTokens: r.usage?.outputTokens ?? NAN,
        costUsd: r.usage?.costUsd ?? NAN,
        costEstimated: r.costEstimated === true,
        latencyMs: r.latencyMs,
        responseModelId: r.responseModelId ?? '',
      });
    }
  }
  return rows;
}

/** One row per dish for the overhead photo; unusable calls give NaN predictions. */
export function dishRows(modelId: string, calls: readonly CallRow[], manifest: Manifest): DishRow[] {
  const over = new Map(calls.filter((c) => c.view === 'overhead').map((c) => [c.dishId, c]));
  return manifest.dishes.flatMap((d) => {
    const c = over.get(d.id);
    if (!c) return [];
    const tg = d.truth.mass;
    const tk = d.truth.kcal;
    return [
      {
        modelId,
        dishId: d.id,
        usable: c.usable,
        truthGrams: tg,
        truthKcal: tk,
        predGrams: c.predGrams,
        predKcal: c.predKcal,
        massErrG: c.predGrams - tg,
        massErrPct: ((c.predGrams - tg) / tg) * 100,
        massRatio: c.predGrams / tg,
        kcalErrKcal: c.predKcal - tk,
        kcalErrPct: ((c.predKcal - tk) / tk) * 100,
        kcalRatio: c.predKcal / tk,
        nItems: c.items.length,
        unmatchedGrams: c.unmatchedGrams,
      },
    ];
  });
}

/** Dishes of the consistency subset (all five images stored). */
export function viewRows(calls: readonly CallRow[], manifest: Manifest): ViewRow[] {
  const byKey = new Map(calls.map((c) => [`${c.dishId}/${c.view}`, c]));
  return manifest.dishes
    .filter((d: ManifestDish) => VIEW_NAMES.every((v) => d.images[v]))
    .map((d) => {
      const grams: Partial<Record<ViewName, number>> = {};
      for (const v of VIEW_NAMES) {
        const c = byKey.get(`${d.id}/${v}`);
        if (c?.usable) grams[v] = c.predGrams;
      }
      const all = VIEW_NAMES.map((v) => grams[v]);
      return {
        dishId: d.id,
        truthGrams: d.truth.mass,
        truthKcal: d.truth.kcal,
        grams,
        cvGrams: all.every((g) => g !== undefined) ? cv(all as number[]) : NAN,
      };
    });
}

export function buildDataset(
  manifest: Manifest,
  ingredients: readonly IngredientInfo[],
  resultsByModel: ReadonlyMap<string, readonly StoredResult[]>,
): Dataset {
  const estimate = makeKcalEstimator(ingredients);
  const scores = [...resultsByModel].map(([id, rs]) => scoreModel(id, rs, manifest, ingredients));
  const ranked = rankScores(scores);
  const models = ranked.map((score, i): ModelData => {
    const calls = callRows(score.modelId, resultsByModel.get(score.modelId)!, manifest, estimate);
    return { modelId: score.modelId, rank: i + 1, score, calls, dishes: dishRows(score.modelId, calls, manifest), views: viewRows(calls, manifest) };
  });
  return { manifest, models, kcalEstimator: estimate };
}

/** Pareto front for two minimised quantities: no other point is at least as good on both and better on one. Sorted by x. */
export function paretoFront<T extends { x: number; y: number }>(points: readonly T[]): T[] {
  return points
    .filter((p) => !points.some((q) => q !== p && q.x <= p.x && q.y <= p.y && (q.x < p.x || q.y < p.y)))
    .sort((a, b) => a.x - b.x || a.y - b.y);
}

export type GalleryKind = 'best' | 'median' | 'worst';

export interface GalleryPick {
  readonly kind: GalleryKind;
  readonly dishId: string;
}

/**
 * Six dishes spanning easy to hard by one model's absolute kcal % error: the two smallest, the two in the middle
 * and the two largest. Ties break by dish id, so the choice is deterministic.
 */
export function selectGallery(rows: readonly { dishId: string; kcalErrPct: number; usable: boolean }[]): GalleryPick[] {
  const sorted = rows
    .filter((r) => r.usable && Number.isFinite(r.kcalErrPct))
    .map((r) => ({ id: r.dishId, e: Math.abs(r.kcalErrPct) }))
    .sort((a, b) => a.e - b.e || a.id.localeCompare(b.id));
  const n = sorted.length;
  if (n < 6) return sorted.map((s, i) => ({ kind: i < n / 3 ? 'best' : i < (2 * n) / 3 ? 'median' : 'worst', dishId: s.id }));
  const mid = Math.floor(n / 2);
  const at = (i: number, kind: GalleryKind): GalleryPick => ({ kind, dishId: sorted[i]!.id });
  return [at(0, 'best'), at(1, 'best'), at(mid - 1, 'median'), at(mid, 'median'), at(n - 2, 'worst'), at(n - 1, 'worst')];
}
