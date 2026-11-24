/** Derived tables for the report: error summaries, vocabulary issues and the example gallery. Pure. */

import type { IngredientInfo } from '../csv';
import { assignOneToOne, bestMatch, toCandidate } from '../match';
import { mean, NEAR_INVISIBLE_G, NEAR_INVISIBLE_SHARE, quantile, type PredItem } from '../metrics';
import type { Manifest } from '../manifest';
import type { CallRow, Dataset, GalleryPick, ModelData } from './dataset';
import { bootstrapMeanCI } from './stats';

export interface ErrorSummary {
  readonly n: number;
  readonly mape: number;
  readonly mapeLo: number;
  readonly mapeHi: number;
  readonly medianAbs: number;
  readonly p90Abs: number;
  /** Share of dishes whose absolute error is at most 25%. */
  readonly within25: number;
  /** Share of dishes over-estimated by more than 100%. */
  readonly over100: number;
  readonly meanSigned: number;
  readonly medianSigned: number;
}

export function errorSummary(errPct: readonly number[]): ErrorSummary {
  const e = errPct.filter(Number.isFinite);
  const abs = e.map(Math.abs);
  const ci = bootstrapMeanCI(abs);
  return {
    n: e.length,
    mape: mean(abs),
    mapeLo: ci.lo,
    mapeHi: ci.hi,
    medianAbs: quantile(abs, 0.5),
    p90Abs: quantile(abs, 0.9),
    within25: e.length ? abs.filter((a) => a <= 25).length / e.length : NaN,
    over100: e.length ? e.filter((x) => x > 100).length / e.length : NaN,
    meanSigned: mean(e),
    medianSigned: quantile(e, 0.5),
  };
}

export const kcalSummary = (m: ModelData): ErrorSummary => errorSummary(m.dishes.filter((d) => d.usable).map((d) => d.kcalErrPct));
export const massSummary = (m: ModelData): ErrorSummary => errorSummary(m.dishes.filter((d) => d.usable).map((d) => d.massErrPct));

// ---- vocabulary -------------------------------------------------------------------------------------------------

export interface MissedIngredient {
  readonly name: string;
  readonly misses: number;
  readonly opportunities: number;
  readonly models: number;
}

export interface NameCount {
  readonly name: string;
  readonly count: number;
  readonly grams: number;
  readonly models: number;
}

export interface Vocabulary {
  readonly missed: readonly MissedIngredient[];
  /** Predicted names that matched no truth ingredient of their dish (precision misses). */
  readonly extra: readonly NameCount[];
  /** Predicted names with no Nutrition5k ingredient match at all (priced with the fallback kcal/g). */
  readonly noDbMatch: readonly NameCount[];
  readonly totalPredictedItems: number;
  readonly itemsWithoutDbMatch: number;
}

const norm = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();

export function vocabulary(ds: Dataset, ingredients: readonly IngredientInfo[], top = 12): Vocabulary {
  const candidates = ingredients.map((i) => toCandidate(i.name));
  const dishById = new Map(ds.manifest.dishes.map((d) => [d.id, d]));
  const missed = new Map<string, { misses: number; opp: number; models: Set<string> }>();
  const extra = new Map<string, { count: number; grams: number; models: Set<string> }>();
  const noDb = new Map<string, { count: number; grams: number; models: Set<string> }>();
  let totalItems = 0;
  let noDbItems = 0;
  const bump = (m: Map<string, { count: number; grams: number; models: Set<string> }>, name: string, grams: number, model: string) => {
    const e = m.get(name) ?? { count: 0, grams: 0, models: new Set<string>() };
    e.count++;
    e.grams += grams;
    e.models.add(model);
    m.set(name, e);
  };
  for (const model of ds.models) {
    for (const c of model.calls) {
      if (c.view !== 'overhead' || !c.usable) continue;
      const d = dishById.get(c.dishId)!;
      const truth = d.truth.ingredients;
      const pairs = assignOneToOne(c.items.map((i: PredItem) => i.name), truth.map((i) => i.name));
      const matchedP = new Set(pairs.map(([p]) => p));
      const matchedT = new Set(pairs.map(([, t]) => t));
      truth.forEach((t, ti) => {
        if (!(t.grams >= NEAR_INVISIBLE_G && t.grams >= NEAR_INVISIBLE_SHARE * d.truth.mass)) return;
        const k = norm(t.name);
        const e = missed.get(k) ?? { misses: 0, opp: 0, models: new Set<string>() };
        e.opp++;
        if (!matchedT.has(ti)) {
          e.misses++;
          e.models.add(model.modelId);
        }
        missed.set(k, e);
      });
      c.items.forEach((it, pi) => {
        totalItems++;
        if (!matchedP.has(pi)) bump(extra, norm(it.name), it.grams, model.modelId);
        if (!bestMatch(it.name, candidates)) {
          noDbItems++;
          bump(noDb, norm(it.name), it.grams, model.modelId);
        }
      });
    }
  }
  const counts = (m: Map<string, { count: number; grams: number; models: Set<string> }>): NameCount[] =>
    [...m].map(([name, e]) => ({ name, count: e.count, grams: e.grams, models: e.models.size })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, top);
  return {
    missed: [...missed]
      .map(([name, e]) => ({ name, misses: e.misses, opportunities: e.opp, models: e.models.size }))
      .sort((a, b) => b.misses - a.misses || a.name.localeCompare(b.name))
      .slice(0, top),
    extra: counts(extra),
    noDbMatch: counts(noDb),
    totalPredictedItems: totalItems,
    itemsWithoutDbMatch: noDbItems,
  };
}

// ---- gallery ----------------------------------------------------------------------------------------------------

export interface GalleryModelRow {
  readonly modelId: string;
  readonly rank: number;
  readonly call: CallRow | undefined;
  readonly errPct: number;
}

export interface GalleryEntry {
  readonly pick: GalleryPick;
  readonly dishId: string;
  readonly truthMass: number;
  readonly truthKcal: number;
  readonly truthIngredients: readonly { readonly name: string; readonly grams: number; readonly kcal: number }[];
  readonly rows: readonly GalleryModelRow[];
}

/** Models shown per gallery dish: the top four by rank, the chosen model, and the cheapest model, without repeats. */
export function galleryModels(ds: Dataset, chosenId: string, topN = 4): ModelData[] {
  const cheapest = [...ds.models].sort((a, b) => a.score.reliability.costPer1000Usd - b.score.reliability.costPer1000Usd || a.rank - b.rank)[0];
  const set = new Map<string, ModelData>();
  for (const m of ds.models.slice(0, topN)) set.set(m.modelId, m);
  const chosen = ds.models.find((m) => m.modelId === chosenId);
  if (chosen) set.set(chosen.modelId, chosen);
  if (cheapest) set.set(cheapest.modelId, cheapest);
  return [...set.values()].sort((a, b) => a.rank - b.rank);
}

export function galleryEntries(ds: Dataset, picks: readonly GalleryPick[], models: readonly ModelData[], manifest: Manifest): GalleryEntry[] {
  const dishById = new Map(manifest.dishes.map((d) => [d.id, d]));
  return picks.map((pick) => {
    const d = dishById.get(pick.dishId)!;
    return {
      pick,
      dishId: d.id,
      truthMass: d.truth.mass,
      truthKcal: d.truth.kcal,
      truthIngredients: d.truth.ingredients,
      rows: models.map((m) => {
        const call = m.calls.find((c) => c.dishId === d.id && c.view === 'overhead');
        const row = m.dishes.find((x) => x.dishId === d.id);
        return { modelId: m.modelId, rank: m.rank, call, errPct: row?.usable ? row.kcalErrPct : NaN };
      }),
    };
  });
}
