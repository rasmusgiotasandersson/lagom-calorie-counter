/**
 * Earlier meals offered while the words of a new one are typed, so that one can be logged again with no model call.
 * Plain search that only fetches candidates: the person judges whether a row is the meal, by tapping it or not.
 */

import type { Meal, MealItem, Recipe } from '@scc/core';

/** Shorter than this, nearly everything matches. */
const MIN_QUERY = 3;

/** Meals eaten in the same foods and amounts are one row. */
const sameAs = (m: Meal): string => m.items.map((i) => `${i.label.trim().toLowerCase()}|${i.grams}`).sort().join('\n');

/**
 * The meals that hold every typed word, also as part of a word, in their words, their name or the name of a food in
 * them. Newest first, one per identical meal.
 */
export function matchingMeals(meals: readonly Meal[], query: string, now: number): Meal[] {
  const typed = query.toLowerCase().split(/[^\p{L}\p{N}%]+/u).filter(Boolean);
  if (typed.join(' ').length < MIN_QUERY) return [];
  const seen = new Set<string>();
  return meals
    .filter((m) => m.deletedAt === undefined && m.eatenAt <= now)
    .sort((a, b) => b.eatenAt - a.eatenAt)
    .map((m) => ({ ...m, items: m.items.filter((i) => i.grams > 0 && i.label.trim()) }))
    .filter((m) => {
      if (!m.items.length) return false;
      const text = [m.text, m.title, ...m.items.map((i) => i.label)].join('\n').toLowerCase();
      if (!typed.every((w) => text.includes(w))) return false;
      const key = sameAs(m);
      return !seen.has(key) && !!seen.add(key);
    });
}

export interface Copy {
  readonly items: readonly MealItem[];
  /** The copies' dishes, each their own, so that editing one meal never changes another. */
  readonly recipes: readonly Recipe[];
}

/**
 * The items of an earlier meal as eaten now: what was eaten of each, without what was served. What the model suggested
 * stays with an item, as it says where the amount came from. The new meal has no model, so the app does not learn from
 * the same correction twice.
 */
export function copyOf(meal: Meal, recipes: ReadonlyMap<string, Recipe>, newId: () => string, now: number): Copy {
  const made: Recipe[] = [];
  const items = meal.items.map((item): MealItem => {
    const { servedGrams: _, ...rest } = item;
    const copy: MealItem = { ...rest, id: newId(), loggedAt: now, via: item.via === 'manual' ? 'manual' : 'live' };
    const recipe = item.ref?.kind === 'recipe' ? recipes.get(item.ref.recipeId) : undefined;
    if (!recipe) return copy;
    const own: Recipe = { ...recipe, id: newId(), createdAt: now, updatedAt: now };
    made.push(own);
    return { ...copy, ref: { kind: 'recipe', recipeId: own.id } };
  });
  return { items, recipes: made };
}
