import type { Food, Meal, Recipe, SaltDeps } from '@scc/core';
import { describe, expect, it } from 'vitest';
import { SqlAppData } from '../data/sqlite';
import { openNodeDb } from '../data/testing/node-db';
import { prepareUserDb } from '../data/user-db';
import { correctStoredSalt } from './correct-salt';

const food = (id: string, name: string, NACL: number): Food => ({ id, source: 'user', names: { sv: name }, per100g: { NACL, ENERC_KCAL: NACL > 50 ? 0 : 100 } });
const flour = food('f:flour', 'mjöl', 0);
const salt = food('f:salt', 'salt och kryddor', 98);
const all = new Map([flour, salt].map((f) => [f.id, f]));

const dish: Recipe = { id: 'r1', name: 'stuvning', ingredients: [{ foodId: flour.id, grams: 95 }, { foodId: salt.id, grams: 5 }], createdAt: 1_000_000, updatedAt: 1_000_000 };
const meal: Meal = { id: 'm1', eatenAt: 1, day: '2026-12-01', createdAt: 1, updatedAt: 1, items: [] };

async function setup() {
  const db = openNodeDb();
  await prepareUserDb(db);
  const foods = {
    search: async (q: string) => [...all.values()].filter((f) => f.names.sv === q).map((f) => ({ food: f, score: 1 })),
    get: async (id: string) => all.get(id),
    getMany: async (ids: readonly string[]) => new Map(ids.flatMap((id) => (all.has(id) ? [[id, all.get(id)!] as const] : []))),
  };
  let n = 0;
  const data = new SqlAppData(db, foods, () => `g${n++}`, () => 2_000_000);
  let asked = 0;
  const deps = (saltGrams: number): SaltDeps => ({
    decomposer: { decompose: async () => (asked++, { ingredients: [{ name: 'mjöl', grams: 100 - saltGrams }, { name: 'salt och kryddor', grams: saltGrams }], modelId: 'm', usage: { inputTokens: 1, outputTokens: 1 } }) },
    foods,
    profile: { modelId: 'm', gramsFactor: 1 },
    newId: () => `x${n++}`,
    now: () => 2_000_000,
  });
  const stored = async (id: string) => (await data.getRecipes([id])).get(id)!.ingredients;
  return { data, deps, stored, asked: () => asked };
}

describe('correctStoredSalt', () => {
  it('lowers the salt of a stored dish once, and leaves the rest as it was', async () => {
    const { data, deps, stored, asked } = await setup();
    await data.saveMeal(meal, [dish]);
    await correctStoredSalt(data, deps(1), 'sv');
    const [first, second] = await stored('r1');
    expect(first).toEqual({ foodId: flour.id, grams: 95 });
    expect(second!.grams).toBeCloseTo(0.96, 2); // 1 % of the dish
    await correctStoredSalt(data, deps(0), 'sv');
    expect(asked()).toBe(1);
  });

  it('never raises salt, and leaves an edited dish alone', async () => {
    const { data, deps, stored, asked } = await setup();
    await data.saveMeal(meal, [dish, { ...dish, id: 'r2', basedOnRecipeId: 'r1' }]);
    await correctStoredSalt(data, deps(10), 'sv');
    expect(await stored('r1')).toEqual(dish.ingredients);
    expect(await stored('r2')).toEqual(dish.ingredients);
    expect(asked()).toBe(1);
  });
});
