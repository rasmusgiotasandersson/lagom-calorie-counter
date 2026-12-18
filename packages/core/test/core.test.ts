/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import {
  FOODS_MIGRATIONS,
  USER_MIGRATIONS,
  pendingMigrations,
  pickText,
  recipePer100g,
  resolveMeal,
  scaleTo,
  sum,
  suggestedItems,
  type Food,
  type Meal,
  type Recipe,
  withEatenShare,
  eatenShare,
  remainingShares,
  type MealItem,
} from '../src';

const oil: Food = { id: 'lmv:1', source: 'lmv', names: { sv: 'Olivolja', en: 'Olive oil' }, per100g: { ENERC_KCAL: 900, FAT: 100 } };
const yoghurt: Food = { id: 'lmv:2', source: 'lmv', names: { sv: 'Yoghurt' }, per100g: { ENERC_KCAL: 60, FAT: 3, PROT: 4, CA: 120 } };
const foods = new Map([oil, yoghurt].map((f) => [f.id, f]));
const meta = { createdAt: 0, updatedAt: 0 };

describe('nutrient vectors', () => {
  it('scales per-100 g values to grams', () => {
    expect(scaleTo({ ENERC_KCAL: 900, FAT: 100 }, 10)).toEqual({ ENERC_KCAL: 90, FAT: 10 });
  });

  it('rejects negative or non-finite grams', () => {
    expect(() => scaleTo({}, -1)).toThrow(RangeError);
    expect(() => scaleTo({}, Number.NaN)).toThrow(RangeError);
  });

  it('keeps unknown separate from zero and flags partial sums', () => {
    const { total, incomplete } = sum([{ ENERC_KCAL: 10, CA: 5 }, { ENERC_KCAL: 20 }]);
    expect(total).toEqual({ ENERC_KCAL: 30, CA: 5 });
    expect([...incomplete]).toEqual(['CA']);
  });
});

describe('recipes and meals', () => {
  const tzatziki: Recipe = { id: 'r1', ...meta, name: 'Tzatziki', ingredients: [{ foodId: 'lmv:2', grams: 90 }, { foodId: 'lmv:1', grams: 10 }] };

  it('computes a dish per 100 g from its ingredients', () => {
    const r = recipePer100g(tzatziki, foods);
    expect(r.nutrients.ENERC_KCAL).toBeCloseTo(0.9 * 60 + 0.1 * 900);
    expect(r.nutrients.FAT).toBeCloseTo(0.9 * 3 + 0.1 * 100);
    expect([...r.incomplete].sort()).toEqual(['CA', 'PROT']);
  });

  it('totals a meal and reports what is unresolved', () => {
    const meal: Meal = {
      id: 'm1',
      ...meta,
      eatenAt: 0,
      day: '2026-11-27',
      items: [
        { id: 'i1', label: 'Tzatziki', grams: 50, ref: { kind: 'recipe', recipeId: 'r1' }, via: 'live', loggedAt: 1 },
        { id: 'i2', label: 'Olivolja', grams: 5, ref: { kind: 'food', foodId: 'lmv:1' }, via: 'live', loggedAt: 1 },
        { id: 'i3', label: 'Bröd', grams: 40, via: 'live', loggedAt: 1 },
      ],
    };
    const r = resolveMeal(meal, { foods, recipes: new Map([[tzatziki.id, tzatziki]]) });
    expect(r.nutrients.ENERC_KCAL).toBeCloseTo(0.5 * (0.9 * 60 + 0.1 * 900) + 45);
    expect(r.unresolved).toEqual(['i3']);
  });
});

describe('pickText', () => {
  it('falls back from region to base language to fallbacks', () => {
    expect(pickText(oil.names, 'sv-FI')).toBe('Olivolja');
    expect(pickText(oil.names, 'de')).toBe('Olive oil');
    expect(pickText(yoghurt.names, 'en')).toBe('Yoghurt');
  });
});

describe('schemas', () => {
  // Phones track progress by position (PRAGMA user_version), so a migration inserted before an existing one re-runs it
  // on every phone that already has it. New ones go at the end; this pins the order of the ones already shipped.
  it('keeps shipped user migrations in place', () => {
    const at = (needle: string) => USER_MIGRATIONS.findIndex((m) => m.includes(needle));
    expect(at('CREATE TABLE day_targets')).toBe(13);
    expect(at('ADD COLUMN serving_amount')).toBe(14);
    expect(at('ADD COLUMN completed_from')).toBe(16);
  });
  for (const [name, migrations] of [['foods', FOODS_MIGRATIONS], ['user', USER_MIGRATIONS]] as const) {
    it(`${name} migrations run on a fresh SQLite database`, () => {
      const db = new DatabaseSync(':memory:');
      for (const m of pendingMigrations(migrations, 0)) {
        db.exec(m.sql);
        db.exec(`PRAGMA user_version = ${m.version}`);
      }
      expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: migrations.length });
      expect(pendingMigrations(migrations, migrations.length)).toEqual([]);
    });
  }
});

describe('suggestedItems', () => {
  it('applies the gram correction and keeps the raw estimate', () => {
    let n = 0;
    const items = suggestedItems(
      { modelId: 'm', usage: { inputTokens: 0, outputTokens: 0 }, items: [{ name: 'Rice', grams: 100, confidence: 0.7, kind: 'primitive' }] },
      { modelId: 'm', gramsFactor: 1.12 },
      () => `id${n++}`,
      { via: 'live', at: 7 },
    );
    expect(items).toEqual([{ id: 'id0', label: 'Rice', grams: 112, via: 'live', loggedAt: 7, suggested: { label: 'Rice', grams: 100, confidence: 0.7, from: 'photo' } }]);
  });

  it('leaves amounts the user stated alone', () => {
    const r = { modelId: 'm', usage: { inputTokens: 0, outputTokens: 0 }, items: [{ name: 'Apple', grams: 150, confidence: 0.9, kind: 'primitive' as const, amountFrom: 'stated' as const }] };
    expect(suggestedItems(r, { modelId: 'm', gramsFactor: 1.12 }, () => 'x', { via: 'recall', at: 7 })[0]).toMatchObject({ grams: 150, via: 'recall' });
  });

  it('rejects a non-positive factor', () => {
    expect(() => suggestedItems({ modelId: 'm', usage: { inputTokens: 0, outputTokens: 0 }, items: [] }, { modelId: 'm', gramsFactor: 0 }, () => 'x', { via: 'live', at: 1 })).toThrow(RangeError);
  });
});

describe('leftovers', () => {
  const item: MealItem = { id: 'i', label: 'Rice', grams: 200, via: 'live', loggedAt: 1 };
  it('sets what was eaten and can be changed or undone', () => {
    const some = withEatenShare(item, 0.7);
    expect(some).toMatchObject({ grams: 140, servedGrams: 200 });
    expect(withEatenShare(some, 0.5)).toMatchObject({ grams: 100, servedGrams: 200 });
    expect(withEatenShare(some, 1)).toEqual(item);
    expect(eatenShare(some)).toBeCloseTo(0.7);
  });
  it('allows nothing eaten, and treats nonsense as eaten', () => {
    expect(withEatenShare(item, 0)).toMatchObject({ grams: 0, servedGrams: 200 });
    expect(withEatenShare(item, NaN)).toEqual(item);
  });
  it('turns grams left into shares of what was served, with the gram correction, at most all of it', () => {
    const other = withEatenShare({ ...item, id: 'j' }, 0.5);
    expect(remainingShares([item, other, item], [50, 500], { modelId: 'm', gramsFactor: 1.12 })).toEqual([0.28, 1, 0]);
  });
});
