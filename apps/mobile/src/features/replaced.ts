/**
 * What an earlier meal or dish is offered as, after changes on the library page: a product or recipe changed with past
 * meals kept has a new id, which everything offered for reuse takes; one that was deleted is not offered. Stored
 * meals are never touched.
 */

import type { Meal, MealItem, Recipe } from '@scc/core';
import type { AppData } from '../data';

export interface Changes {
  readonly replaced: Readonly<Record<string, string>>;
  readonly removed: ReadonlySet<string>;
}

/** A failing read changes nothing. */
export async function loadChanges(data: AppData): Promise<Changes> {
  try {
    const [replaced, removed] = await Promise.all([data.getSetting('replaced'), data.removed()]);
    return { replaced: replaced ?? {}, removed };
  } catch {
    return { replaced: {}, removed: new Set() };
  }
}

const refId = (item: MealItem) => (item.ref?.kind === 'food' ? item.ref.foodId : item.ref?.recipeId);

const currentItem = (item: MealItem, { replaced }: Changes): MealItem => {
  const to = replaced[refId(item) ?? ''];
  if (!to) return item;
  return { ...item, ref: item.ref!.kind === 'food' ? { kind: 'food', foodId: to } : { kind: 'recipe', recipeId: to } };
};

/** Whether the item, as it is now, points at something deleted. */
export const isGone = (item: MealItem, changes: Changes): boolean => changes.removed.has(refId(currentItem(item, changes)) ?? '');

export const currentMeals = (meals: readonly Meal[], changes: Changes): Meal[] => meals.map((m) => ({ ...m, items: m.items.map((i) => currentItem(i, changes)) }));

export const currentRecipe = (recipe: Recipe, { replaced }: Changes): Recipe =>
  recipe.ingredients.some((i) => replaced[i.foodId]) ? { ...recipe, ingredients: recipe.ingredients.map((i) => ({ ...i, foodId: replaced[i.foodId] ?? i.foodId })) } : recipe;
