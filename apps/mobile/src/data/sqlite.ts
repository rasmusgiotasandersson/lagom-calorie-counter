/** AppData over user.db (plus the bundled foods). Platform-free: takes a Db, an id generator and a clock. */

import type { DayCompletion, DayTarget, Food, FoodDatabase, ItemRef, LinkChoice, Locale, LocalDay, LoggedVia, Meal, MealItem, Product, Recipe, WeekAdvice, WeekTarget, WeightEntry } from '@scc/core';
import type { AppData, Settings, StoredWeekReview, UsageEntry } from './contract';
import { BackupError, prepareBackup, replaceUserData, rollbackImage } from './backup';
import type { Db, SqlValue } from './db';
import { loadProducts, upsertProduct } from './products';
import { loadChoices, rememberChoices, saveUserFoods } from './user-foods';

interface MealRow {
  id: string;
  eaten_at: number;
  day: string;
  model_id: string | null;
  text: string | null;
  title: string | null;
  portions: number | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

interface ItemRow {
  id: string;
  meal_id: string;
  label: string;
  grams: number;
  served_grams: number | null;
  unit_kind: 'piece' | 'portion' | null;
  unit_grams: number | null;
  via: LoggedVia;
  logged_at: number;
  food_id: string | null;
  recipe_id: string | null;
  suggested_label: string | null;
  suggested_grams: number | null;
  suggested_confidence: number | null;
  suggested_from: 'photo' | 'words' | 'stated' | null;
}

interface RecipeRow {
  id: string;
  name: string;
  based_on_recipe_id: string | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

interface WeightRow {
  id: string;
  measured_at: number;
  day: string;
  morning: number;
  kg: number;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

interface WeekTargetRow {
  week_start: string;
  daily_kcal: number;
  maintenance: number;
  rate_kg_per_week: number;
}

const CHUNK = 500;
/** Model answers kept in the usage ledger, newest first: enough to look into recent calls without growing for ever. */
export const KEPT_OUTPUTS = 200;

/** In development, each model call is printed to the dev server's log as it is recorded. */
function printCall(e: UsageEntry): void {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return;
  const u = e.usage;
  const cost = u.costUsd !== undefined ? ` $${u.costUsd.toFixed(5)}` : '';
  console.log(`[model] ${e.purpose} ${e.modelId} ${u.ms ?? '?'} ms, ${u.inputTokens} in / ${u.outputTokens} out${cost}${u.callId ? `, ${u.callId}` : ''}\n${u.output ?? ''}`);
}
const marks = (n: number) => Array.from({ length: n }, () => '?').join(',');

function* chunks<T>(xs: readonly T[]): Generator<T[]> {
  for (let i = 0; i < xs.length; i += CHUNK) yield xs.slice(i, i + CHUNK);
}

function toItem(r: ItemRow): MealItem {
  const ref: ItemRef | undefined = r.food_id ? { kind: 'food', foodId: r.food_id } : r.recipe_id ? { kind: 'recipe', recipeId: r.recipe_id } : undefined;
  const suggested =
    r.suggested_label !== null && r.suggested_grams !== null && r.suggested_confidence !== null
      ? { label: r.suggested_label, grams: r.suggested_grams, confidence: r.suggested_confidence, ...(r.suggested_from ? { from: r.suggested_from } : {}) }
      : undefined;
  return {
    id: r.id,
    label: r.label,
    grams: r.grams,
    via: r.via,
    loggedAt: r.logged_at,
    ...(r.served_grams !== null ? { servedGrams: r.served_grams } : {}),
    ...(r.unit_kind && r.unit_grams !== null ? { unit: { kind: r.unit_kind, grams: r.unit_grams } } : {}),
    ...(ref ? { ref } : {}),
    ...(suggested ? { suggested } : {}),
  };
}

function toWeight(r: WeightRow): WeightEntry {
  return {
    id: r.id,
    measuredAt: r.measured_at,
    day: r.day,
    morning: r.morning !== 0,
    kg: r.kg,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    ...(r.deleted_at !== null ? { deletedAt: r.deleted_at } : {}),
  };
}

function toMeal(r: MealRow, items: readonly MealItem[]): Meal {
  return {
    id: r.id,
    eatenAt: r.eaten_at,
    day: r.day,
    items,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    ...(r.model_id !== null ? { modelId: r.model_id } : {}),
    ...(r.text !== null ? { text: r.text } : {}),
    ...(r.title !== null ? { title: r.title } : {}),
    ...(r.portions !== null ? { portions: r.portions } : {}),
    ...(r.deleted_at !== null ? { deletedAt: r.deleted_at } : {}),
  };
}

async function writeRecipes(tx: Db, recipes: readonly Recipe[]): Promise<void> {
  for (const r of recipes) {
    await tx.run(
      `INSERT INTO recipes (id, name, based_on_recipe_id, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, based_on_recipe_id = excluded.based_on_recipe_id,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at`,
      [r.id, r.name, r.basedOnRecipeId ?? null, r.createdAt, r.updatedAt, r.deletedAt ?? null],
    );
    await tx.run('DELETE FROM recipe_ingredients WHERE recipe_id = ?', [r.id]);
    let position = 0;
    for (const ing of r.ingredients) {
      await tx.run('INSERT INTO recipe_ingredients (recipe_id, position, food_id, grams) VALUES (?, ?, ?, ?)', [r.id, position++, ing.foodId, ing.grams]);
    }
  }
}

export class SqlAppData implements AppData {
  constructor(
    private readonly db: Db,
    readonly foods: FoodDatabase,
    private readonly newId: () => string,
    private readonly now: () => number = Date.now,
    /** Opens a database image (a backup to restore) as a Db of its own: expo-sqlite in the app, node:sqlite in tests. */
    private readonly openImage?: (bytes: Uint8Array) => Promise<Db>,
  ) {}

  async backup(): Promise<Uint8Array> {
    return rollbackImage(await this.db.serialize());
  }

  async restoreBackup(image: Uint8Array): Promise<void> {
    if (!this.openImage) throw new Error('This data store cannot open backups.');
    let backup: Db;
    try {
      backup = await this.openImage(rollbackImage(image));
    } catch {
      throw new BackupError('notBackup');
    }
    try {
      await prepareBackup(backup);
      await replaceUserData(this.db, backup);
    } finally {
      await backup.close().catch(() => undefined);
    }
  }

  async remove(ids: readonly string[]): Promise<void> {
    const t = this.now();
    await this.db.transaction(async (tx) => {
      for (const chunk of chunks(ids)) {
        for (const table of ['products', 'recipes'] as const) {
          await tx.run(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id IN (${marks(chunk.length)}) AND deleted_at IS NULL`, [t, t, ...chunk]);
        }
      }
    });
  }

  async removed(): Promise<ReadonlySet<string>> {
    const rows = await this.db.all<{ id: string }>('SELECT id FROM products WHERE deleted_at IS NOT NULL UNION SELECT id FROM recipes WHERE deleted_at IS NOT NULL');
    return new Set(rows.map((r) => r.id));
  }

  async allRecipes(): Promise<readonly Recipe[]> {
    const rows = await this.db.all<{ id: string }>('SELECT id FROM recipes ORDER BY updated_at DESC, id');
    const recipes = await this.getRecipes(rows.map((r) => r.id));
    return rows.flatMap((r) => recipes.get(r.id) ?? []);
  }

  async mealsUsing(ids: readonly string[]): Promise<number> {
    const meals = new Set<string>();
    for (const chunk of chunks(ids)) {
      const m = marks(chunk.length);
      const rows = await this.db.all<{ id: string }>(
        `SELECT DISTINCT m.id AS id FROM meals m JOIN meal_items i ON i.meal_id = m.id WHERE m.deleted_at IS NULL
         AND (i.food_id IN (${m}) OR i.recipe_id IN (${m}) OR i.recipe_id IN (SELECT recipe_id FROM recipe_ingredients WHERE food_id IN (${m})))`,
        [...chunk, ...chunk, ...chunk],
      );
      for (const r of rows) meals.add(r.id);
    }
    return meals.size;
  }

  async products(): Promise<Product[]> {
    return loadProducts(this.db);
  }

  async saveProducts(products: readonly Product[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      for (const p of products) await upsertProduct(tx, p);
    });
  }

  async saveMeal(meal: Meal, newRecipes: readonly Recipe[], products: readonly Product[] = []): Promise<void> {
    await this.db.transaction(async (tx) => {
      // Recipes may point at each other (basedOnRecipeId) in any order within the batch.
      await tx.exec('PRAGMA defer_foreign_keys = ON');
      await writeRecipes(tx, newRecipes);

      for (const p of products) await upsertProduct(tx, p);

      await tx.run(
        `INSERT INTO meals (id, eaten_at, day, model_id, text, title, portions, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET eaten_at = excluded.eaten_at, day = excluded.day, model_id = excluded.model_id, text = excluded.text,
           title = excluded.title, portions = excluded.portions,
           updated_at = excluded.updated_at, deleted_at = excluded.deleted_at`,
        [meal.id, meal.eatenAt, meal.day, meal.modelId ?? null, meal.text ?? null, meal.title ?? null, meal.portions ?? null, meal.createdAt, meal.updatedAt, meal.deletedAt ?? null],
      );
      await tx.run('DELETE FROM meal_items WHERE meal_id = ?', [meal.id]);
      let position = 0;
      for (const it of meal.items) {
        await tx.run(
          `INSERT INTO meal_items (id, meal_id, position, label, grams, served_grams, unit_kind, unit_grams, via, logged_at, food_id, recipe_id, suggested_label, suggested_grams, suggested_confidence, suggested_from)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            it.id,
            meal.id,
            position++,
            it.label,
            it.grams,
            it.servedGrams ?? null,
            it.unit?.kind ?? null,
            it.unit?.grams ?? null,
            it.via,
            it.loggedAt,
            it.ref?.kind === 'food' ? it.ref.foodId : null,
            it.ref?.kind === 'recipe' ? it.ref.recipeId : null,
            it.suggested?.label ?? null,
            it.suggested?.grams ?? null,
            it.suggested?.confidence ?? null,
            it.suggested?.from ?? null,
          ],
        );
      }
    });
  }

  async mealsInDays(from: LocalDay, to: LocalDay): Promise<Meal[]> {
    const rows = await this.db.all<MealRow>(
      'SELECT * FROM meals WHERE day >= ? AND day <= ? AND deleted_at IS NULL ORDER BY eaten_at DESC, created_at DESC, id',
      [from, to],
    );
    return this.withItems(rows);
  }

  async firstDay(): Promise<LocalDay | undefined> {
    const row = await this.db.get<{ day: string | null }>('SELECT MIN(day) AS day FROM meals WHERE deleted_at IS NULL');
    return row?.day ?? undefined;
  }

  async getMeal(id: string): Promise<Meal | undefined> {
    const row = await this.db.get<MealRow>('SELECT * FROM meals WHERE id = ? AND deleted_at IS NULL', [id]);
    return row ? (await this.withItems([row]))[0] : undefined;
  }

  async deleteMeal(id: string): Promise<void> {
    const t = this.now();
    await this.db.run('UPDATE meals SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL', [t, t, id]);
  }

  async restoreMeal(id: string): Promise<void> {
    await this.db.run('UPDATE meals SET deleted_at = NULL, updated_at = ? WHERE id = ?', [this.now(), id]);
  }

  async getRecipes(ids: readonly string[]): Promise<ReadonlyMap<string, Recipe>> {
    const out = new Map<string, Recipe>();
    for (const chunk of chunks([...new Set(ids)])) {
      const rows = await this.db.all<RecipeRow>(`SELECT * FROM recipes WHERE id IN (${marks(chunk.length)})`, chunk);
      const ings = await this.db.all<{ recipe_id: string; food_id: string; grams: number }>(
        `SELECT recipe_id, food_id, grams FROM recipe_ingredients WHERE recipe_id IN (${marks(chunk.length)}) ORDER BY recipe_id, position`,
        chunk,
      );
      for (const r of rows) {
        out.set(r.id, {
          id: r.id,
          name: r.name,
          ingredients: ings.filter((i) => i.recipe_id === r.id).map((i) => ({ foodId: i.food_id, grams: i.grams })),
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          ...(r.based_on_recipe_id !== null ? { basedOnRecipeId: r.based_on_recipe_id } : {}),
          ...(r.deleted_at !== null ? { deletedAt: r.deleted_at } : {}),
        });
      }
    }
    return out;
  }

  async ownRecipe(dishName: string): Promise<Recipe | undefined> {
    // Compared in JavaScript: SQLite folds case only for ASCII. Edited versions are few.
    const rows = await this.db.all<{ id: string; name: string; original: string }>(
      `SELECT r.id AS id, r.name AS name, b.name AS original FROM recipes r JOIN recipes b ON b.id = r.based_on_recipe_id
       WHERE r.deleted_at IS NULL ORDER BY r.updated_at DESC, r.id`,
    );
    const wanted = dishName.trim().toLowerCase();
    const row = rows.find((r) => r.name.trim().toLowerCase() === wanted) ?? rows.find((r) => r.original.trim().toLowerCase() === wanted);
    return row ? (await this.getRecipes([row.id])).get(row.id) : undefined;
  }

  async recentRecipes(limit: number): Promise<readonly Recipe[]> {
    const rows = await this.db.all<{ id: string }>('SELECT id FROM recipes WHERE deleted_at IS NULL ORDER BY updated_at DESC, id LIMIT ?', [limit]);
    const recipes = await this.getRecipes(rows.map((r) => r.id));
    return rows.flatMap((r) => recipes.get(r.id) ?? []);
  }

  async saveRecipes(recipes: readonly Recipe[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.exec('PRAGMA defer_foreign_keys = ON');
      await writeRecipes(tx, recipes);
    });
  }

  async missingProducts(): Promise<readonly string[]> {
    const rows = await this.db.all<{ id: string }>(
      `SELECT food_id AS id FROM (SELECT food_id FROM meal_items UNION SELECT food_id FROM recipe_ingredients)
       WHERE food_id LIKE 'product:%' AND food_id NOT IN (SELECT id FROM products) ORDER BY food_id`,
    );
    return rows.map((r) => r.id);
  }

  async recipeReadTimes(): Promise<readonly number[]> {
    const rows = await this.db.all<{ at: number }>("SELECT at FROM usage_ledger WHERE purpose = 'recipe'");
    return rows.map((r) => r.at);
  }

  async saveFoods(foods: readonly Food[]): Promise<void> {
    await saveUserFoods(this.db, foods, this.now());
  }

  async choices(locale: Locale): Promise<LinkChoice[]> {
    return loadChoices(this.db, locale);
  }

  async rememberChoices(choices: readonly LinkChoice[], locale: Locale): Promise<void> {
    await rememberChoices(this.db, choices, locale, this.now());
  }

  async logUsage(entries: readonly UsageEntry[]): Promise<void> {
    if (entries.length === 0) return;
    await this.db.transaction(async (tx) => {
      for (const e of entries) {
        printCall(e);
        await tx.run(
          'INSERT INTO usage_ledger (id, at, mode, purpose, model_id, input_tokens, output_tokens, cost_usd, ms, call_id, output) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [this.newId(), e.at, e.mode, e.purpose, e.modelId, e.usage.inputTokens, e.usage.outputTokens, e.usage.costUsd ?? null, e.usage.ms ?? null, e.usage.callId ?? null, e.usage.output ?? null],
        );
      }
      // The answers are for looking into recent calls; the newest are enough, and the rows stay for the spend.
      await tx.run(
        `UPDATE usage_ledger SET output = NULL WHERE output IS NOT NULL
           AND id NOT IN (SELECT id FROM usage_ledger WHERE output IS NOT NULL ORDER BY at DESC LIMIT ${KEPT_OUTPUTS})`,
      );
    });
  }

  async completedDays(from: LocalDay, to: LocalDay): Promise<DayCompletion[]> {
    const rows = await this.db.all<{ day: string; completed_at: number }>(
      'SELECT day, completed_at FROM days WHERE day >= ? AND day <= ? AND completed_at IS NOT NULL ORDER BY day',
      [from, to],
    );
    return rows.map((r) => ({ day: r.day, completedAt: r.completed_at }));
  }

  async setDayComplete(day: LocalDay, complete: boolean): Promise<void> {
    const t = this.now();
    // COALESCE keeps the original completion time when an already complete day is marked again.
    await this.db.run(
      `INSERT INTO days (day, completed_at, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(day) DO UPDATE SET completed_at = ${complete ? 'COALESCE(days.completed_at, excluded.completed_at)' : 'NULL'}, updated_at = excluded.updated_at`,
      [day, complete ? t : null, t],
    );
  }

  async saveWeight(e: WeightEntry): Promise<void> {
    await this.db.run(
      `INSERT INTO weight_entries (id, measured_at, day, morning, kg, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET measured_at = excluded.measured_at, day = excluded.day, morning = excluded.morning, kg = excluded.kg,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at`,
      [e.id, e.measuredAt, e.day, e.morning ? 1 : 0, e.kg, e.createdAt, e.updatedAt, e.deletedAt ?? null],
    );
  }

  async deleteWeight(id: string): Promise<void> {
    const t = this.now();
    await this.db.run('UPDATE weight_entries SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL', [t, t, id]);
  }

  async restoreWeight(id: string): Promise<void> {
    await this.db.run('UPDATE weight_entries SET deleted_at = NULL, updated_at = ? WHERE id = ?', [this.now(), id]);
  }

  async weights(): Promise<WeightEntry[]> {
    const rows = await this.db.all<WeightRow>('SELECT * FROM weight_entries WHERE deleted_at IS NULL ORDER BY measured_at, id');
    return rows.map(toWeight);
  }

  async getWeekTarget(weekStart: LocalDay): Promise<WeekTarget | undefined> {
    const r = await this.db.get<WeekTargetRow>('SELECT * FROM week_targets WHERE week_start = ?', [weekStart]);
    return r ? { weekStart: r.week_start, dailyKcal: r.daily_kcal, maintenance: r.maintenance, rateKgPerWeek: r.rate_kg_per_week } : undefined;
  }

  async saveWeekTarget(t: WeekTarget): Promise<void> {
    await this.db.run(
      `INSERT INTO week_targets (week_start, daily_kcal, maintenance, rate_kg_per_week, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(week_start) DO UPDATE SET daily_kcal = excluded.daily_kcal, maintenance = excluded.maintenance,
         rate_kg_per_week = excluded.rate_kg_per_week, updated_at = excluded.updated_at`,
      [t.weekStart, t.dailyKcal, t.maintenance, t.rateKgPerWeek, this.now()],
    );
  }

  async dayTargets(from: LocalDay, to: LocalDay): Promise<Map<LocalDay, number>> {
    const rows = await this.db.all<{ day: string; daily_kcal: number }>('SELECT day, daily_kcal FROM day_targets WHERE day >= ? AND day <= ?', [from, to]);
    return new Map(rows.map((r) => [r.day, r.daily_kcal]));
  }

  async dayNeeds(from: LocalDay, to: LocalDay): Promise<Map<LocalDay, number>> {
    const rows = await this.db.all<{ day: string; maintenance: number }>('SELECT day, maintenance FROM day_targets WHERE day >= ? AND day <= ?', [from, to]);
    return new Map(rows.map((r) => [r.day, r.maintenance]));
  }

  async saveDayTarget(t: DayTarget): Promise<void> {
    await this.db.run(
      `INSERT INTO day_targets (day, daily_kcal, maintenance, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(day) DO UPDATE SET daily_kcal = excluded.daily_kcal, maintenance = excluded.maintenance, updated_at = excluded.updated_at`,
      [t.day, t.dailyKcal, t.maintenance, this.now()],
    );
  }

  async weekReview(weekStart: LocalDay): Promise<StoredWeekReview | undefined> {
    const r = await this.db.get<{ week_start: string; fingerprint: string; advice: string; model_id: string; created_at: number }>('SELECT * FROM week_reviews WHERE week_start = ?', [weekStart]);
    return r ? { weekStart: r.week_start, fingerprint: r.fingerprint, advice: JSON.parse(r.advice) as WeekAdvice, modelId: r.model_id, createdAt: r.created_at } : undefined;
  }

  async saveWeekReview(r: StoredWeekReview): Promise<void> {
    await this.db.run(
      `INSERT INTO week_reviews (week_start, fingerprint, advice, model_id, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(week_start) DO UPDATE SET fingerprint = excluded.fingerprint, advice = excluded.advice,
         model_id = excluded.model_id, created_at = excluded.created_at`,
      [r.weekStart, r.fingerprint, JSON.stringify(r.advice), r.modelId, r.createdAt],
    );
  }

  async getSetting<K extends keyof Settings>(key: K): Promise<Settings[K] | undefined> {
    const row = await this.db.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
    return row ? (JSON.parse(row.value) as Settings[K]) : undefined;
  }

  async setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
    await this.db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [
      key,
      JSON.stringify(value) as SqlValue,
    ]);
  }

  private async withItems(rows: readonly MealRow[]): Promise<Meal[]> {
    const byMeal = new Map<string, MealItem[]>();
    for (const chunk of chunks(rows.map((r) => r.id))) {
      const items = await this.db.all<ItemRow>(`SELECT * FROM meal_items WHERE meal_id IN (${marks(chunk.length)}) ORDER BY meal_id, position`, chunk);
      for (const it of items) {
        const list = byMeal.get(it.meal_id) ?? [];
        list.push(toItem(it));
        byMeal.set(it.meal_id, list);
      }
    }
    return rows.map((r) => toMeal(r, byMeal.get(r.id) ?? []));
  }
}
