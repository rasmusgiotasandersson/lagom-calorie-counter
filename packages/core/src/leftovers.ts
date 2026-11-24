/** Applying leftovers to a meal's items (spec: Leftovers). Pure, and undoable: the served amount is kept. */

import type { MealItem } from './model';
import type { ModelProfile } from './suggest';

export const servedGrams = (item: MealItem): number => item.servedGrams ?? item.grams;

/** Share of each served item that is left, from the model's grams, with its gram correction: they come from a photo. */
export function remainingShares(items: readonly MealItem[], gramsLeft: readonly number[], profile: ModelProfile): number[] {
  return items.map((item, i) => {
    const served = servedGrams(item);
    return served > 0 ? Math.min(1, Math.max(0, ((gramsLeft[i] ?? 0) * profile.gramsFactor) / served)) : 0;
  });
}

/** Share of the served amount that was eaten, 0..1. */
export function eatenShare(item: MealItem): number {
  const served = servedGrams(item);
  return served > 0 ? Math.min(1, item.grams / served) : 1;
}

/** Set the eaten share; 1 means nothing was left and removes the leftovers record. */
export function withEatenShare(item: MealItem, share: number): MealItem {
  const served = servedGrams(item);
  const s = Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 1;
  const { servedGrams: _dropped, ...rest } = item;
  if (s === 1) return { ...rest, grams: served };
  return { ...rest, grams: Math.round(served * s * 10) / 10, servedGrams: served };
}
