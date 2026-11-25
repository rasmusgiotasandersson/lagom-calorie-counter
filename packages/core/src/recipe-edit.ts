/** Changing a dish's ingredients. A recipe is scaled to the item's weight, so editing happens on the scaled amounts. */

import type { Recipe, RecipeIngredient } from './model';

export const ingredientTotal = (list: readonly RecipeIngredient[]): number => list.reduce((s, i) => s + i.grams, 0);

/** The ingredients at the item's weight; as stored when either weight is zero, so clearing a field loses no proportions. */
export function ingredientsAt(recipe: Recipe, grams: number): RecipeIngredient[] {
  const total = ingredientTotal(recipe.ingredients);
  const f = total > 0 && grams > 0 ? grams / total : 1;
  return recipe.ingredients.map((i) => ({ ...i, grams: i.grams * f }));
}

/** The user's version. The first edit makes a new recipe, so earlier meals keep theirs; later ones update it. */
export function withIngredients(recipe: Recipe, ingredients: readonly RecipeIngredient[], title: string, isDraft: boolean, newId: () => string, now: number): Recipe {
  const name = title.trim() || recipe.name;
  if (isDraft) return { ...recipe, name, ingredients, updatedAt: now };
  return { id: newId(), name, ingredients, basedOnRecipeId: recipe.id, createdAt: now, updatedAt: now };
}
