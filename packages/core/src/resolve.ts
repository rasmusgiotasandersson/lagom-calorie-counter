/**
 * Resolving logged items to nutrients. Pure functions over already-loaded foods and recipes, so edits recompute
 * locally with no model call (spec: Core user flow, step 5).
 */

import type { Food, Locale, LocalizedText, Meal, MealItem, Recipe } from './model';
import { scaleTo, sum, type NutrientId, type NutrientVector } from './nutrients';

export interface Lookup {
  readonly foods: ReadonlyMap<string, Food>;
  readonly recipes: ReadonlyMap<string, Recipe>;
}

export interface Resolved {
  readonly nutrients: NutrientVector;
  /** Nutrients summed over only part of the inputs; show them as lower bounds. */
  readonly incomplete: ReadonlySet<NutrientId>;
  /** Items or ingredients whose food or recipe could not be found or is not chosen yet. */
  readonly unresolved: readonly string[];
}

/** Nutrients per 100 g of the finished dish, from its ingredients. */
export function recipePer100g(recipe: Recipe, foods: ReadonlyMap<string, Food>): Resolved {
  const parts: NutrientVector[] = [];
  const unresolved: string[] = [];
  let totalGrams = 0;
  for (const ing of recipe.ingredients) {
    totalGrams += ing.grams;
    const food = foods.get(ing.foodId);
    if (food) parts.push(scaleTo(food.per100g, ing.grams));
    else unresolved.push(ing.foodId);
  }
  const { total, incomplete } = sum(parts);
  return { nutrients: totalGrams > 0 ? scaleTo(total, (100 * 100) / totalGrams) : {}, incomplete, unresolved };
}

export function resolveItem(item: MealItem, lookup: Lookup): Resolved {
  const ref = item.ref;
  if (!ref) return { nutrients: {}, incomplete: new Set(), unresolved: [item.id] };
  if (ref.kind === 'food') {
    const food = lookup.foods.get(ref.foodId);
    if (!food) return { nutrients: {}, incomplete: new Set(), unresolved: [ref.foodId] };
    return { nutrients: scaleTo(food.per100g, item.grams), incomplete: new Set(), unresolved: [] };
  }
  const recipe = lookup.recipes.get(ref.recipeId);
  if (!recipe) return { nutrients: {}, incomplete: new Set(), unresolved: [ref.recipeId] };
  const per100 = recipePer100g(recipe, lookup.foods);
  return { ...per100, nutrients: scaleTo(per100.nutrients, item.grams) };
}

export function resolveMeal(meal: Meal, lookup: Lookup): Resolved {
  const resolved = meal.items.map((i) => resolveItem(i, lookup));
  const { total, incomplete } = sum(resolved.map((r) => r.nutrients));
  for (const r of resolved) for (const id of r.incomplete) incomplete.add(id);
  return { nutrients: total, incomplete, unresolved: resolved.flatMap((r) => r.unresolved) };
}

/** Pick text for `locale`, then its base language ("sv" for "sv-FI"), then each fallback in order. */
export function pickText(text: LocalizedText, locale: Locale, fallbacks: readonly Locale[] = ['en']): string | undefined {
  const base = locale.split('-')[0] ?? locale;
  for (const l of [locale, base, ...fallbacks]) {
    const t = text[l];
    if (t !== undefined) return t;
  }
  return Object.values(text)[0];
}
