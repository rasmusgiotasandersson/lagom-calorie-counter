import { describe, expect, it } from 'vitest';
import { findFoods, type Food, type FoodDatabase } from '../src';

const paste: Food = {
  id: 'lmv:410',
  source: 'lmv',
  names: { en: 'Tomato purée conc. canned' },
  per100g: { ENERC_KCAL: 80 },
  aliases: { en: ['Tomato, paste, canned, without salt added'] },
};
const db: FoodDatabase = {
  search: async () => [{ food: paste, score: 0 }],
  get: async () => paste,
  getMany: async () => new Map([[paste.id, paste]]),
};

describe('aliases', () => {
  it('let a food be found by a name it only has as an alias', async () => {
    const found = await findFoods(db, 'tomato paste', 'en');
    expect(found.map((m) => m.food.id)).toEqual(['lmv:410']);
    expect(found[0]!.score).toBeGreaterThan(0);
  });

  it('score a food higher than its own name alone would', async () => {
    const { aliases: _, ...plain } = paste;
    const bare: FoodDatabase = { ...db, search: async () => [{ food: plain, score: 0 }] };
    const without = (await findFoods(bare, 'tomato paste', 'en'))[0]?.score ?? 0;
    expect((await findFoods(db, 'tomato paste', 'en'))[0]!.score).toBeGreaterThan(without);
  });
});
