/** Totals over meals with core's resolver, for the Today screen. Pure; foods and recipes are already loaded. */

import { resolveMeal, type Lookup, type Meal, type NutrientVector, type Recipe } from '@scc/core';

export interface Totals {
  readonly kcal: number;
  readonly protein: number;
  readonly fat: number;
  readonly carbs: number;
  /** Some items are unresolved or lack kcal or macro data, so the figures are lower bounds ("at least"). */
  readonly incomplete: boolean;
}

export const EMPTY_LOOKUP: Lookup = { foods: new Map(), recipes: new Map() };

function toTotals(nutrients: NutrientVector, incomplete: boolean): Totals {
  return {
    kcal: nutrients.ENERC_KCAL ?? 0,
    protein: nutrients.PROT ?? 0,
    fat: nutrients.FAT ?? 0,
    carbs: nutrients.CHO ?? 0,
    incomplete,
  };
}

export function mealTotals(meal: Meal, lookup: Lookup): Totals {
  const r = resolveMeal(meal, lookup);
  const flagged = r.unresolved.length > 0 || (['ENERC_KCAL', 'PROT', 'FAT', 'CHO'] as const).some((id) => r.incomplete.has(id));
  return toTotals(r.nutrients, flagged);
}

export function dayTotals(meals: readonly Meal[], lookup: Lookup): Totals {
  const parts = meals.map((m) => mealTotals(m, lookup));
  const sum = (f: (t: Totals) => number) => parts.reduce((a, t) => a + f(t), 0);
  return {
    kcal: sum((t) => t.kcal),
    protein: sum((t) => t.protein),
    fat: sum((t) => t.fat),
    carbs: sum((t) => t.carbs),
    incomplete: parts.some((t) => t.incomplete),
  };
}

/** Recipe ids and food ids referenced by the meals; recipes' ingredient foods need a second step. */
export const recipeIdsOf = (meals: readonly Meal[]): string[] => [
  ...new Set(meals.flatMap((m) => m.items.flatMap((i) => (i.ref?.kind === 'recipe' ? [i.ref.recipeId] : [])))),
];

export function foodIdsOf(meals: readonly Meal[], recipes: ReadonlyMap<string, Recipe>): string[] {
  const ids = new Set<string>();
  for (const m of meals)
    for (const i of m.items) {
      if (i.ref?.kind === 'food') ids.add(i.ref.foodId);
      else if (i.ref?.kind === 'recipe') for (const ing of recipes.get(i.ref.recipeId)?.ingredients ?? []) ids.add(ing.foodId);
    }
  return [...ids];
}

/** Start and end (exclusive) of the local day containing `at`. */
export function dayRange(at: number): { from: number; to: number } {
  const d = new Date(at);
  const from = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  return { from, to };
}
