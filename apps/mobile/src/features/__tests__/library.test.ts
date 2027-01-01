import { describe, expect, it } from 'vitest';
import { type Food, type Meal, type Product, type Recipe } from '@scc/core';
import { loadProducts } from '../../data/products';
import { SqlAppData } from '../../data/sqlite';
import { openNodeDb } from '../../data/testing/node-db';
import { prepareUserDb } from '../../data/user-db';
import { deleteEntry, loadEntries, saveProductEdit, saveRecipeEdit } from '../library';
import { currentMeals, isGone, loadChanges } from '../replaced';

const recipe = (id: string, grams: number): Recipe => ({ id, name: 'Soppa', ingredients: [{ foodId: 'lmv:1', grams }], createdAt: 1, updatedAt: 1 });
const product: Product = { id: 'product:a', name: 'Kex', basis: 'g', per100g: { ENERC_KCAL: 400 }, source: 'label', aliases: [], createdAt: 1, updatedAt: 1 };
const meal: Meal = {
  id: 'm',
  eatenAt: 1,
  day: '2026-12-30',
  createdAt: 1,
  updatedAt: 1,
  items: [
    { id: 'i', label: 'Soppa', grams: 300, via: 'live', loggedAt: 1, ref: { kind: 'recipe', recipeId: 'r1' } },
    { id: 'j', label: 'Kex', grams: 20, via: 'live', loggedAt: 1, ref: { kind: 'food', foodId: 'product:a' } },
  ],
};

async function fresh() {
  const db = openNodeDb();
  await prepareUserDb(db);
  const foods = { search: async () => [], get: async () => undefined, getMany: async () => new Map<string, Food>() };
  let n = 0;
  const data = new SqlAppData(db, foods, () => `x${n++}`);
  await data.saveMeal(meal, [recipe('r1', 100), recipe('r2', 200)], [product]);
  return { db, data, newId: () => `n${n++}` };
}

describe('the library of products and recipes', () => {
  it('has one row per product and recipe name', async () => {
    const { data } = await fresh();
    expect((await loadEntries(data)).map((e) => e.name)).toEqual(['Kex', 'Soppa']);
    expect(await data.mealsUsing(['r1'])).toBe(1);
  });

  it('keeps past meals and offers the new version in their place', async () => {
    const { data, newId } = await fresh();
    await saveProductEdit(data, product, { ...product, per100g: { ENERC_KCAL: 500 } }, newId, 'keep');
    const entries = await loadEntries(data);
    const kex = entries.find((e) => e.kind === 'product')!;
    expect(kex.id).not.toBe('product:a');
    const changes = await loadChanges(data);
    expect(currentMeals([meal], changes)[0]!.items[1]!.ref).toEqual({ kind: 'food', foodId: kex.id });
    expect((await data.getMeal('m'))!.items[1]!.ref).toEqual({ kind: 'food', foodId: 'product:a' });

    const soup = entries.find((e) => e.kind === 'recipe')!;
    if (soup.kind !== 'recipe') throw new Error();
    await saveRecipeEdit(data, soup.recipe, { ...soup.recipe, ingredients: [{ foodId: 'lmv:2', grams: 50 }] }, newId, 'keep');
    const now = currentMeals([meal], await loadChanges(data))[0]!.items[0]!.ref!;
    expect(now.kind === 'recipe' && (await data.getRecipes([now.recipeId])).get(now.recipeId)!.ingredients).toEqual([{ foodId: 'lmv:2', grams: 50 }]);
    expect((await data.getRecipes(['r1'])).get('r1')!.ingredients).toEqual([{ foodId: 'lmv:1', grams: 100 }]);
  });

  it('counts past meals anew, earlier versions too', async () => {
    const { db, data, newId } = await fresh();
    await saveProductEdit(data, product, { ...product, per100g: { ENERC_KCAL: 500 } }, newId, 'keep');
    const [kex] = await loadEntries(data);
    if (kex!.kind !== 'product') throw new Error();
    await saveProductEdit(data, kex!.product, { ...kex!.product, per100g: { ENERC_KCAL: 600 } }, newId, 'recount');
    // The version the logged meal holds follows, and stays out of the lists.
    expect((await loadProducts(db, true)).map((p) => p.per100g.ENERC_KCAL)).toEqual([600, 600]);
    expect((await data.products()).map((p) => p.per100g.ENERC_KCAL)).toEqual([600]);
    expect((await data.removed()).has('product:a')).toBe(true);
  });

  it('stops offering what is deleted and leaves the meal', async () => {
    const { data } = await fresh();
    const soup = (await loadEntries(data)).find((e) => e.kind === 'recipe')!;
    await deleteEntry(data, soup);
    expect((await loadEntries(data)).map((e) => e.name)).toEqual(['Kex']);
    expect(isGone(meal.items[0]!, await loadChanges(data))).toBe(true);
    expect((await data.getRecipes(['r1'])).get('r1')!.ingredients).toHaveLength(1);
  });
});
