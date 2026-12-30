import { fileURLToPath } from 'node:url';
import { dayOf, findFoods, USER_MIGRATIONS, type Food, type Meal, type Recipe, type WeightEntry } from '@scc/core';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from './db';
import { readDataVersion, shouldReplaceFoods } from './foods-version';
import { SqlFoodDatabase } from './foods';
import { KEPT_OUTPUTS, SqlAppData } from './sqlite';
import { openNodeDb } from './testing/node-db';
import { migrate } from './db';
import { prepareUserDb } from './user-db';
import BUNDLED_FOODS from '../../assets/data/foods-version.json';
import RETIRED from './retired-foods.json';

const FOODS_PATH = fileURLToPath(new URL('../../assets/data/foods.db', import.meta.url));

let n = 0;
const newId = () => `gen${n++}`;

async function fresh(): Promise<{ db: Db; data: SqlAppData; clock: { t: number } }> {
  const db = openNodeDb();
  await prepareUserDb(db);
  const clock = { t: 1000 };
  const foods = { search: async () => [], get: async () => undefined, getMany: async () => new Map<string, Food>() };
  return { db, data: new SqlAppData(db, foods, newId, () => clock.t), clock };
}

const recipe: Recipe = {
  id: 'r1',
  name: 'Köttbullar med sås',
  ingredients: [
    { foodId: 'lmv:10', grams: 80 },
    { foodId: 'lmv:11', grams: 20 },
  ],
  createdAt: 5,
  updatedAt: 6,
};

const meal = (over: Partial<Meal> = {}): Meal => ({
  id: 'm1',
  eatenAt: 10_000,
  day: '2026-11-20',
  createdAt: 10_000,
  updatedAt: 10_000,
  modelId: 'google/gemini',
  items: [
    {
      id: 'i1',
      label: 'Potatis',
      grams: 150,
      servedGrams: 200,
      via: 'live',
      loggedAt: 10_100,
      ref: { kind: 'food', foodId: 'lmv:5' },
      suggested: { label: 'Potatoes', grams: 180, confidence: 0.8, from: 'words' },
    },
    { id: 'i2', label: 'Köttbullar', grams: 100, unit: { kind: 'portion', grams: 100 }, via: 'recall', loggedAt: 10_200, ref: { kind: 'recipe', recipeId: 'r1' } },
    { id: 'i3', label: 'Okänt', grams: 30, unit: { kind: 'piece', grams: 7.5 }, via: 'manual', loggedAt: 10_300 },
  ],
  ...over,
});

describe('user.db', () => {
  it('migrates a fresh database and is idempotent', async () => {
    const { db } = await fresh();
    const v = await db.get<{ user_version: number }>('PRAGMA user_version');
    expect(v?.user_version).toBeGreaterThanOrEqual(1);
    await prepareUserDb(db); // second run applies nothing
    expect(await db.get('SELECT count(*) AS c FROM meals')).toEqual({ c: 0 });
    expect(await db.get('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
  });
});

describe('meals', () => {
  let ctx: Awaited<ReturnType<typeof fresh>>;
  beforeEach(async () => {
    ctx = await fresh();
  });

  it('round-trips a meal with food and recipe refs, suggestions and an unresolved item', async () => {
    await ctx.data.saveMeal(meal(), [recipe]);
    expect(await ctx.data.getMeal('m1')).toEqual(meal());
    expect(await ctx.data.getRecipes(['r1', 'nope'])).toEqual(new Map([['r1', recipe]]));
  });

  it('keeps the name and count of the whole meal', async () => {
    const named = meal({ title: 'Skinkmacka', portions: 1.5 });
    await ctx.data.saveMeal(named, [recipe]);
    expect(await ctx.data.getMeal('m1')).toEqual(named);
    await ctx.data.saveMeal(meal(), []);
    expect(await ctx.data.getMeal('m1')).toEqual(meal());
  });

  it('lists saved recipes newest first, without deleted ones, up to a limit, with their ingredients', async () => {
    const mk = (id: string, updatedAt: number, over: Partial<Recipe> = {}): Recipe => ({ ...recipe, id, updatedAt, ...over });
    await ctx.data.saveMeal(meal({ items: [] }), [mk('a', 10), mk('b', 30), mk('c', 20), mk('d', 40, { deletedAt: 50 }), mk('e', 30)]);
    expect((await ctx.data.recentRecipes(10)).map((r) => r.id)).toEqual(['b', 'e', 'c', 'a']);
    const two = await ctx.data.recentRecipes(2);
    expect(two.map((r) => r.id)).toEqual(['b', 'e']);
    expect(two[0]!.ingredients).toEqual(recipe.ingredients);
  });

  it('replaces the items when an existing meal is saved again, keeping createdAt', async () => {
    await ctx.data.saveMeal(meal(), [recipe]);
    const edited = meal({ updatedAt: 20_000, eatenAt: 11_000, day: '2026-11-21', items: [{ id: 'i9', label: 'Ris', grams: 150, via: 'manual', loggedAt: 20_000, ref: { kind: 'food', foodId: 'lmv:7' } }] });
    await ctx.data.saveMeal(edited, []);
    const got = await ctx.data.getMeal('m1');
    expect(got?.items).toEqual(edited.items);
    expect(got?.eatenAt).toBe(11_000);
    expect(got?.day).toBe('2026-11-21');
    expect(got?.createdAt).toBe(10_000);
    expect(await ctx.db.get('SELECT count(*) AS c FROM meal_items')).toEqual({ c: 1 });
  });

  it('rolls back everything when a save fails', async () => {
    const bad = meal({ items: [{ id: 'x', label: 'Ghost', grams: 1, via: 'live', loggedAt: 1, ref: { kind: 'recipe', recipeId: 'missing' } }] });
    await expect(ctx.data.saveMeal(bad, [recipe])).rejects.toThrow();
    expect(await ctx.data.getMeal('m1')).toBeUndefined();
    expect((await ctx.data.getRecipes(['r1'])).size).toBe(0);
  });

  it('accepts recipes that refer to each other in any order', async () => {
    const child: Recipe = { ...recipe, id: 'r2', basedOnRecipeId: 'r3' };
    const parent: Recipe = { ...recipe, id: 'r3' };
    await ctx.data.saveMeal(meal({ items: [] }), [child, parent]);
    expect((await ctx.data.getRecipes(['r2'])).get('r2')?.basedOnRecipeId).toBe('r3');
  });

  it('lists meals by day inclusive, newest first, and hides soft-deleted ones', async () => {
    const days = { a: '2026-11-19', b: '2026-11-20', c: '2026-11-21', d: '2026-11-22', e: '2026-11-23' } as const;
    for (const [id, t] of [['a', 100], ['b', 200], ['c', 300], ['d', 400], ['e', 500]] as const) {
      await ctx.data.saveMeal(meal({ id, eatenAt: t, day: days[id], items: [{ id: `${id}-i`, label: id, grams: 1, via: 'live', loggedAt: 1 }] }), []);
    }
    expect((await ctx.data.mealsInDays('2026-11-20', '2026-11-22')).map((m) => m.id)).toEqual(['d', 'c', 'b']);
    expect((await ctx.data.mealsInDays('2026-11-21', '2026-11-21')).map((m) => m.id)).toEqual(['c']);
    expect(await ctx.data.mealsInDays('2026-12-01', '2026-12-02')).toEqual([]);
    ctx.clock.t = 5000;
    await ctx.data.deleteMeal('c');
    expect((await ctx.data.mealsInDays('2026-11-01', '2026-11-30')).map((m) => m.id)).toEqual(['e', 'd', 'b', 'a']);
    expect(await ctx.data.getMeal('c')).toBeUndefined();
    expect(await ctx.db.get('SELECT deleted_at, updated_at FROM meals WHERE id = ?', ['c'])).toEqual({ deleted_at: 5000, updated_at: 5000 });
    expect((await ctx.data.mealsInDays('2026-11-20', '2026-11-20'))[0]?.items).toHaveLength(1);
  });

  it('orders meals of one day by eaten time, newest first', async () => {
    await ctx.data.saveMeal(meal({ id: 'early', eatenAt: 100, items: [] }), []);
    await ctx.data.saveMeal(meal({ id: 'late', eatenAt: 200, items: [] }), []);
    expect((await ctx.data.mealsInDays('2026-11-20', '2026-11-20')).map((m) => m.id)).toEqual(['late', 'early']);
  });

  it('finds the first day with a meal, ignoring weigh-ins and soft-deleted meals', async () => {
    expect(await ctx.data.firstDay()).toBeUndefined();
    await ctx.data.saveMeal(meal({ id: 'a', day: '2026-11-20', items: [] }), []);
    expect(await ctx.data.firstDay()).toBe('2026-11-20');
    await ctx.data.saveWeight(weight({ id: 'w', day: '2026-11-15' }));
    expect(await ctx.data.firstDay()).toBe('2026-11-20');
    await ctx.data.saveMeal(meal({ id: 'b', day: '2026-11-10', items: [] }), []);
    await ctx.data.deleteMeal('b');
    expect(await ctx.data.firstDay()).toBe('2026-11-20');
  });
});

const weight = (over: Partial<WeightEntry> = {}): WeightEntry => ({
  id: 'w1',
  measuredAt: 50_000,
  day: '2026-11-20',
  morning: true,
  kg: 81.4,
  createdAt: 50_000,
  updatedAt: 50_000,
  ...over,
});

describe('weights', () => {
  it('round-trips every field, including a false morning flag', async () => {
    const { data } = await fresh();
    await data.saveWeight(weight());
    await data.saveWeight(weight({ id: 'w2', measuredAt: 40_000, day: '2026-11-19', morning: false, kg: 82 }));
    expect(await data.weights()).toEqual([weight({ id: 'w2', measuredAt: 40_000, day: '2026-11-19', morning: false, kg: 82 }), weight()]);
  });

  it('replaces an existing entry and soft-deletes', async () => {
    const { data, db, clock } = await fresh();
    await data.saveWeight(weight());
    await data.saveWeight(weight({ kg: 80.9, updatedAt: 60_000 }));
    expect(await data.weights()).toEqual([weight({ kg: 80.9, updatedAt: 60_000 })]);
    clock.t = 7000;
    await data.deleteWeight('w1');
    expect(await data.weights()).toEqual([]);
    expect(await db.get('SELECT deleted_at, updated_at FROM weight_entries WHERE id = ?', ['w1'])).toEqual({ deleted_at: 7000, updated_at: 7000 });
  });
});

describe('completed days', () => {
  it('lists complete days inclusive, keeps the first completion time and clears on incomplete', async () => {
    const { data, db, clock } = await fresh();
    clock.t = 100;
    await data.setDayComplete('2026-11-20', true);
    clock.t = 200;
    await data.setDayComplete('2026-11-21', true);
    await data.setDayComplete('2026-11-22', true);
    clock.t = 300;
    await data.setDayComplete('2026-11-20', true); // already complete: keeps 100
    expect(await data.completedDays('2026-11-20', '2026-11-21')).toEqual([
      { day: '2026-11-20', completedAt: 100 },
      { day: '2026-11-21', completedAt: 200 },
    ]);
    await data.setDayComplete('2026-11-21', false);
    expect((await data.completedDays('2026-11-01', '2026-11-30')).map((d) => d.day)).toEqual(['2026-11-20', '2026-11-22']);
    expect(await db.get('SELECT completed_at, updated_at FROM days WHERE day = ?', ['2026-11-21'])).toEqual({ completed_at: null, updated_at: 300 });
    clock.t = 400;
    await data.setDayComplete('2026-11-21', true); // completing again stamps a new time
    expect((await data.completedDays('2026-11-21', '2026-11-21'))[0]?.completedAt).toBe(400);
    await data.setDayComplete('2026-11-25', false); // never complete: stays absent
    expect(await data.completedDays('2026-11-25', '2026-11-25')).toEqual([]);
  });
});

describe('week reviews', () => {
  it('saves, reads and replaces the review of a week', async () => {
    const { data } = await fresh();
    const r = { weekStart: '2026-11-20', fingerprint: 'abc', advice: { wentWell: ['Fish twice'], consider: ['More fibre'] }, modelId: 'm', createdAt: 5 };
    expect(await data.weekReview('2026-11-20')).toBeUndefined();
    await data.saveWeekReview(r);
    expect(await data.weekReview('2026-11-20')).toEqual(r);
    await data.saveWeekReview({ ...r, fingerprint: 'def', advice: { wentWell: [], consider: [] } });
    expect(await data.weekReview('2026-11-20')).toEqual({ ...r, fingerprint: 'def', advice: { wentWell: [], consider: [] } });
    expect(await data.weekReview('2026-11-27')).toBeUndefined();
  });
});

describe('day targets', () => {
  it('saves a target per day, keeps the last one of the day, and reads a range', async () => {
    const { data } = await fresh();
    expect(await data.dayTargets('2026-12-11', '2026-12-17')).toEqual(new Map());
    await data.saveDayTarget({ day: '2026-12-11', dailyKcal: 2400, maintenance: 2675 });
    await data.saveDayTarget({ day: '2026-12-12', dailyKcal: 2450, maintenance: 2725 });
    await data.saveDayTarget({ day: '2026-12-12', dailyKcal: 2470, maintenance: 2745 });
    await data.saveDayTarget({ day: '2026-12-18', dailyKcal: 2500, maintenance: 2775 });
    expect(await data.dayTargets('2026-12-11', '2026-12-17')).toEqual(new Map([['2026-12-11', 2400], ['2026-12-12', 2470]]));
    expect(await data.dayNeeds('2026-12-11', '2026-12-17')).toEqual(new Map([['2026-12-11', 2675], ['2026-12-12', 2745]]));
  });
});

describe('week targets', () => {
  it('saves, reads and replaces a target per week', async () => {
    const { data } = await fresh();
    const t = { weekStart: '2026-11-20', dailyKcal: 2100, maintenance: 2600, rateKgPerWeek: -0.5 };
    expect(await data.getWeekTarget('2026-11-20')).toBeUndefined();
    await data.saveWeekTarget(t);
    await data.saveWeekTarget({ ...t, weekStart: '2026-11-27' });
    expect(await data.getWeekTarget('2026-11-20')).toEqual(t);
    await data.saveWeekTarget({ ...t, dailyKcal: 2000 });
    expect(await data.getWeekTarget('2026-11-20')).toEqual({ ...t, dailyKcal: 2000 });
    expect((await data.getWeekTarget('2026-11-27'))?.dailyKcal).toBe(2100);
  });
});

describe('relabelling typed meals logged on their own day', () => {
  it('marks them live, and keeps those logged for a day that had passed as filled in afterwards', async () => {
    const db = openNodeDb();
    await db.exec('PRAGMA foreign_keys = ON');
    // Up to the relabelling, then through it, then the retcon: found by what they do, so later migrations don't shift them.
    const relabel = USER_MIGRATIONS.findIndex((m) => m.includes("WHERE via = 'recall' AND logged_at > 0"));
    await migrate(db, USER_MIGRATIONS.slice(0, relabel));
    const at = (d: number, h: number) => new Date(2026, 10, d, h, 0).getTime();
    await db.run("INSERT INTO meals (id, eaten_at, day, created_at, updated_at) VALUES ('m', ?, '2026-11-21', 1, 1)", [at(21, 12)]);
    const item = (id: string, loggedAt: number) =>
      db.run("INSERT INTO meal_items (id, meal_id, position, label, grams, via, logged_at) VALUES (?, 'm', 0, 'palt', 300, 'recall', ?)", [id, loggedAt]);
    await item('same-day', at(21, 13));
    await item('next-day', at(22, 9));
    await migrate(db, USER_MIGRATIONS.slice(0, relabel + 1));
    expect(await db.all('SELECT id, via FROM meal_items ORDER BY id')).toEqual([{ id: 'next-day', via: 'recall' }, { id: 'same-day', via: 'live' }]);
    // Then everything up to 2026-12-01 counts as logged on its day.
    await prepareUserDb(db);
    expect(await db.all('SELECT id, via FROM meal_items ORDER BY id')).toEqual([{ id: 'next-day', via: 'live' }, { id: 'same-day', via: 'live' }]);
  });
});

describe('migrating a version 1 database', () => {
  it('backfills days, logged_at and via, and keeps existing rows readable', async () => {
    const db = openNodeDb();
    await db.exec('PRAGMA foreign_keys = ON');
    await migrate(db, USER_MIGRATIONS.slice(0, 1));
    expect(await db.get('PRAGMA user_version')).toEqual({ user_version: 1 });
    // Local times, so the check holds in any time zone: 03:59 belongs to the day before, 04:00 starts the day.
    const at = (h: number, min: number) => new Date(2026, 10, 21, h, min).getTime();
    const rows = [
      ['before', at(3, 59), 1000],
      ['after', at(4, 0), 2000],
      ['late', at(23, 30), 3000],
    ] as const;
    for (const [id, eatenAt, createdAt] of rows) {
      await db.run('INSERT INTO meals (id, eaten_at, created_at, updated_at) VALUES (?, ?, ?, ?)', [id, eatenAt, createdAt, createdAt]);
      await db.run('INSERT INTO meal_items (id, meal_id, position, label, grams) VALUES (?, ?, 0, ?, 100)', [`${id}-i`, id, id]);
    }
    await db.run('INSERT INTO weight_entries (id, measured_at, kg, created_at, updated_at) VALUES (?, ?, 80, 1, 1)', ['w', at(2, 0)]);

    await prepareUserDb(db);
    expect(await db.get('PRAGMA user_version')).toEqual({ user_version: USER_MIGRATIONS.length });

    const data = new SqlAppData(db, { search: async () => [], get: async () => undefined, getMany: async () => new Map<string, Food>() }, newId);
    const expected = { before: dayOf(at(3, 59), 240), after: dayOf(at(4, 0), 240), late: dayOf(at(23, 30), 240) };
    expect(expected.before).toBe('2026-11-20');
    expect(expected.after).toBe('2026-11-21');
    for (const [id, , createdAt] of rows) {
      const m = await data.getMeal(id);
      expect(m?.day).toBe(expected[id]);
      expect(m?.items).toEqual([{ id: `${id}-i`, label: id, grams: 100, via: 'live', loggedAt: createdAt }]);
    }
    expect((await data.weights())[0]).toMatchObject({ id: 'w', day: '2026-11-20', morning: true, kg: 80 });
    expect(await data.firstDay()).toBe('2026-11-20');
  });
});

describe('the words of a meal', () => {
  it('round-trips, is cleared when absent, and is added by a migration to a database without it', async () => {
    const { data, db } = await fresh();
    await data.saveMeal(meal({ text: 'julkalendergodis' }), [recipe]);
    expect((await data.getMeal('m1'))?.text).toBe('julkalendergodis');
    const { text: _, ...without } = meal();
    await data.saveMeal(without, []);
    expect(await data.getMeal('m1')).not.toHaveProperty('text');

    const old = openNodeDb();
    const before = USER_MIGRATIONS.findIndex((m) => m.includes('ADD COLUMN text TEXT'));
    await migrate(old, USER_MIGRATIONS.slice(0, before));
    await old.run('INSERT INTO meals (id, eaten_at, day, created_at, updated_at) VALUES (?, 1, ?, 1, 1)', ['o', '2026-11-20']);
    await prepareUserDb(old);
    expect(await new SqlAppData(old, { search: async () => [], get: async () => undefined, getMany: async () => new Map<string, Food>() }, newId).getMeal('o')).not.toHaveProperty('text');
    void db;
  });
});

describe('the unit of an item', () => {
  it('round-trips with the meal and is added by a migration to a database without it', async () => {
    const { data } = await fresh();
    await data.saveMeal(meal(), [recipe]);
    const items = (await data.getMeal('m1'))!.items;
    expect(items.map((i) => i.unit)).toEqual([undefined, { kind: 'portion', grams: 100 }, { kind: 'piece', grams: 7.5 }]);
    expect(items[0]).not.toHaveProperty('unit');

    const old = openNodeDb();
    const before = USER_MIGRATIONS.findIndex((m) => m.includes('unit_kind'));
    await migrate(old, USER_MIGRATIONS.slice(0, before));
    await old.run('INSERT INTO meals (id, eaten_at, day, created_at, updated_at) VALUES (?, 1, ?, 1, 1)', ['o', '2026-11-20']);
    await old.run("INSERT INTO meal_items (id, meal_id, position, label, grams, via, logged_at) VALUES ('oi', 'o', 0, 'Gammal', 50, 'live', 1)");
    await prepareUserDb(old);
    const migrated = await new SqlAppData(old, { search: async () => [], get: async () => undefined, getMany: async () => new Map<string, Food>() }, newId).getMeal('o');
    expect(migrated!.items[0]).toMatchObject({ label: 'Gammal', grams: 50 });
    expect(migrated!.items[0]).not.toHaveProperty('unit');
  });
});

describe('settings and usage', () => {
  it('stores typed JSON settings and overwrites them', async () => {
    const { data } = await fresh();
    expect(await data.getSetting('locale')).toBeUndefined();
    await data.setSetting('locale', 'sv');
    await data.setSetting('dayPrefs', { switchMinutes: 300, weekStart: 1 });
    await data.setSetting('goalRate', -0.5);
    expect(await data.getSetting('locale')).toBe('sv');
    await data.setSetting('locale', 'en');
    expect(await data.getSetting('locale')).toBe('en');
    expect(await data.getSetting('dayPrefs')).toEqual({ switchMinutes: 300, weekStart: 1 });
    expect(await data.getSetting('goalRate')).toBe(-0.5);
  });

  it('logs usage entries', async () => {
    const { data, db } = await fresh();
    await data.logUsage([
      { at: 1, mode: 'byok', purpose: 'recognize', modelId: 'm', usage: { inputTokens: 10, outputTokens: 5, costUsd: 0.001 } },
      { at: 2, mode: 'byok', purpose: 'decompose', modelId: 'm', usage: { inputTokens: 3, outputTokens: 2 } },
    ]);
    const rows = await db.all('SELECT at, purpose, input_tokens, output_tokens, cost_usd FROM usage_ledger ORDER BY at');
    expect(rows).toEqual([
      { at: 1, purpose: 'recognize', input_tokens: 10, output_tokens: 5, cost_usd: 0.001 },
      { at: 2, purpose: 'decompose', input_tokens: 3, output_tokens: 2, cost_usd: null },
    ]);
  });

  it('keeps how long each call took, its id and its answer, and only the newest answers', async () => {
    const { data, db } = await fresh();
    await data.logUsage([{ at: 1, mode: 'byok', purpose: 'recall', modelId: 'm', usage: { inputTokens: 1, outputTokens: 1, ms: 2300, callId: 'gen-1', output: '{"items":[]}' } }]);
    expect(await db.all('SELECT ms, call_id, output FROM usage_ledger')).toEqual([{ ms: 2300, call_id: 'gen-1', output: '{"items":[]}' }]);
    await data.logUsage(Array.from({ length: KEPT_OUTPUTS }, (_, i) => ({ at: 2 + i, mode: 'byok' as const, purpose: 'link' as const, modelId: 'm', usage: { inputTokens: 1, outputTokens: 1, output: 'x' } })));
    const kept = await db.all<{ at: number; output: string | null }>('SELECT at, output FROM usage_ledger ORDER BY at');
    expect(kept).toHaveLength(KEPT_OUTPUTS + 1);
    expect(kept[0]).toEqual({ at: 1, output: null });
    expect(kept.filter((r) => r.output !== null)).toHaveLength(KEPT_OUTPUTS);
  });
});

describe('foods.db installation', () => {
  it('replaces the installed copy exactly when the data versions differ', () => {
    expect(shouldReplaceFoods(undefined, '2026-11-23')).toBe(true);
    expect(shouldReplaceFoods('2026-11-01', '2026-11-23')).toBe(true);
    expect(shouldReplaceFoods('2026-12-01', '2026-11-23')).toBe(true);
    expect(shouldReplaceFoods('2026-11-23', '2026-11-23')).toBe(false);
  });

  it('reads the bundled data version, and undefined for a non-foods database', async () => {
    const real = openNodeDb(FOODS_PATH, { readOnly: true });
    expect(await readDataVersion(real)).toMatch(/^\d{4}-\d{2}-\d{2}/);
    expect(await readDataVersion(openNodeDb())).toBeUndefined();
  });

  it('ships foods-version.json with the same data version as the bundled foods.db', async () => {
    const real = openNodeDb(FOODS_PATH, { readOnly: true });
    expect(await readDataVersion(real)).toBe(BUNDLED_FOODS.dataVersion);
  });
});

describe('FoodDatabase over the bundled foods.db', () => {
  let foods: SqlFoodDatabase;
  beforeEach(async () => {
    foods = await SqlFoodDatabase.open(openNodeDb(FOODS_PATH, { readOnly: true }));
  });
  const names = async (q: string, locale: string, limit?: number) => (await foods.search(q, locale, limit ?? 50)).map((m) => m.food.names[locale]);

  it('finds boiled potatoes in Swedish and English', async () => {
    expect((await names('kokt potatis', 'sv')).some((x) => /^Potatis kokt/.test(x))).toBe(true);
    expect(await names('boiled potatoes', 'en')).toEqual(expect.arrayContaining([expect.stringMatching(/potato/i)]));
  });

  it('matches non-ASCII names regardless of case', async () => {
    const lower = await names('köttbullar', 'sv');
    expect(lower.length).toBeGreaterThan(0);
    expect(lower.some((x) => /^Köttbullar/.test(x))).toBe(true);
    expect(await names('KÖTTBULLAR', 'sv')).toEqual(lower);
    expect((await names('äpple', 'sv')).some((x) => /^Äpple/.test(x))).toBe(true);
  });

  it('offers a USDA twin of a Swedish food only by id, never in search', async () => {
    const twin = openNodeDb(FOODS_PATH, { readOnly: true });
    const row = (await twin.all<{ id: string; twin_of: string }>("SELECT id, twin_of FROM foods WHERE twin_of IS NOT NULL LIMIT 1"))[0]!;
    const food = (await foods.get(row.id))!;
    expect(food.names.sv).toBeTruthy();
    const found = await foods.search(food.names.sv!, 'sv');
    expect(found.some((m) => m.food.id === row.id)).toBe(false);
    const swedish = found.find((m) => m.food.id === row.twin_of);
    expect(swedish?.food.aliases?.sv).toContain(food.names.sv);
  });

  it('finds the Swedish food through a twin name that shares no word with it', async () => {
    const found = await foods.search('tomato paste', 'en');
    expect(found.some((m) => m.food.names.en === 'Tomato purée conc. canned')).toBe(true);
  });

  it('respects the limit, returns score 0 and nothing for junk or short words', async () => {
    const r = await foods.search('potatis', 'sv', 7);
    expect(r.slice(0, 7).every((m) => m.food.source === 'lmv')).toBe(true);
    expect(r.slice(7).every((m) => m.food.source === 'usda')).toBe(true);
    expect(r.length).toBeLessThanOrEqual(10);
    expect(r.every((m) => m.score === 0)).toBe(true);
    expect(await foods.search('zzzzqx', 'sv', 10)).toEqual([]);
    expect(await foods.search('a', 'sv', 10)).toEqual([]);
    expect(await foods.search('potatis', 'xx', 10)).toEqual([]);
  });

  it("lets core's matcher rank a boiled potato first for 'kokt potatis'", async () => {
    const [best] = await findFoods(foods, 'kokt potatis', 'sv');
    expect(best?.food.names.sv).toMatch(/^Potatis kokt/);
  });

  it('builds complete Food objects', async () => {
    const [match] = await foods.search('kokt potatis', 'sv', 50);
    const food = (await foods.get(match!.food.id))!;
    expect(food.id).toMatch(/^lmv:\d+$/);
    expect(food.source).toBe('lmv');
    expect(Object.keys(food.names).sort()).toEqual(['en', 'sv']);
    expect(food.category?.sv).toBeTruthy();
    expect(food.category?.en).toBeTruthy();
    expect(food.per100g.ENERC_KCAL).toBeGreaterThan(0);

    const many = await foods.getMany(['lmv:1', 'lmv:2', 'lmv:1', 'missing']);
    expect([...many.keys()].sort()).toEqual(['lmv:1', 'lmv:2']);
    expect(many.get('lmv:1')).toMatchObject({ source: 'lmv', scientificName: 'Bos taurus', names: { sv: 'Nöt talg', en: 'Beef tallow' } });
    expect(await foods.get('missing')).toBeUndefined();
  });
});

describe('retired foods', () => {
  it('each stands in as a bundled food with calories', async () => {
    const foods = await SqlFoodDatabase.open(openNodeDb(FOODS_PATH, { readOnly: true }));
    const ids = Object.keys(RETIRED);
    const found = await foods.getMany(ids);
    expect(ids.filter((id) => !(found.get(id)?.per100g.ENERC_KCAL !== undefined))).toEqual([]);
    expect(found.get('usda:789828')).toMatchObject({ id: 'usda:789828', per100g: { FAT: expect.any(Number) } });
  });
});
