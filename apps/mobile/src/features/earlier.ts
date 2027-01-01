/**
 * What the model may read the person's words and photos against: their recent meals, for words that refer back to
 * one ("en till skorpa"), and what they usually have, for what their words and photos usually mean.
 */

import { addDays, dayOf, type Earlier, type EarlierItem, type Meal, type Recipe, type UsualItem } from '@scc/core';
import type { AppData } from '../data';
import { currentMeals, currentRecipe, isGone, loadChanges } from './replaced';

/** A week back, at most this many meals: enough for "the same as on Monday", a few hundred tokens. */
const DAYS = 7;
const MEALS = 12;
/** What is usual is read over this many days, so that a habit from a few weeks back still counts. */
export const USUAL_DAYS = 60;
const USUAL_ITEMS = 50;
/** The typical amount is the median of this many latest instances. */
const TYPICAL_OF = 5;
const WORDS = 3;
const WORDS_LENGTH = 80;
/** Saved dishes offered: names and weights only, a few hundred tokens. */
const SAVED_DISHES = 40;
const SAVED_READ = 100;

const pad = (n: number) => String(n).padStart(2, '0');
// In English whatever the app's language: the prompt is English, and these words need no working out.
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const date = (d: Date) => `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Now, as the model reads it: "Friday 27 November 2026, 15:30". */
export const nowText = (at: number): string => { const d = new Date(at); return `${date(d)} ${d.getFullYear()}, ${clock(d)}`; };

/** When a meal was eaten, relative to now: "today 08:05", "yesterday 12:00", "Wednesday 25 November 12:00". */
export function whenText(at: number, now: number): string {
  const d = new Date(at);
  const days = Math.round((midnight(new Date(now)) - midnight(d)) / 86_400_000);
  return `${days === 0 ? 'today' : days === 1 ? 'yesterday' : date(d)} ${clock(d)}`;
}

const kept = (m: Meal, now: number, exclude?: string) => m.id !== exclude && m.deletedAt === undefined && m.eatenAt <= now;
const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2;
};
const entry = (item: Meal['items'][number], recipes: ReadonlyMap<string, Recipe>): EarlierItem => {
  const recipe = item.ref?.kind === 'recipe' ? recipes.get(item.ref.recipeId) : undefined;
  return recipe ? { item, recipe } : { item };
};

/** Newest first; the meal being edited is left out, so its own words cannot refer to itself. */
export function earlierOf(meals: readonly Meal[], recipes: ReadonlyMap<string, Recipe>, now: number, exclude?: string): Earlier | undefined {
  const recent = meals
    .filter((m) => kept(m, now, exclude))
    .sort((a, b) => b.eatenAt - a.eatenAt)
    .slice(0, MEALS)
    .map((m) => ({
      when: whenText(m.eatenAt, now),
      ...(m.text ? { text: m.text } : {}),
      items: m.items.filter((i) => i.grams > 0 && i.label.trim()).map((item) => entry(item, recipes)),
    }))
    .filter((m) => m.items.length > 0);
  return recent.length ? { now: nowText(now), meals: recent } : undefined;
}

/**
 * What the person has in at least two meals, most often first: grouped by label, with the typical amount, how often,
 * and the words they wrote for the meals it was in. Only linked items count, since only those can be copied. The meal
 * being edited is left out.
 */
export function usualOf(meals: readonly Meal[], recipes: ReadonlyMap<string, Recipe>, now: number, exclude?: string): UsualItem[] {
  const groups = new Map<string, { at: number; item: Meal['items'][number]; grams: number[]; meals: number; words: string[] }>();
  for (const m of [...meals].filter((m) => kept(m, now, exclude)).sort((a, b) => b.eatenAt - a.eatenAt)) {
    const seen = new Set<string>();
    for (const item of m.items) {
      const key = item.label.trim().toLowerCase();
      if (!key || !(item.grams > 0) || !item.ref) continue;
      const g = groups.get(key) ?? { at: m.eatenAt, item, grams: [], meals: 0, words: [] };
      groups.set(key, g);
      if (g.grams.length < TYPICAL_OF) g.grams.push(item.grams);
      if (seen.has(key)) continue;
      seen.add(key);
      g.meals++;
      const text = m.text?.trim().slice(0, WORDS_LENGTH);
      if (text && !g.words.includes(text) && g.words.length < WORDS) g.words.push(text);
    }
  }
  return [...groups.values()]
    .filter((g) => g.meals >= 2)
    .sort((a, b) => b.meals - a.meals || b.at - a.at)
    .slice(0, USUAL_ITEMS)
    .map((g) => ({ ...entry({ ...g.item, grams: Math.round(median(g.grams)) }, recipes), count: g.meals, words: g.words }));
}

/**
 * The dishes the person has saved as recipes, given newest first: one per name (the newest version), leaving out
 * those already offered from meals or usual items (`listed`, lower-cased labels), and recipes with no name or no
 * ingredients. Each is an item pointing at its recipe, its amount the recipe's total weight.
 */
export function savedOf(recipes: readonly Recipe[], listed: ReadonlySet<string>, cap = SAVED_DISHES): EarlierItem[] {
  const seen = new Set(listed);
  const out: EarlierItem[] = [];
  for (const recipe of recipes) {
    const key = recipe.name.trim().toLowerCase();
    if (out.length >= cap) break;
    if (!key || seen.has(key) || recipe.ingredients.length === 0) continue;
    seen.add(key);
    const grams = Math.round(recipe.ingredients.reduce((sum, i) => sum + i.grams, 0));
    out.push({ item: { id: `saved:${recipe.id}`, label: recipe.name, grams, via: 'manual', loggedAt: recipe.updatedAt, ref: { kind: 'recipe', recipeId: recipe.id } }, recipe });
  }
  return out;
}

export async function loadEarlier(data: AppData, now: number, exclude?: string): Promise<Earlier | undefined> {
  // Calendar days are enough for a window; which day a meal counts toward does not matter here.
  const today = dayOf(now, 0);
  const changes = await loadChanges(data);
  const stored = await data.mealsInDays(addDays(today, -USUAL_DAYS), addDays(today, 1));
  const meals = currentMeals(stored.map((m) => ({ ...m, items: m.items.filter((i) => !isGone(i, changes)) })), changes);
  const ids = [...new Set(meals.flatMap((m) => m.items.flatMap((i) => (i.ref?.kind === 'recipe' ? [i.ref.recipeId] : []))))];
  const recipes = new Map([...(await data.getRecipes(ids))].map(([id, r]) => [id, currentRecipe(r, changes)]));
  const recent = earlierOf(
    meals.filter((m) => m.day >= addDays(today, -DAYS)),
    recipes,
    now,
    exclude,
  );
  const usual = usualOf(meals, recipes, now, exclude);
  // Only the usual items are left out: the recent meals are dropped again for a photo alone, and a dish made this week must still be offered then.
  const listed = new Set(usual.map((e) => e.item.label.trim().toLowerCase()));
  // A failing read just leaves the saved dishes out.
  const saved = savedOf((await data.recentRecipes(SAVED_READ).catch(() => [])).map((r) => currentRecipe(r, changes)), listed);
  if (!recent && usual.length === 0 && saved.length === 0) return undefined;
  return { now: nowText(now), meals: recent?.meals ?? [], ...(usual.length ? { usual } : {}), ...(saved.length ? { saved } : {}) };
}
