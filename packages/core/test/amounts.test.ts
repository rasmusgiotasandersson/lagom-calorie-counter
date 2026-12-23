import { describe, expect, it } from 'vitest';
import { correctedAmount, learnedFactor, nameMatchScore, pastAmounts, suggestFromRecall, suggestMeal, type Food, type FoodDatabase, type Meal, type MealItem, type RecognizedItem, type SuggestDeps } from '../src';

const meal = (eatenAt: number, items: MealItem[], modelId = 'v'): Meal => ({ id: `m${eatenAt}`, createdAt: eatenAt, updatedAt: eatenAt, eatenAt, day: '2026-11-01', items, modelId });
const palt = (raw: number, grams: number, extra: Partial<MealItem> = {}): MealItem => ({
  id: `i${raw}-${grams}`,
  label: 'Palt',
  grams,
  via: 'live',
  loggedAt: 0,
  ref: { kind: 'food', foodId: 'lmv:9' },
  suggested: { label: 'Palt', grams: raw, confidence: 0.8 },
  ...extra,
});
const newPalt: MealItem = { id: 'n', label: 'palt', grams: 336, via: 'live', loggedAt: 0, ref: { kind: 'food', foodId: 'lmv:9' }, suggested: { label: 'palt', grams: 300, confidence: 0.8 } };

describe('learnedFactor', () => {
  it('moves halfway to a single correction, and most of the way with several', () => {
    const one = pastAmounts([meal(1, [palt(300, 150)])]);
    // halfway in log terms between 1.12 and 0.5
    expect(learnedFactor(one, newPalt, 'v', 1.12)).toBeCloseTo(Math.sqrt(1.12 * 0.5), 5);
    const five = pastAmounts([1, 2, 3, 4, 5].map((t) => meal(t, [palt(300, 150)])));
    expect(learnedFactor(five, newPalt, 'v', 1.12)).toBeCloseTo(Math.exp((5 * Math.log(0.5) + Math.log(1.12)) / 6), 5);
  });

  it('counts only the same model, the newest five, served grams over eaten', () => {
    const past = pastAmounts([
      meal(1, [palt(300, 600)]), // oldest: outside the five
      ...[2, 3, 4, 5].map((t) => meal(t, [palt(300, 150)])),
      meal(6, [palt(300, 75, { servedGrams: 150 })]), // half left: the plate held 150
      meal(8, [palt(300, 900)], 'other-model'),
    ]);
    expect(learnedFactor(past, newPalt, 'v', 1.12)).toBeCloseTo(Math.exp((5 * Math.log(0.5) + Math.log(1.12)) / 6), 5);
  });

  it('learns from a suggestion ten times too large, and clamps a wilder ratio instead of ignoring it', () => {
    const butter = (raw: number, grams: number): MealItem => palt(raw, grams, { label: 'Bregott', ref: { kind: 'food', foodId: 'lmv:5' } });
    const next: MealItem = { ...newPalt, label: 'Bregott', ref: { kind: 'food', foodId: 'lmv:5' }, suggested: { label: 'Bregott', grams: 100, confidence: 0.8 } };
    const five = pastAmounts([1, 2, 3, 4, 5].map((t) => meal(t, [butter(100, 10)])));
    expect(learnedFactor(five, next, 'v', 1.12)).toBeCloseTo(Math.exp((5 * Math.log(0.1) + Math.log(1.12)) / 6), 5);
    // a hundredfold is learned as the limit, a tenth
    expect(learnedFactor(pastAmounts([meal(1, [butter(100, 1)])]), next, 'v', 1)).toBeCloseTo(Math.sqrt(0.1), 5);
  });

  it('knows a dish without a food by the words of its name, and nothing new by nothing', () => {
    const { ref: _, ...bare } = newPalt;
    const dish = (label: string): MealItem => ({ ...bare, label });
    const past = pastAmounts([meal(1, [palt(300, 150, { label: 'Pitepalt med fläsk', ref: { kind: 'recipe', recipeId: 'r' } })])]);
    expect(learnedFactor(past, dish('fläsk med pitepalt'), 'v', 1.12)).toBeDefined();
    expect(learnedFactor(past, dish('kroppkakor'), 'v', 1.12)).toBeUndefined();
    expect(learnedFactor(pastAmounts([meal(1, [palt(300, 150, { via: 'recall' })])]), newPalt, 'v', 1.12)).toBeUndefined();
  });
});

describe('suggestMeal with past amounts', () => {
  const paltFood: Food = { id: 'lmv:9', source: 'lmv', names: { sv: 'Palt' }, per100g: { ENERC_KCAL: 120 } };
  const foods: FoodDatabase = {
    search: async (q) => (nameMatchScore(q, 'Palt') > 0 ? [{ food: paltFood, score: 0.1 }] : []),
    get: async () => paltFood,
    getMany: async () => new Map([[paltFood.id, paltFood]]),
  };
  const usage = { inputTokens: 1, outputTokens: 1 };
  const deps = (items: RecognizedItem[], more: Partial<SuggestDeps> = {}): SuggestDeps => ({
    vision: { modelId: 'v', recognize: async () => ({ modelId: 'v', usage, items }) },
    decomposer: { decompose: async (r) => ({ modelId: 'd', usage, ingredients: [{ name: 'palt', grams: r.grams }] }) },
    foods,
    profile: { modelId: 'v', gramsFactor: 1.12 },
    pastAmounts: async () => pastAmounts([1, 2, 3].map((t) => meal(t, [palt(300, 150)]))),
    newId: () => 'x',
    now: () => 0,
    ...more,
  });
  const request = { image: { base64: 'AA', mimeType: 'image/jpeg' as const }, locale: 'sv', hints: [] };
  const expected = Math.round(300 * Math.exp((3 * Math.log(0.5) + Math.log(1.12)) / 4));

  it('scales a food the user corrected before, and leaves stated amounts alone', async () => {
    const s = await suggestMeal(
      deps([
        { name: 'palt', grams: 300, confidence: 0.8, kind: 'primitive' },
        { name: 'palt', grams: 300, confidence: 0.8, kind: 'primitive', amountFrom: 'stated' },
      ]),
      request,
    );
    expect(s.items.map((i) => i.item.grams)).toEqual([expected, 300]);
  });

  it('learns from words as from photos: "2 palt" judged at 400 g, with no photo correction as prior', async () => {
    const recall = { recall: async () => ({ modelId: 'v', usage, items: [{ name: 'palt', grams: 400, confidence: 0.8, kind: 'primitive' as const, amountFrom: 'words' as const }] }) };
    const s = await suggestFromRecall({ ...deps([]), recall }, { text: '2 palt', images: [], locale: 'sv', hints: [] });
    expect(s.items[0]!.item).toMatchObject({ grams: Math.round(400 * Math.exp((3 * Math.log(0.5) + Math.log(1)) / 4)), via: 'live', suggested: { from: 'words' } });
  });

  it('counts a typed correction in what the next photo learns, but never a stated weight', () => {
    const typed = palt(400, 300, { suggested: { label: 'palt', grams: 400, confidence: 1, from: 'words' } });
    const stated = palt(300, 300, { suggested: { label: 'palt', grams: 300, confidence: 1, from: 'stated' } });
    expect(pastAmounts([meal(1, [typed, stated])]).map((p) => p.logged / p.raw)).toEqual([0.75]);
  });

  it('scales a dish before its breakdown, so the recipe weighs the same', async () => {
    let asked = 0;
    const s = await suggestMeal(
      deps([{ name: 'Palt', grams: 300, confidence: 0.8, kind: 'composite' }], {
        decomposer: { decompose: async (r) => ((asked = r.grams), { modelId: 'd', usage, ingredients: [{ name: 'palt', grams: r.grams }] }) },
      }),
      request,
    );
    expect(asked).toBe(expected);
    expect(s.items[0]!.item.grams).toBe(expected);
  });
});

describe('correctedAmount', () => {
  const profile = { modelId: 'v', gramsFactor: 1.12 };
  const cheese: MealItem = { id: 'c', label: 'ost', grams: 100, via: 'manual', loggedAt: 1 };

  it('applies the photo factor, and none to words or a stated amount without history', () => {
    expect(correctedAmount(25, cheese, [], profile, 'photo')).toBe(28);
    expect(correctedAmount(25, cheese, [], profile, 'words')).toBe(25);
    expect(correctedAmount(30, cheese, [], profile, 'stated')).toBe(30);
  });
});
