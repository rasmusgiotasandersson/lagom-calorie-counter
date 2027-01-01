import { describe, expect, it } from 'vitest';
import type { Food, Meal, Recipe } from '@scc/core';
import { SqlAppData } from '../../data/sqlite';
import { openNodeDb } from '../../data/testing/node-db';
import { prepareUserDb } from '../../data/user-db';
import { loadEntries } from '../library';
import { currentMeals, loadChanges } from '../replaced';
import { afterSaving, changedRecipes, chosenRecipe, type Choice } from '../variants';

const saved: Recipe = { id: 'r1', name: 'Soppa', ingredients: [{ foodId: 'lmv:1', grams: 100 }], createdAt: 1, updatedAt: 1 };
const changed: Recipe = { id: 'd', name: 'Soppa', basedOnRecipeId: 'r1', ingredients: [{ foodId: 'lmv:2', grams: 100 }], createdAt: 2, updatedAt: 2 };
const mealOf = (id: string, recipeId: string, label = 'Soppa'): Meal => ({ id, eatenAt: 2, day: '2026-12-30', createdAt: 2, updatedAt: 2, items: [{ id: 'i', label, grams: 300, via: 'live', loggedAt: 2, ref: { kind: 'recipe', recipeId } }] });

async function logged(choice: Choice) {
  const db = openNodeDb();
  await prepareUserDb(db);
  const data = new SqlAppData(db, { search: async () => [], get: async () => undefined, getMany: async () => new Map<string, Food>() }, () => 'x');
  await data.saveRecipes([saved]);
  const recipes = new Map([['d', changed]]);
  const [c] = await changedRecipes(data, mealOf('m', 'd').items, recipes, new Set(['d']));
  const recipe = chosenRecipe(c!, choice);
  const then = await afterSaving(data, c!, choice);
  const meal = mealOf('m', 'd', choice.kind === 'variant' ? choice.name : 'Soppa');
  await data.saveMeal(meal, [saved, recipe], []);
  await then();
  const rows = (await loadEntries(data)).flatMap((e) => (e.kind === 'recipe' ? [[e.name, e.recipe.ingredients[0]!.foodId]] : []));
  const again = currentMeals([meal], await loadChanges(data))[0]!.items[0]!.ref;
  return { data, rows, again };
}

describe('a saved recipe changed while logging', () => {
  it('for this time only: the saved one stays and is what is offered again', async () => {
    const { data, rows, again } = await logged({ kind: 'once' });
    expect(rows).toEqual([['Soppa', 'lmv:1']]);
    expect(again).toEqual({ kind: 'recipe', recipeId: 'r1' });
    expect((await data.getRecipes(['d'])).get('d')!.ingredients[0]!.foodId).toBe('lmv:2');
    expect(await data.ownRecipe('soppa')).toBeUndefined();
  });
  it('changes the saved one', async () => {
    const { data, rows } = await logged({ kind: 'change' });
    expect(rows).toEqual([['Soppa', 'lmv:2']]);
    expect((await data.ownRecipe('soppa'))?.id).toBe('d');
  });
  it('becomes a variant beside it', async () => {
    const { data, rows, again } = await logged({ kind: 'variant', name: 'Soppa med linser' });
    expect(rows).toEqual([['Soppa', 'lmv:1'], ['Soppa med linser', 'lmv:2']]);
    expect(again).toEqual({ kind: 'recipe', recipeId: 'd' });
    expect((await data.ownRecipe('soppa med linser'))?.id).toBe('d');
    expect(await data.ownRecipe('soppa')).toBeUndefined();
  });
  it('asks nothing when only the amount differs', async () => {
    const { data } = await logged({ kind: 'once' });
    const more = new Map([['e', { ...saved, id: 'e', ingredients: [{ foodId: 'lmv:1', grams: 250 }] }]]);
    expect(await changedRecipes(data, mealOf('n', 'e').items, more, new Set(['e']))).toEqual([]);
  });
});
