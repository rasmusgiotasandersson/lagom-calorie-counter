import { describe, expect, it } from 'vitest';
import type { Meal, Recipe } from '@scc/core';
import { earlierOf, loadEarlier, savedOf, usualOf } from '../earlier';

const meal = (id: string, eatenAt: number, labels: string[], over: Partial<Meal> = {}): Meal => ({
  id, eatenAt, day: '2026-11-27', createdAt: 1, updatedAt: 1,
  items: labels.map((label, i) => ({ id: `${id}${i}`, label, grams: label === 'tomt' ? 0 : 20, via: 'live', loggedAt: 1 })),
  ...over,
});

describe('earlier meals', () => {
  const now = new Date(2026, 10, 27, 12, 0).getTime();
  it('lists the newest first, without the meal being edited, deleted ones, future ones or nothing eaten', () => {
    const e = earlierOf(
      [meal('a', now - 3_600_000, ['Skorpa']), meal('b', now - 60_000, ['Kaffe', 'tomt']), meal('c', now - 120_000, ['Edited']), meal('d', now - 1, ['Gone'], { deletedAt: 2 }), meal('e', now + 60_000, ['Later']), meal('f', now - 5, ['tomt'])],
      new Map(), now, 'c',
    )!;
    expect(e.now).toBe('Friday 27 November 2026, 12:00');
    expect(e.meals.map((m) => m.items.map((i) => i.item.label))).toEqual([['Kaffe'], ['Skorpa']]);
    expect(e.meals[1]!.when).toBe('today 11:00');
    expect(earlierOf([meal('y', now - 86_400_000, ['Gröt']), meal('w', now - 2 * 86_400_000, ['Gröt'])], new Map(), now)!.meals.map((m) => m.when)).toEqual(['yesterday 12:00', 'Wednesday 25 November 12:00']);
  });
  it('carries the dish of an item, and gives nothing when there is nothing', () => {
    const r = { id: 'r', name: 'Skorpa', ingredients: [], createdAt: 1, updatedAt: 1 };
    const m = { ...meal('a', now - 1, ['Skorpa']) };
    const withRecipe = { ...m, items: [{ ...m.items[0]!, ref: { kind: 'recipe' as const, recipeId: 'r' } }] };
    expect(earlierOf([withRecipe], new Map([['r', r]]), now)!.meals[0]!.items[0]!.recipe).toBe(r);
    expect(earlierOf([], new Map(), now)).toBeUndefined();
  });
});

describe('what the person usually has', () => {
  const now = new Date(2026, 10, 27, 12, 0).getTime();
  const DAY = 86_400_000;
  const linked = (id: string, label: string, grams: number, foodId = `f:${label}`) => ({ id, label, grams, via: 'live' as const, loggedAt: 1, ref: { kind: 'food' as const, foodId } });
  const m = (id: string, ago: number, items: ReturnType<typeof linked>[], over: Partial<Meal> = {}): Meal => ({ id, eatenAt: now - ago * DAY, day: '2026-11-20', createdAt: 1, updatedAt: 1, items, ...over });

  it('keeps the latest piece unit, so that the typical count can be told', () => {
    const piece = (id: string, grams: number) => ({ ...linked(id, 'Annas Pepparkakor', grams), unit: { kind: 'piece' as const, grams: 9 } });
    const meals = [m('a', 1, [piece('a1', 18)]), m('b', 2, [piece('b1', 27)]), m('c', 3, [piece('c1', 18)])];
    const [u] = usualOf(meals, new Map(), now);
    expect(u!.item).toMatchObject({ grams: 18, unit: { kind: 'piece', grams: 9 } });
  });

  it('groups by label, with the typical amount, the count and the words, most often first', () => {
    const meals = [
      m('a', 1, [linked('a1', 'Annas Pepparkakor', 9), linked('a2', 'Bülow Lakrids', 10)], { text: 'julkalendergodis' }),
      m('b', 2, [linked('b1', ' annas pepparkakor ', 15)], { text: 'pepparkaka' }),
      m('c', 3, [linked('c1', 'Annas Pepparkakor', 12), linked('c2', 'Annas Pepparkakor', 12), linked('c3', 'Bülow Lakrids', 10)], { text: 'julkalendergodis' }),
      m('d', 4, [linked('d1', 'Annas Pepparkakor', 100)]),
      m('e', 5, [linked('e1', 'Ensam', 5)]),
    ];
    const usual = usualOf(meals, new Map(), now);
    expect(usual.map((u) => [u.item.label, u.count, u.item.grams, u.words])).toEqual([
      ['Annas Pepparkakor', 4, 12, ['julkalendergodis', 'pepparkaka']],
      ['Bülow Lakrids', 2, 10, ['julkalendergodis']],
    ]);
  });
  it('skips unlinked, empty, weightless, deleted, future and edited items, keeps the order of a tie, and caps at 50', () => {
    const unlinked = { id: 'u', label: 'Okänt', grams: 5, via: 'live' as const, loggedAt: 1 };
    const meals = [
      m('a', 1, [linked('a1', 'Old', 5), linked('a2', 'New', 5), linked('a3', 'Noll', 0), linked('a4', ' ', 5), unlinked as never]),
      m('b', 2, [linked('b1', 'Old', 5), linked('b2', 'New', 5), linked('b3', 'Noll', 0), linked('b4', ' ', 5), unlinked as never]),
      m('c', 3, [linked('c1', 'Gone', 5)], { deletedAt: 1 }),
      m('d', 4, [linked('d1', 'Gone', 5)]),
      m('f', -1, [linked('f1', 'Gone', 5)]),
      m('g', 5, [linked('g1', 'Edited', 5)]),
      m('h', 6, [linked('h1', 'Edited', 5)]),
    ];
    expect(usualOf(meals, new Map(), now, 'g').map((u) => u.item.label)).toEqual(['Old', 'New']);
    const many = [...Array(2)].map((_, k) => m(`x${k}`, k + 1, [...Array(60)].map((_, i) => linked(`i${k}${i}`, `food ${i}`, 5))));
    expect(usualOf(many, new Map(), now)).toHaveLength(50);
  });
  it('keeps the latest three distinct words, cut to 80 characters, and the dish of a recipe item', () => {
    const r = { id: 'r', name: 'Skorpa', ingredients: [], createdAt: 1, updatedAt: 1 };
    const dish = (id: string) => ({ id, label: 'Skorpa', grams: 30, via: 'live' as const, loggedAt: 1, ref: { kind: 'recipe' as const, recipeId: 'r' } });
    const meals = ['a', 'b', 'a', 'c', 'd'].map((t, k) => ({ ...m(`m${k}`, k + 1, []), items: [dish(`i${k}`)], text: t === 'a' && k === 0 ? 'x'.repeat(100) : t }));
    const [u] = usualOf(meals, new Map([['r', r]]), now);
    expect(u!.recipe).toBe(r);
    expect(u!.words).toEqual(['x'.repeat(80), 'b', 'a']);
  });
  it('puts the words of a recent meal on it', () => {
    const e = earlierOf([m('a', 0.1, [linked('a1', 'Skorpa', 20)], { text: 'skorpa' })], new Map(), now)!;
    expect(e.meals[0]!.text).toBe('skorpa');
  });
  it('reads sixty days, shows only the last week as meals, and gives usual items alone when nothing is recent', async () => {
    const asked: string[] = [];
    const today = '2026-11-27';
    const meals = [
      { ...m('a', 20, [linked('a1', 'Gröt', 200)]), day: '2026-11-07' },
      { ...m('b', 21, [linked('b1', 'Gröt', 200)]), day: '2026-11-06' },
    ];
    const data = { mealsInDays: async (from: string, to: string) => (asked.push(from, to), meals), getRecipes: async () => new Map(), recentRecipes: async () => [] } as never;
    const e = await loadEarlier(data, now);
    expect(asked).toEqual(['2026-09-28', '2026-11-28']);
    expect(e!.meals).toEqual([]);
    expect(e!.usual!.map((u) => u.item.label)).toEqual(['Gröt']);
    const recent = await loadEarlier({ mealsInDays: async () => [{ ...meals[0]!, day: today }, { ...meals[1]!, day: today }], getRecipes: async () => new Map(), recentRecipes: async () => [] } as never, now);
    expect(recent!.meals).toHaveLength(2);
    expect(await loadEarlier({ mealsInDays: async () => [], getRecipes: async () => new Map(), recentRecipes: async () => [] } as never, now)).toBeUndefined();
  });
});

describe('the dishes the person has saved', () => {
  const now = new Date(2026, 10, 27, 12, 0).getTime();
  const rec = (id: string, name: string, over: Partial<Recipe> = {}): Recipe => ({ id, name, ingredients: [{ foodId: 'f1', grams: 100.4 }, { foodId: 'f2', grams: 50 }], createdAt: 1, updatedAt: 7, ...over });

  it('offers one dish per name, the first given winning, as an item pointing at its recipe with the total weight', () => {
    const saved = savedOf([rec('new', 'Julmustfrallor'), rec('old', ' julmustfrallor '), rec('b', 'Gröt')], new Set());
    expect(saved.map((s) => s.item.label)).toEqual(['Julmustfrallor', 'Gröt']);
    expect(saved[0]).toMatchObject({ item: { id: 'saved:new', grams: 150, via: 'manual', loggedAt: 7, ref: { kind: 'recipe', recipeId: 'new' } }, recipe: { id: 'new' } });
  });
  it('leaves out what is already listed, blank names and recipes without ingredients, and caps', () => {
    const recipes = [rec('a', 'Gröt'), rec('b', ' '), rec('c', 'Tom', { ingredients: [] }), rec('d', 'Soppa'), rec('e', 'Pasta')];
    expect(savedOf(recipes, new Set(['gröt'])).map((s) => s.item.label)).toEqual(['Soppa', 'Pasta']);
    expect(savedOf(recipes, new Set(), 2).map((s) => s.item.label)).toEqual(['Gröt', 'Soppa']);
  });
  it('gives an Earlier from saved recipes alone, without those already among the usual items, and survives a failing read', async () => {
    const data = { mealsInDays: async () => [], getRecipes: async () => new Map(), recentRecipes: async () => [rec('a', 'Julmustfrallor')] } as never;
    const e = await loadEarlier(data, now);
    expect(e!.meals).toEqual([]);
    expect(e!.saved!.map((s) => s.item.label)).toEqual(['Julmustfrallor']);
    expect(await loadEarlier({ mealsInDays: async () => [], getRecipes: async () => new Map(), recentRecipes: async () => Promise.reject(new Error('x')) } as never, now)).toBeUndefined();
    const meal = { id: 'm', eatenAt: now - 1000, day: '2026-11-27', createdAt: 1, updatedAt: 1, items: [{ id: 'i', label: 'julmustfrallor', grams: 60, via: 'live' as const, loggedAt: 1 }] } as Meal;
    const withMeal = await loadEarlier({ mealsInDays: async () => [meal], getRecipes: async () => new Map(), recentRecipes: async () => [rec('a', 'Julmustfrallor')] } as never, now);
    // A dish in a recent meal is still offered as saved: for a photo alone the meals are dropped.
    expect(withMeal!.saved!.map((x) => x.item.label)).toEqual(['Julmustfrallor']);
  });
});
