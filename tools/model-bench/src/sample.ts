/** Seeded, stratified selection of dishes. Pure and deterministic for a given input and seed. */

import type { TruthDish } from './csv';

/** mulberry32: a small seeded PRNG, enough for reproducible shuffles. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export const MIN_MASS_G = 30;

export const isSane = (d: TruthDish) => d.mass >= MIN_MASS_G && d.ingredients.length >= 1;

export const ingredientBucket = (n: number): 0 | 1 | 2 => (n <= 1 ? 0 : n <= 4 ? 1 : 2);

/**
 * All sane dishes in a seeded, stratum-balanced order: strata are kcal tercile x ingredient-count bucket (1, 2-4, 5+);
 * each stratum is shuffled, then strata are dealt round-robin. Taking the first N gives a balanced sample, and when a
 * dish later turns out to lack imagery the next one in order replaces it.
 */
export function stratifiedOrder(dishes: readonly TruthDish[], seed: number): TruthDish[] {
  const sane = dishes.filter(isSane).sort((a, b) => a.id.localeCompare(b.id));
  if (sane.length === 0) return [];
  const byKcal = [...sane].sort((a, b) => a.kcal - b.kcal || a.id.localeCompare(b.id));
  const tercile = new Map<string, number>();
  byKcal.forEach((d, i) => tercile.set(d.id, Math.min(2, Math.floor((i * 3) / byKcal.length))));
  const strata = new Map<string, TruthDish[]>();
  for (const d of sane) {
    const key = `${tercile.get(d.id)}-${ingredientBucket(d.ingredients.length)}`;
    (strata.get(key) ?? strata.set(key, []).get(key)!).push(d);
  }
  const rng = makeRng(seed);
  const queues = [...strata.keys()].sort().map((k) => shuffle(strata.get(k)!, rng));
  const order: TruthDish[] = [];
  for (let round = 0; order.length < sane.length; round++) {
    for (const q of queues) if (round < q.length) order.push(q[round]!);
  }
  return order;
}

/** A seeded subset of already-chosen ids (the multi-view consistency subset). */
export function pickSubset<T>(items: readonly T[], count: number, seed: number): T[] {
  return shuffle(items, makeRng(seed ^ 0x9e3779b9)).slice(0, count);
}
