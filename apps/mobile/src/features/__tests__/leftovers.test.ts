import { describe, expect, it } from 'vitest';
import type { MealItem } from '@scc/core';
import { applyShares, initialShares, percentOf, shareFromPercent, sharesFromRemaining } from '../leftovers';

const item = (id: string, grams: number, servedGrams?: number): MealItem => ({ id, label: id, grams, via: 'photo', loggedAt: 1, ...(servedGrams === undefined ? {} : { servedGrams }) });

describe('leftover shares', () => {
  it('starts from the current eaten shares', () => {
    expect(initialShares([item('a', 100), item('b', 50, 200)])).toEqual({ a: 1, b: 0.25 });
  });
  it('turns the model\'s remaining shares into eaten shares, in order', () => {
    expect(sharesFromRemaining([item('a', 100), item('b', 50)], [0.25, 1.4])).toEqual({ a: 0.75, b: 0 });
  });
  it('keeps the current share when the model gave fewer values', () => {
    expect(sharesFromRemaining([item('a', 100)], [])).toEqual({ a: 1 });
  });
  it('parses percentages, clamped', () => {
    expect(shareFromPercent(75)).toBe(0.75);
    expect(shareFromPercent(250)).toBe(1);
    expect(shareFromPercent(-3)).toBe(0);
    expect(shareFromPercent(NaN)).toBeUndefined();
    expect(percentOf(0.666)).toBe(67);
  });
  it('applies shares, leaves unchanged items alone and All undoes', () => {
    const items = [item('a', 100), item('b', 60, 120)];
    const out = applyShares(items, { a: 0.5, b: 1 });
    expect(out[0]).toMatchObject({ grams: 50, servedGrams: 100 });
    expect(out[1]!.grams).toBe(120);
    expect(out[1]!.servedGrams).toBeUndefined();
    expect(applyShares(items, { a: 1, b: 0.5 })[1]).toBe(items[1]);
  });
});
