import { describe, expect, it } from 'vitest';
import type { Meal, MealItem, Recipe } from '@scc/core';
import { copyOf, matchingMeals } from '../past-meals';

const item = (label: string, grams = 20, over: Partial<MealItem> = {}): MealItem => ({ id: label, label, grams, via: 'live', loggedAt: 1, ...over });
const meal = (id: string, eatenAt: number, items: MealItem[], over: Partial<Meal> = {}): Meal => ({ id, eatenAt, day: '2026-12-30', createdAt: 1, updatedAt: 1, items, ...over });

describe('earlier meals offered while typing', () => {
  const meals = [
    meal('fika', 1, [item('Kaffe', 300), item('Pepparkaka', 9)]),
    meal('middag', 2, [item('Köttbullar', 150)], { title: 'Julbord', text: 'och en pepparkaka' }),
    meal('gröt', 3, [item('Havregrynsgröt', 250)]),
  ];
  const ids = (query: string, list = meals) => matchingMeals(list, query, 100).map((m) => m.id);

  it('finds part of a word in a food, the words or the name, newest first', () => {
    expect(ids('peppark')).toEqual(['middag', 'fika']);
    expect(ids('KAKA')).toEqual(['middag', 'fika']);
    expect(ids('julb')).toEqual(['middag']);
  });
  it('wants every word and at least three characters', () => {
    expect(ids('kaffe peppar')).toEqual(['fika']);
    expect(ids('en till pepparkaka')).toEqual([]);
    expect(ids('pe')).toEqual([]);
    expect(ids('  , ')).toEqual([]);
  });
  it('gives one row per identical meal, and no deleted, future or empty one', () => {
    const list = [
      meal('old', 1, [item('Kaffe'), item('Bulle')]),
      meal('new', 2, [item('bulle'), item('kaffe')]),
      meal('more', 3, [item('Kaffe', 40), item('Bulle')]),
      meal('gone', 4, [item('Kaffe')], { deletedAt: 5 }),
      meal('later', 200, [item('Kaffe')]),
      meal('empty', 5, [item('Kaffe', 0)]),
    ];
    expect(ids('kaffe', list)).toEqual(['more', 'new']);
  });
  it('copies what was eaten, with fresh ids and a dish of its own', () => {
    const recipe: Recipe = { id: 'r', name: 'Gryta', ingredients: [], createdAt: 1, updatedAt: 1 };
    const suggested = { label: 'Gryta', grams: 300, confidence: 1, from: 'photo' as const };
    let n = 0;
    const copy = copyOf(
      meal('a', 1, [item('Gryta', 200, { servedGrams: 300, suggested, ref: { kind: 'recipe', recipeId: 'r' }, via: 'recall' }), item('Bröd', 30, { via: 'manual' })]),
      new Map([['r', recipe]]), () => `n${++n}`, 50,
    );
    expect(copy.items[0]).toEqual({ id: 'n1', label: 'Gryta', grams: 200, via: 'live', loggedAt: 50, suggested, ref: { kind: 'recipe', recipeId: 'n2' } });
    expect(copy.items[1]).toEqual({ id: 'n3', label: 'Bröd', grams: 30, via: 'manual', loggedAt: 50 });
    expect(copy.recipes).toEqual([{ ...recipe, id: 'n2', createdAt: 50, updatedAt: 50 }]);
  });
});
