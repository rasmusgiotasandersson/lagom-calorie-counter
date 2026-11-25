/**
 * From photo to an editable meal suggestion, through core's interfaces only (spec: Core user flow, steps 2–4).
 *
 * 1. The vision model lists items with grams; the model profile's gram correction is applied (suggestedItems).
 * 2. A primitive item is matched to a food by name. A confident match is linked; otherwise the item is left for the
 *    user to pick from the candidates, rather than silently attaching the wrong nutrients.
 * 3. A composite dish is decomposed into ingredients by a model, each ingredient matched the same way, and saved as
 *    a recipe the user can view and edit. Decompositions run in parallel; one failing leaves only that item
 *    unresolved.
 * Every model call's usage is returned, for the usage ledger.
 */

import { AUTO_MATCH_THRESHOLD, nameMatchScore } from './match';
import type { Locale, MealItem, Recipe } from './model';
import type { FoodDatabase, FoodMatch, RecallModel, RecallRequest, RecipeDecomposer, RecognitionRequest, RecognitionResult, TokenUsage, VisionModel } from './ports';
import { suggestedItems, type ModelProfile } from './suggest';

export interface SuggestDeps {
  readonly vision: VisionModel;
  readonly decomposer: RecipeDecomposer;
  readonly foods: FoodDatabase;
  readonly profile: ModelProfile;
  readonly newId: () => string;
  readonly now: () => number;
}

export interface ModelCall {
  readonly purpose: 'recognize' | 'decompose' | 'recall' | 'leftovers' | 'activity';
  readonly modelId: string;
  readonly usage: TokenUsage;
}

export interface SuggestedItem {
  readonly item: MealItem;
  readonly kind: 'primitive' | 'composite';
  /** Best candidates for the user to choose from when the item is unresolved or to switch to. */
  readonly candidates: readonly FoodMatch[];
}

export interface MealSuggestion {
  readonly items: readonly SuggestedItem[];
  /** New recipes for composite dishes; save them together with the meal. */
  readonly recipes: readonly Recipe[];
  /** Ingredient names from decompositions that matched no food and were left out of their recipe. */
  readonly unmatchedIngredients: readonly string[];
  readonly calls: readonly ModelCall[];
  readonly modelId: string;
}

const CANDIDATES = 5;

/** Search the food database and re-rank with the core matcher, so ranking is the same on every platform. */
export async function findFoods(foods: FoodDatabase, name: string, locale: Locale, limit = CANDIDATES): Promise<FoodMatch[]> {
  const raw = await foods.search(name, locale, 50);
  return raw
    .map((m) => {
      const names = Object.values(m.food.names);
      const own = m.food.names[locale];
      const score = own !== undefined ? nameMatchScore(name, own) : Math.max(0, ...names.map((n) => nameMatchScore(name, n)));
      return { food: m.food, score };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

type ResolveDeps = Omit<SuggestDeps, 'vision'>;

export async function suggestMeal(deps: SuggestDeps, request: RecognitionRequest): Promise<MealSuggestion> {
  return resolveSuggestion(deps, await deps.vision.recognize(request), request.locale, 'recognize', request.note);
}

/** The same suggestion from the user's own words (spec: Day completion, filling gaps). */
export async function suggestFromRecall(deps: ResolveDeps & { readonly recall: RecallModel }, request: RecallRequest): Promise<MealSuggestion> {
  return resolveSuggestion(deps, await deps.recall.recall(request), request.locale, 'recall', request.text);
}

async function resolveSuggestion(deps: ResolveDeps, recognition: RecognitionResult, locale: Locale, purpose: 'recognize' | 'recall', userText?: string): Promise<MealSuggestion> {
  const note = userText?.trim();
  const calls: ModelCall[] = [{ purpose, modelId: recognition.modelId, usage: recognition.usage }];
  const base = suggestedItems(recognition, deps.profile, deps.newId, { via: purpose === 'recall' ? 'recall' : 'photo', at: deps.now() });
  const recipes: Recipe[] = [];
  const unmatchedIngredients: string[] = [];

  const items = await Promise.all(
    base.map(async (item, i): Promise<SuggestedItem> => {
      const kind = recognition.items[i]!.kind;
      const candidates = await findFoods(deps.foods, item.label, locale);
      if (kind === 'primitive') {
        const top = candidates[0];
        const linked = top && top.score >= AUTO_MATCH_THRESHOLD ? { ...item, ref: { kind: 'food' as const, foodId: top.food.id } } : item;
        return { item: linked, kind, candidates };
      }
      try {
        const d = await deps.decomposer.decompose({ dishName: item.label, grams: item.grams, locale, ...(note ? { note } : {}) });
        calls.push({ purpose: 'decompose', modelId: d.modelId, usage: d.usage });
        const ingredients: { foodId: string; grams: number }[] = [];
        for (const ing of d.ingredients) {
          const top = (await findFoods(deps.foods, ing.name, locale, 1))[0];
          if (top && top.score >= AUTO_MATCH_THRESHOLD) ingredients.push({ foodId: top.food.id, grams: ing.grams });
          else unmatchedIngredients.push(ing.name);
        }
        if (ingredients.length === 0) return { item, kind, candidates };
        const t = deps.now();
        const recipe: Recipe = { id: deps.newId(), name: item.label, ingredients, createdAt: t, updatedAt: t };
        recipes.push(recipe);
        return { item: { ...item, ref: { kind: 'recipe', recipeId: recipe.id } }, kind, candidates };
      } catch {
        return { item, kind, candidates }; // decomposition failed: the user can pick a food or retry
      }
    }),
  );

  return { items, recipes, unmatchedIngredients, calls, modelId: recognition.modelId };
}
