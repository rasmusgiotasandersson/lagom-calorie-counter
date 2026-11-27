/** The user's recent meals, for words that refer back to one ("en till skorpa"). */

import { addDays, dayOf, type Earlier, type Meal, type Recipe } from '@scc/core';
import type { AppData } from '../data';

/** A week back, at most this many meals: enough for "the same as on Monday", a few hundred tokens. */
const DAYS = 7;
const MEALS = 12;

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

/** Newest first; the meal being edited is left out, so its own words cannot refer to itself. */
export function earlierOf(meals: readonly Meal[], recipes: ReadonlyMap<string, Recipe>, now: number, exclude?: string): Earlier | undefined {
  const recent = meals
    .filter((m) => m.id !== exclude && m.deletedAt === undefined && m.eatenAt <= now)
    .sort((a, b) => b.eatenAt - a.eatenAt)
    .slice(0, MEALS)
    .map((m) => ({
      when: whenText(m.eatenAt, now),
      items: m.items
        .filter((i) => i.grams > 0 && i.label.trim())
        .map((item) => {
          const recipe = item.ref?.kind === 'recipe' ? recipes.get(item.ref.recipeId) : undefined;
          return recipe ? { item, recipe } : { item };
        }),
    }))
    .filter((m) => m.items.length > 0);
  return recent.length ? { now: nowText(now), meals: recent } : undefined;
}

export async function loadEarlier(data: AppData, now: number, exclude?: string): Promise<Earlier | undefined> {
  // Calendar days are enough for a window; which day a meal counts toward does not matter here.
  const today = dayOf(now, 0);
  const meals = await data.mealsInDays(addDays(today, -DAYS), addDays(today, 1));
  const ids = meals.flatMap((m) => m.items.flatMap((i) => (i.ref?.kind === 'recipe' ? [i.ref.recipeId] : [])));
  return earlierOf(meals, await data.getRecipes(ids), now, exclude);
}
