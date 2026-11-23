import { describe, expect, it } from 'vitest';
import type { Food, Lookup, Meal, Recipe } from '@scc/core';
import { dayRange, dayTotals, foodIdsOf, mealTotals, recipeIdsOf } from '../totals';

const food = (id: string, kcal: number, prot?: number): Food => ({
  id,
  source: 'lmv',
  names: { en: id },
  per100g: { ENERC_KCAL: kcal, ...(prot === undefined ? {} : { PROT: prot }) },
});
const recipe: Recipe = { id: 'r', name: 'Dish', ingredients: [{ foodId: 'f2', grams: 50 }, { foodId: 'f1', grams: 50 }], createdAt: 1, updatedAt: 1 };
const lookup: Lookup = {
  foods: new Map([['f1', food('f1', 100, 10)], ['f2', food('f2', 300)]]),
  recipes: new Map([['r', recipe]]),
};
const meal = (items: Meal['items']): Meal => ({ id: 'm', createdAt: 1, updatedAt: 1, eatenAt: 1, items });

describe('totals', () => {
  it('sums foods and recipes', () => {
    const m = meal([{ id: '1', label: 'a', grams: 200, ref: { kind: 'food', foodId: 'f1' } }, { id: '2', label: 'd', grams: 100, ref: { kind: 'recipe', recipeId: 'r' } }]);
    const t = mealTotals(m, lookup);
    expect(t.kcal).toBeCloseTo(200 + 200);
    expect(t.protein).toBeCloseTo(20 + 5);
    expect(t.incomplete).toBe(true); 
  });
  it('flags unresolved items as incomplete', () => {
    const t = mealTotals(meal([{ id: '1', label: 'a', grams: 100 }]), lookup);
    expect(t.kcal).toBe(0);
    expect(t.incomplete).toBe(true);
  });
  it('is complete when everything resolves with kcal', () => {
    const t = dayTotals([meal([{ id: '1', label: 'a', grams: 100, ref: { kind: 'food', foodId: 'f2' } }])], lookup);
    expect(t).toMatchObject({ kcal: 300, incomplete: false });
  });
  it('collects ids to load', () => {
    const m = meal([{ id: '1', label: 'a', grams: 1, ref: { kind: 'food', foodId: 'f1' } }, { id: '2', label: 'd', grams: 1, ref: { kind: 'recipe', recipeId: 'r' } }]);
    expect(recipeIdsOf([m])).toEqual(['r']);
    expect(foodIdsOf([m], lookup.recipes).sort()).toEqual(['f1', 'f2']);
  });
  it('day range spans one local day', () => {
    const { from, to } = dayRange(new Date(2026, 10, 24, 15, 30).getTime());
    expect(new Date(from).getHours()).toBe(0);
    expect(to - from).toBeGreaterThanOrEqual(23 * 3600_000);
    expect(to - from).toBeLessThanOrEqual(25 * 3600_000);
  });
});
