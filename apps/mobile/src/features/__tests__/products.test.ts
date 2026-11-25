import { describe, expect, it } from 'vitest';
import type { Food, MealItem, Product } from '@scc/core';
import { FoodsWithProducts } from '../../data/products';
import { SqlAppData } from '../../data/sqlite';
import { openNodeDb } from '../../data/testing/node-db';
import { prepareUserDb } from '../../data/user-db';
import { editorReducer, initialState, toEditItem } from '../editor';
import { productsToSave } from '../products';

const p: Product = { id: 'product:1', name: 'Körsbär', brand: 'Bärry', barcode: '1', basis: 'g', packageAmount: 250, per100g: { ENERC_KCAL: 90 }, source: 'off', aliases: [], createdAt: 1, updatedAt: 1 };
const item: MealItem = { id: 'a', label: 'Bärry Körsbär', grams: 250, via: 'photo', loggedAt: 1, ref: { kind: 'food', foodId: p.id } };

describe('products', () => {
  it('saves only the products the meal uses, remembering what the model called them once', () => {
    const state = initialState([toEditItem(item)]);
    const choices = new Map([['a', { reading: { brand: 'Barry', product: 'Korsbar' }, options: [p, { ...p, id: 'product:2' }] }]]);
    const [saved, ...rest] = productsToSave(state, choices, new Map(), 9);
    expect(rest).toEqual([]);
    expect(saved).toMatchObject({ id: 'product:1', aliases: ['Barry Korsbar'], updatedAt: 9 });
    expect(productsToSave(state, choices, new Map(), 9)[0]!.aliases).toHaveLength(1);
    expect(productsToSave(initialState([toEditItem({ ...item, ref: { kind: 'food', foodId: 'lmv:1' } })]), choices, new Map(), 9)).toEqual([]);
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
    expect((await data.foods.getMany(['product:1', 'lmv:9'])).get('product:1')?.per100g).toEqual({ ENERC_KCAL: 90 });
    expect((await data.foods.search('körsbär', 'sv', 5)).map((m) => m.food.id)).toEqual(['product:1']);
  });
});
