/**
 * Domain records. Every stored record has a stable string id and timestamps, so sync can be added later without
 * a schema migration (spec: Architecture). Times are epoch milliseconds (UTC).
 */

import type { NutrientVector } from './nutrients';

/** A BCP 47 language tag such as "sv" or "en". Core logic never assumes a particular one. */
export type Locale = string;

/** Text in several languages, keyed by locale. */
export type LocalizedText = Readonly<Record<Locale, string>>;

/** Where a stored name came from; machine translations stay correctable and distinguishable. */
export type NameOrigin = 'source' | 'machine' | 'user';

export interface RecordMeta {
  readonly id: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  /** Soft delete, so a later sync can propagate deletions. */
  readonly deletedAt?: number;
}

/** Data sources for foods. Bundled sources are prefixed into the id, e.g. "lmv:123", so ids survive data updates. */
export type FoodSource = 'lmv' | 'usda' | 'user';

export interface Food {
  /** `${source}:${sourceId}` for bundled foods; a generated id for user foods. */
  readonly id: string;
  readonly source: FoodSource;
  readonly names: LocalizedText;
  /** Nutrients per 100 g of edible portion. */
  readonly per100g: NutrientVector;
  /** Translation and matching context (spec: Localization). */
  readonly scientificName?: string;
  readonly category?: LocalizedText;
}

export interface RecipeIngredient {
  readonly foodId: string;
  readonly grams: number;
}

/** A composite dish as primitive ingredients. A personal version points at the recipe it was adapted from. */
export interface Recipe extends RecordMeta {
  /** As typed or as returned by the model in the user's language; not translated. */
  readonly name: string;
  readonly ingredients: readonly RecipeIngredient[];
  readonly basedOnRecipeId?: string;
}

/** What one logged item resolves to: a single food, or a recipe scaled to the item's weight. */
export type ItemRef = { readonly kind: 'food'; readonly foodId: string } | { readonly kind: 'recipe'; readonly recipeId: string };

export interface MealItem {
  readonly id: string;
  /** Label shown to the user, in the language it was given. */
  readonly label: string;
  readonly grams: number;
  /** Unresolved until the user or the matcher picks a food or recipe. */
  readonly ref?: ItemRef;
  /** The model's original suggestion, kept to measure how much the user corrects it. */
  readonly suggested?: { readonly label: string; readonly grams: number; readonly confidence: number };
}

export interface Meal extends RecordMeta {
  readonly eatenAt: number;
  readonly items: readonly MealItem[];
  /** The model that produced the suggestion, if any. */
  readonly modelId?: string;
}

export interface WeightEntry extends RecordMeta {
  readonly measuredAt: number;
  readonly kg: number;
}
