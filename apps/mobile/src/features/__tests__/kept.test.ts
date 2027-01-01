import { describe, expect, it } from 'vitest';
import type { Meal, Recipe } from '@scc/core';
import type { AppData, Settings } from '../../data/contract';
import { forgetKept, keepMeal, loadKept } from '../kept';
import { matchingMeals } from '../past-meals';

const meal: Meal = { id: 'a', eatenAt: 1, day: '2026-12-30', createdAt: 1, updatedAt: 1, items: [{ id: 'i', label: 'Linssoppa', grams: 300, via: 'live', loggedAt: 1, ref: { kind: 'recipe', recipeId: 'r' } }] };
const recipe: Recipe = { id: 'r', name: 'Linssoppa', ingredients: [], createdAt: 1, updatedAt: 1 };

const fake = () => {
  const saved: string[] = [];
  let kept: Settings['kept'] | undefined;
  const data = {
    saveRecipes: async (rs: readonly Recipe[]) => void saved.push(...rs.map((r) => r.id)),
    saveProducts: async () => undefined,
    getSetting: async () => kept,
    setSetting: async (_: string, v: Settings['kept']) => void (kept = v),
  } as unknown as AppData;
  return { data, saved };
};

describe('saved without being logged', () => {
  it('stores the recipe and offers it by name, and takes the offer back', async () => {
    const { data, saved } = fake();
    await keepMeal(data, meal, [recipe], []);
    expect(saved).toEqual(['r']);
    expect(matchingMeals(await loadKept(data), 'linss', 100).map((m) => m.id)).toEqual(['a']);
    await forgetKept(data, 'a');
    expect(await loadKept(data)).toEqual([]);
  });
});
