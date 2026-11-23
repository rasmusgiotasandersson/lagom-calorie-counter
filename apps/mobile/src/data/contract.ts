/**
 * The contract between the app's screens and its storage. Screens use only this; the SQLite implementation lives in
 * sqlite.ts and the key store in secrets.ts. Records are core's types, so screens and core speak the same language.
 */

import type { FoodDatabase, Meal, ModelCall, Recipe } from '@scc/core';

export interface UsageEntry extends ModelCall {
  readonly at: number;
  readonly mode: 'byok' | 'hosted';
}

export interface AppData {
  /** Bundled foods (foods.db), searchable by name in a locale. */
  readonly foods: FoodDatabase;

  /** Save a meal with any new recipes it refers to, in one transaction. Saving an existing id replaces it. */
  saveMeal(meal: Meal, newRecipes: readonly Recipe[]): Promise<void>;
  /** Meals with eatenAt in [from, to), newest first, excluding soft-deleted ones. */
  mealsBetween(from: number, to: number): Promise<Meal[]>;
  getMeal(id: string): Promise<Meal | undefined>;
  /** Soft delete (sets deletedAt). */
  deleteMeal(id: string): Promise<void>;

  getRecipes(ids: readonly string[]): Promise<ReadonlyMap<string, Recipe>>;

  /** Names of recently and frequently logged items, newest first, for model hints (spec: Context hints). */
  recentItemNames(limit: number): Promise<string[]>;

  logUsage(entries: readonly UsageEntry[]): Promise<void>;

  /** JSON settings, e.g. "locale". */
  getSetting<T>(key: string): Promise<T | undefined>;
  setSetting<T>(key: string, value: T): Promise<void>;
}

/** The user's own OpenRouter key (BYOK), in the platform's secure storage, never in SQLite. */
export interface Secrets {
  getApiKey(): Promise<string | null>;
  setApiKey(key: string | null): Promise<void>;
}
