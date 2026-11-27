import { describe, expect, it } from 'vitest';
import type { Meal } from '@scc/core';
import { earlierOf } from '../earlier';

const meal = (id: string, eatenAt: number, labels: string[], over: Partial<Meal> = {}): Meal => ({
  id, eatenAt, day: '2026-11-27', createdAt: 1, updatedAt: 1,
  items: labels.map((label, i) => ({ id: `${id}${i}`, label, grams: label === 'tomt' ? 0 : 20, via: 'photo', loggedAt: 1 })),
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
