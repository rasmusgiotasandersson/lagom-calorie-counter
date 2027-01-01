/**
 * A saved recipe whose ingredients were changed while logging (#88): the change is for this time only, becomes the
 * saved recipe, or is a variant with a name of its own.
 */

import type { MealItem, Recipe } from '@scc/core';
import type { AppData } from '../data';
import { nameKey, replace } from './library';

export interface Changed {
  readonly itemId: string;
  /** The recipe as changed, not yet stored. */
  readonly recipe: Recipe;
  /** The one saved under its name. */
  readonly saved: Recipe;
}

export type Choice = { readonly kind: 'once' } | { readonly kind: 'change' } | { readonly kind: 'variant'; readonly name: string };

/** What the ingredients are, however much of them: two portions of one recipe are the same. */
const mix = (r: Recipe): string => {
  const total = r.ingredients.reduce((s, i) => s + i.grams, 0) || 1;
  return r.ingredients.map((i) => `${i.foodId}:${Math.round((i.grams / total) * 200)}`).sort().join();
};

/** The items whose recipe was changed here (`edited`, by recipe id) and now differs from the saved one of its name. */
export async function changedRecipes(data: AppData, items: readonly MealItem[], recipes: ReadonlyMap<string, Recipe>, edited: ReadonlySet<string>): Promise<Changed[]> {
  const candidates = items.flatMap((i) => {
    const recipe = i.ref?.kind === 'recipe' && edited.has(i.ref.recipeId) ? recipes.get(i.ref.recipeId) : undefined;
    return recipe ? [{ item: i, recipe }] : [];
  });
  if (!candidates.length) return [];
  const [all, removed] = await Promise.all([data.allRecipes(), data.removed()]);
  return candidates.flatMap(({ item, recipe }) => {
    const saved = all.find((r) => !removed.has(r.id) && nameKey(r.name) === nameKey(item.label));
    return saved && mix(saved) !== mix(recipe) ? [{ itemId: item.id, recipe, saved }] : [];
  });
}

/** The recipe to store with the meal for a choice. */
export function chosenRecipe({ recipe, saved }: Changed, choice: Choice): Recipe {
  // A variant is based on itself, so its own name finds it and the saved one's does not.
  return choice.kind === 'variant' ? { ...recipe, name: choice.name, basedOnRecipeId: recipe.id } : { ...recipe, name: saved.name, basedOnRecipeId: saved.id };
}

/** What the choice means for later, to be applied once the meal is stored; the returned function does it. */
export async function afterSaving(data: AppData, { recipe, saved }: Changed, choice: Choice): Promise<() => Promise<void>> {
  if (choice.kind === 'variant') return async () => undefined;
  // Logged once: it leaves the lists, and offering this meal again gives the saved recipe.
  if (choice.kind === 'once') return () => replace(data, [recipe.id], saved.id);
  // Read before the meal is stored, or the new recipe would be among them.
  const [all, removed] = await Promise.all([data.allRecipes(), data.removed()]);
  const live = all.filter((r) => !removed.has(r.id) && r.id !== recipe.id && nameKey(r.name) === nameKey(saved.name)).map((r) => r.id);
  return () => replace(data, live, recipe.id);
}
