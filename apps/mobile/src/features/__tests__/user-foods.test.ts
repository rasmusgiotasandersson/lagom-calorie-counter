import { describe, expect, it } from 'vitest';
import type { Food, MealItem } from '@scc/core';
import { FoodsWithProducts } from '../../data/products';
import { SqlAppData } from '../../data/sqlite';
import { openNodeDb } from '../../data/testing/node-db';
import { prepareUserDb } from '../../data/user-db';
import { editorReducer, initialState, linkChoicesOf, toEditItem } from '../editor';

const none = { search: async () => [], get: async () => undefined, getMany: async () => new Map<string, Food>() };

async function fresh() {
  const db = openNodeDb();
  await prepareUserDb(db);
  const clock = { t: 1 };
  return { data: new SqlAppData(db, new FoodsWithProducts(none, db), () => 'x', () => clock.t), clock };
}

const estimate: Food = { id: 'estimate:1', source: 'estimate', names: { sv: 'tamarindpasta' }, per100g: { ENERC_KCAL: 240, CHO: 57 } };

describe('estimated foods and remembered choices', () => {
  it('keeps an estimate as a food that is found by id and by name', async () => {
    const { data } = await fresh();
    await data.saveFoods([estimate]);
    expect((await data.foods.getMany(['estimate:1', 'lmv:1'])).get('estimate:1')).toEqual(estimate);
    expect((await data.foods.search('tamarindpasta', 'sv', 5)).map((m) => m.food.id)).toEqual(['estimate:1']);
  });

  it('remembers the latest food per name, whatever the word order', async () => {
    const { data, clock } = await fresh();
    await data.rememberChoices([{ label: 'vit toast', foodId: 'lmv:1' }], 'sv');
    clock.t = 2;
    await data.rememberChoices([{ label: 'Toast, vit', foodId: 'lmv:2' }, { label: ' ', foodId: 'lmv:3' }], 'sv');
    expect(await data.choices('sv')).toEqual([{ label: 'Toast, vit', foodId: 'lmv:2' }]);
    expect(await data.choices('en')).toEqual([]);
  });

  it('takes a choice only from foods the user picked, by the shown and the suggested name', () => {
    const item: MealItem = { id: 'a', label: 'rostat bröd', grams: 30, via: 'photo', loggedAt: 1, ref: { kind: 'food', foodId: 'lmv:9' }, suggested: { label: 'vit toast', grams: 30, confidence: 0.8 } };
    const untouched = initialState([toEditItem(item)]);
    expect(linkChoicesOf(untouched)).toEqual([]);
    const picked = editorReducer(untouched, { type: 'link', id: 'a', ref: { kind: 'food', foodId: 'lmv:7' } });
    expect(linkChoicesOf(picked)).toEqual([
      { label: 'rostat bröd', foodId: 'lmv:7' },
      { label: 'vit toast', foodId: 'lmv:7' },
    ]);
    const product = editorReducer(untouched, { type: 'link', id: 'a', ref: { kind: 'food', foodId: 'product:1' } });
    expect(linkChoicesOf(product)).toEqual([]);
  });
});
