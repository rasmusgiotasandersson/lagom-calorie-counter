import type { Meal, Product, ProductSource } from '@scc/core';
import { describe, expect, it } from 'vitest';
import { SqlAppData } from '../data/sqlite';
import { openNodeDb } from '../data/testing/node-db';
import { prepareUserDb } from '../data/user-db';
import { restoreMissingProducts } from './restore-products';

const id = 'product:7311800644145';
const bread: Product = { id: 'product:other', name: 'Polarbröd', barcode: '7311800644145', basis: 'g', per100g: { ENERC_KCAL: 295 }, source: 'off', aliases: [], createdAt: 1, updatedAt: 1 };
const meal: Meal = { id: 'm1', eatenAt: 1, day: '2026-12-01', createdAt: 1, updatedAt: 1, items: [{ id: 'i1', label: 'Polarbröd', grams: 31, via: 'live', loggedAt: 1, ref: { kind: 'food', foodId: id } }] };

describe('restoreMissingProducts', () => {
  it('fetches a product a meal points at and keeps it under that id, trying again when it cannot', async () => {
    const db = openNodeDb();
    await prepareUserDb(db);
    const foods = { search: async () => [], get: async () => undefined, getMany: async () => new Map() };
    const data = new SqlAppData(db, foods, () => 'g', () => 2);
    await data.saveMeal(meal, []);
    const source = (byBarcode: ProductSource['byBarcode']): ProductSource => ({ byBarcode, search: async () => [] });

    await restoreMissingProducts(data, source(async () => Promise.reject(new Error('offline'))), 'sv');
    expect(await data.missingProducts()).toEqual([id]);
    await restoreMissingProducts(data, source(async () => bread), 'sv');
    expect(await data.missingProducts()).toEqual([]);
    expect((await data.products()).map((p) => [p.id, p.per100g.ENERC_KCAL])).toEqual([[id, 295]]);
  });
});
