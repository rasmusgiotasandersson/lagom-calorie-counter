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
      items: [
        { id: 'i1', label: 'Tzatziki', grams: 50, ref: { kind: 'recipe', recipeId: 'r1' } },
        { id: 'i2', label: 'Olivolja', grams: 5, ref: { kind: 'food', foodId: 'lmv:1' } },
        { id: 'i3', label: 'Bröd', grams: 40 },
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
    );
    expect(items).toEqual([{ id: 'id0', label: 'Rice', grams: 112, suggested: { label: 'Rice', grams: 100, confidence: 0.7 } }]);
  });

  it('rejects a non-positive factor', () => {
    expect(() => suggestedItems({ modelId: 'm', usage: { inputTokens: 0, outputTokens: 0 }, items: [] }, { modelId: 'm', gramsFactor: 0 }, () => 'x')).toThrow(RangeError);
  });
});
