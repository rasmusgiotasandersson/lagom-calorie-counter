/**
 * Domain records. Every stored record has a stable string id and timestamps, so sync can be added later without
 * a schema migration (spec: Architecture). Times are epoch milliseconds (UTC).
 */

import type { BreadKind } from './bread';
import type { LocalDay } from './days';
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

/**
 * Data sources for foods. Bundled sources are prefixed into the id, e.g. "lmv:123", so ids survive data updates.
 * "estimate" is a model's own estimate for a name no food fitted (spec: Nutrition model), kept with the user's data.
 */
export type FoodSource = 'lmv' | 'usda' | 'user' | 'product' | 'estimate';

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
  /**
   * More names for the same food, per locale: those of another source's foods judged to repeat it (a USDA twin's
   * "Tomato, paste, canned" for Livsmedelsverket's "Tomato purée conc. canned"). Matching reads them like the name.
   */
  readonly aliases?: Readonly<Record<Locale, readonly string[]>>;
  /**
   * What people call it ("rostbröd" for a white formfranska), written by a model for the bundled database. Searched
   * like its names, but never enough to link without a judgement: unlike a name or alias, several foods may share one.
   */
  readonly everydayNames?: Readonly<Record<Locale, readonly string[]>>;
  /** Set on bread in the bundled database. */
  readonly bread?: BreadKind;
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

/** How an item was logged: from a photo at the time, filled in afterwards in the user's words, or added by hand. */
/**
 * When and how an item was logged: suggested by the model as the meal is logged (from photos, words or both), filled
 * in afterwards for an earlier day, or added by hand. The input channel is not recorded here; see `suggested.from`.
 */
export type LoggedVia = 'live' | 'recall' | 'manual';

export interface MealItem {
  readonly id: string;
  /** Label shown to the user, in the language it was given. */
  readonly label: string;
  /** Eaten. */
  readonly grams: number;
  /** Set once leftovers are logged: what was on the plate. Undoing leftovers sets grams back to this. */
  readonly servedGrams?: number;
  /** What one step of the amount is: one piece (a biscuit, an egg, a package) or one portion (the plate as estimated). Absent on items logged before units: a portion of the logged amount. */
  readonly unit?: { readonly kind: 'piece' | 'portion'; readonly grams: number };
  readonly via: LoggedVia;
  readonly loggedAt: number;
  /** Unresolved until the user or the matcher picks a food or recipe. */
  readonly ref?: ItemRef;
  /** The model's original suggestion, kept to measure how much the user corrects it. */
  readonly suggested?: {
    readonly label: string;
    readonly grams: number;
    readonly confidence: number;
    /** How the model's grams came about; absent on items logged before it was kept. */
    readonly from?: 'photo' | 'words' | 'stated';
  };
}

export interface Meal extends RecordMeta {
  readonly eatenAt: number;
  /** The day it counts toward, decided when logged (spec: When a day starts and ends). */
  readonly day: LocalDay;
  readonly items: readonly MealItem[];
  /** The model that produced the suggestion, if any. */
  readonly modelId?: string;
  /** What the meal as a whole is called, such as a sandwich with its toppings; from the model or the user. */
  readonly title?: string;
  /** How many of the whole meal this is, set with the meal's own stepper; 1 when absent. The items' amounts include it. */
  readonly portions?: number;
  /** The user's own words for the meal as last used for recognition (not the generated corrections); absent when none. */
  readonly text?: string;
}

export interface WeightEntry extends RecordMeta {
  readonly measuredAt: number;
  readonly day: LocalDay;
  /** Weighed before eating or drinking. */
  readonly morning: boolean;
  readonly kg: number;
}

/** The user's statement that everything eaten and drunk on a day is logged. Absent means not complete. */
export interface DayCompletion {
  readonly day: LocalDay;
  readonly completedAt: number;
}

/**
 * A week's goal rate, fixed when the week is first opened, so a changed goal starts with the next week. The target
 * figures are those of the first open; each day's own plain target is a DayTarget.
 */
export interface WeekTarget {
  readonly weekStart: LocalDay;
  readonly dailyKcal: number;
  readonly maintenance: number;
  readonly rateKgPerWeek: number;
}

/** The plain daily target a day was steered by: the calibrated maintenance of that day, less the goal's deficit. */
export interface DayTarget {
  readonly day: LocalDay;
  readonly dailyKcal: number;
  readonly maintenance: number;
}
