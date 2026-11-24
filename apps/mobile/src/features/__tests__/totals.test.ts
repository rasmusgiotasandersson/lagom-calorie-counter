import { describe, expect, it } from 'vitest';
import type { Food, ItemRef, Lookup, Meal, MealItem, Recipe } from '@scc/core';
import { dayTotals, foodIdsOf, mealTotals, recipeIdsOf } from '../totals';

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
const meal = (items: Meal['items']): Meal => ({ id: 'm', createdAt: 1, updatedAt: 1, eatenAt: 1, day: '2026-11-24', items });
/** A logged item; how and when are not what these tests are about. */
const it_ = (i: { id: string; label: string; grams: number; ref?: ItemRef }): MealItem => ({ ...i, via: 'photo', loggedAt: 1 });

describe('totals', () => {
  it('sums foods and recipes', () => {
    const m = meal([it_({ id: '1', label: 'a', grams: 200, ref: { kind: 'food', foodId: 'f1' } }), it_({ id: '2', label: 'd', grams: 100, ref: { kind: 'recipe', recipeId: 'r' } })]);
    const t = mealTotals(m, lookup);
    expect(t.kcal).toBeCloseTo(200 + 200);
    expect(t.protein).toBeCloseTo(20 + 5);
    expect(t.incomplete).toBe(true); 
  });
  it('flags unresolved items as incomplete', () => {
    const t = mealTotals(meal([it_({ id: '1', label: 'a', grams: 100 })]), lookup);
    expect(t.kcal).toBe(0);
    expect(t.incomplete).toBe(true);
  });
  it('is complete when everything resolves with kcal', () => {
    const t = dayTotals([meal([it_({ id: '1', label: 'a', grams: 100, ref: { kind: 'food', foodId: 'f2' } })])], lookup);
    expect(t).toMatchObject({ kcal: 300, incomplete: false });
  });
  it('collects ids to load', () => {
    const m = meal([it_({ id: '1', label: 'a', grams: 1, ref: { kind: 'food', foodId: 'f1' } }), it_({ id: '2', label: 'd', grams: 1, ref: { kind: 'recipe', recipeId: 'r' } })]);
    expect(recipeIdsOf([m])).toEqual(['r']);
    expect(foodIdsOf([m], lookup.recipes).sort()).toEqual(['f1', 'f2']);
  });
});
