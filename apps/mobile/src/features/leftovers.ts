/** Shaping the leftovers screen's state: eaten shares per item, from the model's "remaining" or typed by hand. Pure. */

import { eatenShare, withEatenShare, type MealItem } from '@scc/core';

/** The quick buttons, as eaten shares. */
export const QUICK_SHARES = [0, 0.25, 0.5, 0.75, 1] as const;

export const initialShares = (items: readonly MealItem[]): Record<string, number> => Object.fromEntries(items.map((i) => [i.id, eatenShare(i)]));

const clamp01 = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 1);

/** The model gives the share that remains; the user edits the share that was eaten. */
export function sharesFromRemaining(items: readonly MealItem[], remaining: readonly number[]): Record<string, number> {
  return Object.fromEntries(items.map((i, k) => [i.id, remaining[k] === undefined ? eatenShare(i) : 1 - clamp01(remaining[k]!)]));
}

/** A typed percentage (0..100) as a share, or undefined when it is not a number. */
export function shareFromPercent(percent: number): number | undefined {
  return Number.isFinite(percent) ? clamp01(percent / 100) : undefined;
}

export const percentOf = (share: number): number => Math.round(share * 100);

/** Apply the shares; items whose share did not change are left exactly as they were. */
export function applyShares(items: readonly MealItem[], shares: Readonly<Record<string, number>>): MealItem[] {
  return items.map((i) => {
    const s = shares[i.id];
    return s === undefined || Math.abs(s - eatenShare(i)) < 1e-9 ? i : withEatenShare(i, s);
  });
}
