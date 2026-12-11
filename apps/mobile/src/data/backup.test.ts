import { USER_MIGRATIONS, type Food, type Meal, type WeightEntry } from '@scc/core';
import { describe, expect, it } from 'vitest';
import { BackupError, rollbackImage } from './backup';
import { migrate } from './db';
import { SqlAppData } from './sqlite';
import { openNodeDb, openNodeImage } from './testing/node-db';
import { prepareUserDb } from './user-db';

let n = 0;
const newId = () => `gen${n++}`;
const foods = { search: async () => [], get: async () => undefined, getMany: async () => new Map<string, Food>() };

async function fresh() {
  const db = openNodeDb();
  await prepareUserDb(db);
  return { db, data: new SqlAppData(db, foods, newId, () => 1000, async (bytes) => openNodeImage(bytes)) };
}

const meal = (id: string, over: Partial<Meal> = {}): Meal => ({
  id,
  eatenAt: 10_000,
  day: '2026-11-20',
  createdAt: 10_000,
  updatedAt: 10_000,
  items: [
    { id: `${id}-a`, label: 'Potatis', grams: 150, via: 'live', loggedAt: 10_100, ref: { kind: 'food', foodId: 'lmv:5' } },
    { id: `${id}-b`, label: 'Köttbullar', grams: 100, via: 'recall', loggedAt: 10_200, ref: { kind: 'recipe', recipeId: 'r1' } },
  ],
  ...over,
});

const weight: WeightEntry = { id: 'w1', measuredAt: 50_000, day: '2026-11-20', morning: true, kg: 81.4, createdAt: 50_000, updatedAt: 50_000 };

describe('backup and restore', () => {
  it('replaces all data with the backup, including rows that refer to each other', async () => {
    const source = await fresh();
    await source.data.saveMeal(meal('m1'), [{ id: 'r1', name: 'Köttbullar', ingredients: [{ foodId: 'lmv:10', grams: 100 }], createdAt: 5, updatedAt: 5 }]);
    await source.data.saveWeight(weight);
    await source.data.setSetting('goalRate', -0.5);
    const image = await source.data.backup();

    const target = await fresh();
    await target.data.saveMeal(meal('other', { day: '2026-11-21', items: meal('other').items.slice(0, 1) }), []);
    await target.data.setSetting('goalRate', 0.25);
    await target.data.restoreBackup(image);

    expect((await target.data.mealsInDays('2026-11-01', '2026-11-30')).map((m) => m.id)).toEqual(['m1']);
    expect(await target.data.getMeal('m1')).toEqual(await source.data.getMeal('m1'));
    expect((await target.data.getRecipes(['r1'])).get('r1')?.name).toBe('Köttbullar');
    expect(await target.data.weights()).toEqual([weight]);
    expect(await target.data.getSetting('goalRate')).toBe(-0.5);
    expect(await target.db.get('PRAGMA foreign_key_check')).toBeUndefined();
  });

  it('marks the backup as a plain database, not WAL, so it opens on its own', async () => {
    const { data } = await fresh();
    const header = rollbackImage(Uint8Array.from({ length: 100 }, (_, i) => (i === 18 || i === 19 ? 2 : 0)));
    expect([header[18], header[19]]).toEqual([1, 1]);
    const image = await data.backup();
    expect(new TextDecoder().decode(image.slice(0, 15))).toBe('SQLite format 3');
    expect([image[18], image[19]]).toEqual([1, 1]);
  });

  it('brings a backup from an older version up to the current schema', async () => {
    const old = openNodeDb();
    await migrate(old, USER_MIGRATIONS.slice(0, 1));
    await old.run('INSERT INTO settings (key, value) VALUES (?, ?)', ['goalRate', '-0.25']);
    const { db, data } = await fresh();
    await data.restoreBackup(await old.serialize());
    expect(await data.getSetting('goalRate')).toBe(-0.25);
    expect(await db.get('PRAGMA user_version')).toEqual({ user_version: USER_MIGRATIONS.length });
  });

  it('refuses a file that is not a backup, or one from a newer app, and leaves the data as it was', async () => {
    const { data } = await fresh();
    await data.saveWeight(weight);
    const notBackup = (e: unknown) => e instanceof BackupError && e.problem === 'notBackup';

    await expect(data.restoreBackup(new TextEncoder().encode('day,kcal\n2026-11-20,2100\n'))).rejects.toSatisfy(notBackup);

    const foreign = openNodeDb();
    await foreign.exec('CREATE TABLE notes (text TEXT); PRAGMA user_version = 3');
    await expect(data.restoreBackup(await foreign.serialize())).rejects.toSatisfy(notBackup);

    const newer = openNodeDb();
    await prepareUserDb(newer);
    await newer.exec(`PRAGMA user_version = ${USER_MIGRATIONS.length + 1}`);
    await expect(data.restoreBackup(await newer.serialize())).rejects.toSatisfy((e) => e instanceof BackupError && e.problem === 'newer');

    expect(await data.weights()).toEqual([weight]);
  });
});
