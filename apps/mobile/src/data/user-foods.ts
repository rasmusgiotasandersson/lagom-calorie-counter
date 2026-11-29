/**
 * Foods kept with the user's data: estimates a model made for names no food fitted (and, later, foods the user adds),
 * and the food chosen for each name, so the same words link to it next time. Platform-free.
 */

import { nameWords, nameMatchScore, pickText, type Food, type FoodMatch, type LinkChoice, type Locale, type NutrientVector } from '@scc/core';
import type { Db } from './db';

interface FoodRow {
  id: string;
  source: Food['source'];
  per100g: string;
}

/** All user foods, or those with the given ids; few enough to read whole. */
export async function loadUserFoods(db: Db, ids?: readonly string[]): Promise<Food[]> {
  if (ids && !ids.length) return [];
  const where = ids ? `AND id IN (${ids.map(() => '?').join(',')})` : '';
  const rows = await db.all<FoodRow>(`SELECT id, source, per100g FROM user_foods WHERE deleted_at IS NULL ${where}`, ids ? [...ids] : []);
  if (!rows.length) return [];
  const names = await db.all<{ food_id: string; locale: string; name: string }>(
    `SELECT food_id, locale, name FROM user_food_names WHERE food_id IN (${rows.map(() => '?').join(',')})`,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({
    id: r.id,
    source: r.source,
    names: Object.fromEntries(names.filter((n) => n.food_id === r.id).map((n) => [n.locale, n.name])),
    per100g: JSON.parse(r.per100g) as NutrientVector,
  }));
}

export async function saveUserFoods(db: Db, foods: readonly Food[], now: number): Promise<void> {
  if (!foods.length) return;
  await db.transaction(async (tx) => {
    for (const f of foods) {
      await tx.run(
        `INSERT INTO user_foods (id, source, per100g, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET source = excluded.source, per100g = excluded.per100g, updated_at = excluded.updated_at, deleted_at = NULL`,
        [f.id, f.source, JSON.stringify(f.per100g), now, now],
      );
      for (const [locale, name] of Object.entries(f.names)) {
        await tx.run('INSERT INTO user_food_names (food_id, locale, name, origin) VALUES (?, ?, ?, ?) ON CONFLICT(food_id, locale) DO UPDATE SET name = excluded.name', [f.id, locale, name, 'source']);
      }
    }
  });
}

/** The latest choice per name wins; an empty label is no name. */
export async function rememberChoices(db: Db, choices: readonly LinkChoice[], locale: Locale, now: number): Promise<void> {
  const keep = choices.filter((c) => nameWords(c.label));
  if (!keep.length) return;
  await db.transaction(async (tx) => {
    for (const c of keep) {
      await tx.run(
        `INSERT INTO food_choices (locale, words, label, food_id, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(locale, words) DO UPDATE SET label = excluded.label, food_id = excluded.food_id, updated_at = excluded.updated_at`,
        [locale, nameWords(c.label), c.label.trim(), c.foodId, now],
      );
    }
  });
}

export async function loadChoices(db: Db, locale: Locale): Promise<LinkChoice[]> {
  const rows = await db.all<{ label: string; food_id: string }>('SELECT label, food_id FROM food_choices WHERE locale = ? ORDER BY updated_at DESC', [locale]);
  return rows.map((r) => ({ label: r.label, foodId: r.food_id }));
}

/** User foods matching a search, scored on their name like products are. */
export function searchUserFoods(foods: readonly Food[], query: string, locale: Locale): FoodMatch[] {
  return foods.flatMap((f) => {
    const name = pickText(f.names, locale);
    const score = name ? nameMatchScore(query, name) : 0;
    return score > 0 ? [{ food: f, score }] : [];
  });
}
