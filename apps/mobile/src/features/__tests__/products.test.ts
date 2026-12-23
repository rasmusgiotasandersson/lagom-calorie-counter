import { describe, expect, it } from 'vitest';
import type { Food, MealItem, Product, Recipe } from '@scc/core';
import { FoodsWithProducts } from '../../data/products';
import { SqlAppData } from '../../data/sqlite';
import { openNodeDb } from '../../data/testing/node-db';
import { prepareUserDb } from '../../data/user-db';
import { referencedRecipes, editorReducer, initialState, toEditItem } from '../editor';
import { loadLookup } from '../lookup';
import { matchingProducts, productsToSave } from '../products';
import { resolveItem } from '@scc/core';

const p: Product = { id: 'product:1', name: 'Körsbär', brand: 'Bärry', barcode: '1', basis: 'g', packageAmount: 250, per100g: { ENERC_KCAL: 90 }, source: 'off', aliases: [], createdAt: 1, updatedAt: 1 };
const item: MealItem = { id: 'a', label: 'Bärry Körsbär', grams: 250, via: 'live', loggedAt: 1, ref: { kind: 'food', foodId: p.id } };

describe('products', () => {
  it('saves only the products the meal uses, remembering what the model called them once', () => {
    const state = initialState([toEditItem(item)]);
    const choices = new Map([['a', { reading: { brand: 'Barry', product: 'Korsbar' }, options: [p, { ...p, id: 'product:2' }] }]]);
    const [saved, ...rest] = productsToSave(state, choices, new Map(), 9, new Map());
    expect(rest).toEqual([]);
    expect(saved).toMatchObject({ id: 'product:1', aliases: ['Barry Korsbar'], updatedAt: 9 });
    expect(productsToSave(state, choices, new Map(), 9, new Map())[0]!.aliases).toHaveLength(1);
    expect(productsToSave(initialState([toEditItem({ ...item, ref: { kind: 'food', foodId: 'lmv:1' } })]), choices, new Map(), 9, new Map())).toEqual([]);
  });
  it('teaches the product the weight of one piece the user set', () => {
    const counted = { ...item, unit: { kind: 'piece' as const, grams: 5 } };
    let state = editorReducer(initialState([toEditItem(counted)]), { type: 'setPiece', id: 'a', grams: 4.5 });
    expect(productsToSave(state, new Map(), new Map([[p.id, p]]), 9, new Map())[0]).toMatchObject({ id: p.id, pieceGrams: 4.5 });
    state = initialState([toEditItem(item)]);
    expect(productsToSave(state, new Map(), new Map([[p.id, p]]), 9, new Map())[0]).not.toHaveProperty('pieceGrams');
  });
  it('setBase makes the package the amount the multipliers scale', () => {
    let s = editorReducer(initialState([toEditItem({ ...item, grams: 80 })]), { type: 'setBase', id: 'a', grams: 250 });
    s = editorReducer(s, { type: 'multiply', id: 'a', factor: 0.5 });
    expect(s.items[0]!.item.grams).toBe(125);
  });
  it('stores, updates and finds products among the foods', async () => {
    const db = openNodeDb();
    await prepareUserDb(db);
    const none = { search: async () => [], get: async () => undefined, getMany: async () => new Map<string, Food>() };
    const data = new SqlAppData(db, new FoodsWithProducts(none, db), () => 'x');
    const meal = { id: 'm', eatenAt: 1, day: '2026-11-25', createdAt: 1, updatedAt: 1, items: [item] };
    await data.saveMeal(meal, [], [p]);
    expect(await data.products()).toEqual([p]);
    await data.saveMeal(meal, [], [{ ...p, aliases: ['Z'], createdAt: 5, updatedAt: 5 }]);
    expect(await data.products()).toEqual([{ ...p, aliases: ['Z'], updatedAt: 5 }]);
    await data.saveMeal(meal, [], [{ ...p, pieceGrams: 4.5, updatedAt: 6 }]);
    expect((await data.products())[0]).toMatchObject({ pieceGrams: 4.5 });
    await data.saveMeal(meal, [], [{ ...p, aliases: ['Z'], updatedAt: 5 }]);
    expect((await data.foods.getMany(['product:1', 'lmv:9'])).get('product:1')?.per100g).toEqual({ ENERC_KCAL: 90 });
    expect((await data.foods.search('körsbär', 'sv', 5)).map((m) => m.food.id)).toEqual(['product:1']);
  });
});

describe('products in the food search', () => {
  const q: Product = { ...p, id: 'product:2', name: 'Polarkaka', brand: 'Polarbröd', aliases: ['Polar mjukkaka'] };
  it('finds own products by every word in name, brand or alias', () => {
    expect(matchingProducts([p, q], 'polar').map((x) => x.id)).toEqual(['product:2']);
    expect(matchingProducts([p, q], 'POLARBRÖD kaka').map((x) => x.id)).toEqual(['product:2']);
    expect(matchingProducts([p, q], 'mjukkaka').map((x) => x.id)).toEqual(['product:2']);
    expect(matchingProducts([p, q], 'polar ost')).toEqual([]);
    expect(matchingProducts([p, q], '  ')).toEqual([]);
  });
  it('saves a product an ingredient of the meal\'s dish points at, and only for dishes in use', () => {
    const recipe: Recipe = { id: 'r', name: 'Mackor', ingredients: [{ foodId: 'lmv:1', grams: 20 }, { foodId: q.id, grams: 60 }], createdAt: 1, updatedAt: 1 };
    const other: Recipe = { ...recipe, id: 'r2', ingredients: [{ foodId: p.id, grams: 5 }] };
    const state = initialState([toEditItem({ ...item, ref: { kind: 'recipe', recipeId: 'r' } })]);
    const saved = productsToSave(state, new Map(), new Map([[p.id, p], [q.id, q]]), 9, new Map([['r', recipe], ['r2', other]]));
    expect(saved.map((x) => x.id)).toEqual([q.id]);
    expect(productsToSave(state, new Map(), new Map(), 9, new Map([['r', recipe]]))).toEqual([]);
  });
  it('resolves a saved dish whose ingredient is a product after reloading', async () => {
    const db = openNodeDb();
    await prepareUserDb(db);
    const bundled = { search: async () => [], get: async () => undefined, getMany: async () => new Map<string, Food>([['lmv:1', { id: 'lmv:1', source: 'lmv', names: { sv: 'Smör' }, per100g: { ENERC_KCAL: 700 } }]]) };
    const data = new SqlAppData(db, new FoodsWithProducts(bundled, db), () => 'x');
    const recipe: Recipe = { id: 'r', name: 'Mackor', ingredients: [{ foodId: 'lmv:1', grams: 10 }, { foodId: p.id, grams: 100 }], createdAt: 1, updatedAt: 1 };
    const dish: MealItem = { ...item, grams: 110, ref: { kind: 'recipe', recipeId: 'r' } };
    const meal = { id: 'm', eatenAt: 1, day: '2026-11-25', createdAt: 1, updatedAt: 1, items: [dish] };
    const state = initialState([toEditItem(dish)]);
    await data.saveMeal(meal, [recipe], productsToSave(state, new Map(), new Map([[p.id, p]]), 9, new Map([['r', recipe]])));
    const lookup = await loadLookup(data, [meal]);
    expect(resolveItem(dish, lookup).nutrients.ENERC_KCAL).toBeCloseTo(160); // 10 g of butter (70) and 100 g of cherries (90)
  });
});

describe('own recipes', () => {
  it('are saved with the recipe they came from and found again by either title, latest first', async () => {
    const db = openNodeDb();
    await prepareUserDb(db);
    const none = { search: async () => [], get: async () => undefined, getMany: async () => new Map<string, Food>() };
    const data = new SqlAppData(db, none, () => 'x');
    const base: Recipe = { id: 'r', name: 'Ärtsoppa', ingredients: [{ foodId: 'a', grams: 1 }], createdAt: 1, updatedAt: 1 };
    const own: Recipe = { ...base, id: 'o', name: 'Min soppa', basedOnRecipeId: 'r', updatedAt: 2 };
    const newer: Recipe = { ...own, id: 'p', basedOnRecipeId: 'o', updatedAt: 3 };
    const ref = { kind: 'recipe' as const, recipeId: 'p' };
    const state = initialState([toEditItem({ ...item, ref })]);
    const save = referencedRecipes(state, new Map([['r', base], ['o', own], ['p', newer]]));
    expect(save.map((x) => x.id)).toEqual(['p', 'o', 'r']);
    await data.saveMeal({ id: 'm', eatenAt: 1, day: '2026-11-25', createdAt: 1, updatedAt: 1, items: [{ ...item, ref }] }, save);
    expect((await data.ownRecipe(' ÄRTSOPPA '))?.id).toBe('o');
    expect((await data.ownRecipe('min soppa'))?.id).toBe('p');
    expect(await data.ownRecipe('annat')).toBeUndefined();
  });
});
