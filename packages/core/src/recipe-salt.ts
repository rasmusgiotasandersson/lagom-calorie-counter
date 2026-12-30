/**
 * Correcting the salt in dishes broken down before the instructions said how to give it: some hold several times what
 * food holds ("salt and spices" counted as all salt). Each such dish is broken down again, the way a new one is, and
 * its salt lowered to the new share. Nothing else in it changes, so its calories stand, and salt is never raised.
 */

import type { Food, Locale, Recipe } from './model';
import { suggestMeal, type ModelCall, type SuggestDeps } from './suggest-meal';

/** Dishes with no more added salt than this are left as they are, without a model call. */
export const SALT_WORTH_CHECKING = 0.01;
/** A food with this much salt per 100 g is salt, under whatever name. */
const IS_SALT = 50;

const isSalt = (food: Food | undefined): boolean => (food?.per100g.NACL ?? 0) >= IS_SALT;

/** Grams of salt as an ingredient, and of everything else. */
function split(recipe: Recipe, foods: ReadonlyMap<string, Food>): { salt: number; rest: number } {
  let salt = 0;
  let rest = 0;
  for (const i of recipe.ingredients) isSalt(foods.get(i.foodId)) ? (salt += i.grams) : (rest += i.grams);
  return { salt, rest };
}

export type SaltDeps = Pick<SuggestDeps, 'decomposer' | 'linker' | 'estimator' | 'foods' | 'profile' | 'newId' | 'now'>;

/**
 * The dish with its salt corrected, or `recipe` undefined when it stays as it is. An edited dish (one based on another)
 * holds the person's own amounts and is never touched. Throws when the dish could not be broken down, to be tried again.
 */
export async function withCorrectedSalt(deps: SaltDeps, recipe: Recipe, locale: Locale): Promise<{ recipe?: Recipe; calls: readonly ModelCall[] }> {
  if (recipe.basedOnRecipeId !== undefined) return { calls: [] };
  const known = await deps.foods.getMany(recipe.ingredients.map((i) => i.foodId));
  const old = split(recipe, known);
  if (!(old.salt > SALT_WORTH_CHECKING * (old.salt + old.rest))) return { calls: [] };

  // The dish by its name and weight, through the same breakdown and linking as a new meal.
  const grams = Math.round(old.salt + old.rest);
  const vision = {
    modelId: deps.profile.modelId,
    recognize: async () => ({ items: [{ name: recipe.name, grams, confidence: 1, kind: 'composite' as const }], modelId: '', usage: { inputTokens: 0, outputTokens: 0 } }),
  };
  const again = await suggestMeal({ ...deps, vision }, { locale, image: { base64: '', mimeType: 'image/jpeg' }, hints: [] });
  const calls = again.calls.filter((c) => c.modelId !== '');
  const fresh = again.recipes[0];
  if (!fresh) throw new Error(`No breakdown of ${recipe.name}`);

  const foods = new Map([...(await deps.foods.getMany(fresh.ingredients.map((i) => i.foodId))), ...again.foods.map((f) => [f.id, f] as const)]);
  const now = split(fresh, foods);
  const share = now.salt / (now.salt + now.rest);
  const salt = (share * old.rest) / (1 - share);
  if (!(salt < old.salt)) return { calls };
  const ingredients = recipe.ingredients.flatMap((i) => (!isSalt(known.get(i.foodId)) ? [i] : salt > 0 ? [{ ...i, grams: Math.round(((i.grams * salt) / old.salt) * 100) / 100 }] : []));
  return { recipe: { ...recipe, ingredients, updatedAt: deps.now() }, calls };
}
