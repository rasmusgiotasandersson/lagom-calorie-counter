/**
 * The contract between the app's screens and its storage. Screens use only this; the SQLite implementation lives in
 * sqlite.ts and the key store in secrets.ts. Records are core's types, so screens and core speak the same language.
 */

import type { CarbStyle } from '../features/carbs';
import type { BreadKind, DayCompletion, DayTarget, DayPrefs, Food, FoodDatabase, LinkChoice, Locale, LocalDay, Meal, ModelCall, Product, Profile, Recipe, WeekAdvice, WeekTarget, WeightEntry } from '@scc/core';

export interface UsageEntry extends ModelCall {
  readonly at: number;
  readonly mode: 'byok' | 'hosted';
}

/** JSON settings with a known shape. Read with a default where one exists (DEFAULT_DAY_PREFS). */
export interface Settings {
  locale: string;
  dayPrefs: DayPrefs;
  profile: Profile;
  /** kg/week; unset until the user chooses a goal. */
  goalRate: number;
  /** How carbohydrate is shown; unset means the default for the phone's region. */
  carbs: CarbStyle;
  /** The kind of bread of products and saved dishes, by name, asked once each; {} for what is not bread. */
  breadKinds: Readonly<Record<string, BreadKind>>;
  /** Set once the salt in dishes broken down before 2026-12-30 has been corrected (core's withCorrectedSalt). */
  saltCorrected: boolean;
  /** Saved without being logged (#84): each as the meal it would have been, offered by name and counted nowhere. */
  kept: readonly Meal[];
  /** Products and recipes changed on the library page with past meals kept (#86): old id to the one to use from then on. */
  replaced: Readonly<Record<string, string>>;
}

/** The model's advice on a finished week, with what it was written from. */
export interface StoredWeekReview {
  readonly weekStart: LocalDay;
  /** summaryFingerprint of the week when the advice was written. */
  readonly fingerprint: string;
  readonly advice: WeekAdvice;
  readonly modelId: string;
  readonly createdAt: number;
}

export interface AppData {
  /** Bundled foods (foods.db) and the user's products, searchable by name. */
  readonly foods: FoodDatabase;

  /** Save a meal with any new recipes and products it refers to, in one transaction. Saving an existing id replaces it. */
  saveMeal(meal: Meal, newRecipes: readonly Recipe[], products?: readonly Product[]): Promise<void>;
  /** Replace stored recipes by id, ingredients and all; every meal that uses one follows. */
  saveRecipes(recipes: readonly Recipe[]): Promise<void>;
  /** When a recipe given by the user was read, from the usage log. */
  recipeReadTimes(): Promise<readonly number[]>;
  /** Ids of products that meals or dishes point at but that are not stored. */
  missingProducts(): Promise<readonly string[]>;
  /** Every product the user has logged, latest first. */
  products(): Promise<Product[]>;
  /** Take products and recipes out of lists and search. Meals and dishes that point at them still read them. */
  remove(ids: readonly string[]): Promise<void>;
  /** Ids of the products and recipes taken out. */
  removed(): Promise<ReadonlySet<string>>;
  /** Every recipe, removed ones too, last saved first. */
  allRecipes(): Promise<readonly Recipe[]>;
  /** How many meals hold any of these products or recipes, also as an ingredient. */
  mealsUsing(ids: readonly string[]): Promise<number>;
  /** Replace stored products by id, as `saveMeal` does for the ones a meal refers to. */
  saveProducts(products: readonly Product[]): Promise<void>;
  /** Meals counting toward days from..to inclusive, newest first, excluding soft-deleted ones. */
  mealsInDays(from: LocalDay, to: LocalDay): Promise<Meal[]>;
  /** Earliest day with a meal. Weigh-ins may go further back; they do not start the baseline. */
  firstDay(): Promise<LocalDay | undefined>;
  getMeal(id: string): Promise<Meal | undefined>;
  /** Soft delete (sets deletedAt). */
  deleteMeal(id: string): Promise<void>;
  /** Undo a delete: deleting only marks the meal, so it comes back as it was. */
  restoreMeal(id: string): Promise<void>;

  getRecipes(ids: readonly string[]): Promise<ReadonlyMap<string, Recipe>>;
  /** The user's latest edited version of a dish, by its title or the title the model gave it. */
  ownRecipe(dishName: string): Promise<Recipe | undefined>;
  /** The user's saved recipes, not deleted, newest first by when they were last saved, with their ingredients. */
  recentRecipes(limit: number): Promise<readonly Recipe[]>;

  /**
   * Keep foods made for the user's data (a model's estimates), as soon as they are made: meals and recipes being edited
   * already point at them, and the same name finds them again.
   */
  saveFoods(foods: readonly Food[]): Promise<void>;
  /** The food chosen for each name before, latest first. */
  choices(locale: Locale): Promise<LinkChoice[]>;
  /** Remember foods chosen for names, replacing an earlier choice for the same words. */
  rememberChoices(choices: readonly LinkChoice[], locale: Locale): Promise<void>;

  /** Days marked complete in from..to inclusive. */
  completedDays(from: LocalDay, to: LocalDay): Promise<DayCompletion[]>;
  setDayComplete(day: LocalDay, complete: boolean): Promise<void>;

  /** Saving an existing id replaces it. */
  saveWeight(entry: WeightEntry): Promise<void>;
  /** Soft delete. */
  deleteWeight(id: string): Promise<void>;
  /** Undo a delete. */
  restoreWeight(id: string): Promise<void>;
  /** All weigh-ins, oldest first, excluding soft-deleted ones. */
  weights(): Promise<WeightEntry[]>;

  getWeekTarget(weekStart: LocalDay): Promise<WeekTarget | undefined>;
  /** Replaces the week's target. */
  saveWeekTarget(target: WeekTarget): Promise<void>;

  /** The plain target saved for each day from `from` to `to`, both included; days without one are left out. */
  dayTargets(from: LocalDay, to: LocalDay): Promise<Map<LocalDay, number>>;

  /** The maintenance (energy need) saved with each of those days' targets. */
  dayNeeds(from: LocalDay, to: LocalDay): Promise<Map<LocalDay, number>>;
  /** Replaces the day's target. */
  saveDayTarget(target: DayTarget): Promise<void>;

  weekReview(weekStart: LocalDay): Promise<StoredWeekReview | undefined>;
  /** Replaces the week's review. */
  saveWeekReview(review: StoredWeekReview): Promise<void>;

  logUsage(entries: readonly UsageEntry[]): Promise<void>;

  /** All the user's data (user.db) as one SQLite file: a full backup. The API key and meal photos are not in it. */
  backup(): Promise<Uint8Array>;
  /**
   * Replace all the user's data with a backup's, in one transaction. Throws BackupError when the file is not a backup
   * of this app or is from a newer version; the data is then untouched.
   */
  restoreBackup(image: Uint8Array): Promise<void>;

  getSetting<K extends keyof Settings>(key: K): Promise<Settings[K] | undefined>;
  setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
}

/** The user's own OpenRouter key (BYOK), in the platform's secure storage, never in SQLite. */
export interface Secrets {
  getApiKey(): Promise<string | null>;
  setApiKey(key: string | null): Promise<void>;
}
