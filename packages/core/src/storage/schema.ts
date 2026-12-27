/**
 * SQLite schemas, as plain SQL so they stay platform-independent: the app runs them through expo-sqlite, and
 * tools and tests can run them through any SQLite.
 *
 * Two databases:
 * - foods.db is built offline by the food-import tool and bundled with the app. It is read-only on the device and
 *   replaced wholesale when the food data is updated, so updates never touch user data.
 * - user.db holds everything the user creates. It refers to bundled foods by their stable ids ("lmv:123"), which
 *   is why food ids carry their source rather than a row number.
 *
 * Each schema is a list of migrations; a migration's index + 1 is the version stored in PRAGMA user_version.
 * Never edit a released migration: append a new one.
 */

/** Nutrient values are stored as one JSON object per food, keyed by NutrientId; a missing key means unknown. */
export const FOODS_MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE foods (
    id TEXT PRIMARY KEY,              -- "lmv:123", "usda:456"
    source TEXT NOT NULL,             -- FoodSource
    scientific_name TEXT,
    per100g TEXT NOT NULL,            -- JSON NutrientVector, per 100 g edible portion
    waste_percent REAL                -- inedible share as bought (peel, bone), when the source gives it
  );

  -- One row per food and language. Context fields travel with the name so translation and matching can use them.
  CREATE TABLE food_names (
    food_id TEXT NOT NULL REFERENCES foods(id),
    locale TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT,
    origin TEXT NOT NULL,             -- NameOrigin: source | machine
    PRIMARY KEY (food_id, locale)
  );
  CREATE INDEX food_names_lookup ON food_names (locale, name COLLATE NOCASE);

  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);  -- data version, source attributions
  `,
  `
  -- A gap-filling food that repeats a primary-source food (USDA "Morot, rå", Livsmedelsverket "Morot"): kept so meals
  -- that linked it keep their values, left out of search so each food is offered once, with the primary source's values.
  ALTER TABLE foods ADD COLUMN twin_of TEXT REFERENCES foods(id);
  `,
  `
  -- What a model said of each food, once (tools/food-import): a bread's kind, and everyday names to find foods by.
  ALTER TABLE foods ADD COLUMN bread TEXT;             -- JSON BreadKind, NULL for what is not bread
  CREATE TABLE food_everyday_names (
    food_id TEXT NOT NULL REFERENCES foods(id),
    locale TEXT NOT NULL,
    name TEXT NOT NULL,
    PRIMARY KEY (food_id, locale, name)
  );
  `,
];

export const USER_MIGRATIONS: readonly string[] = [
  `
  -- Foods the user adds; same shape as bundled foods, id has source "user".
  CREATE TABLE user_foods (
    id TEXT PRIMARY KEY,
    per100g TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE TABLE user_food_names (
    food_id TEXT NOT NULL REFERENCES user_foods(id),
    locale TEXT NOT NULL,
    name TEXT NOT NULL,
    origin TEXT NOT NULL,             -- user | machine
    PRIMARY KEY (food_id, locale)
  );

  -- Corrections to bundled food names (spec: machine translations are corrected over time).
  CREATE TABLE food_name_overrides (
    food_id TEXT NOT NULL,
    locale TEXT NOT NULL,
    name TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (food_id, locale)
  );

  CREATE TABLE recipes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    based_on_recipe_id TEXT REFERENCES recipes(id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE TABLE recipe_ingredients (
    recipe_id TEXT NOT NULL REFERENCES recipes(id),
    position INTEGER NOT NULL,
    food_id TEXT NOT NULL,            -- bundled or user food id; no FK across databases
    grams REAL NOT NULL,
    PRIMARY KEY (recipe_id, position)
  );

  CREATE TABLE meals (
    id TEXT PRIMARY KEY,
    eaten_at INTEGER NOT NULL,
    model_id TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX meals_eaten_at ON meals (eaten_at);
  CREATE TABLE meal_items (
    id TEXT PRIMARY KEY,
    meal_id TEXT NOT NULL REFERENCES meals(id),
    position INTEGER NOT NULL,
    label TEXT NOT NULL,
    grams REAL NOT NULL,
    food_id TEXT,                     -- at most one of food_id and recipe_id is set
    recipe_id TEXT REFERENCES recipes(id),
    suggested_label TEXT,
    suggested_grams REAL,
    suggested_confidence REAL,
    CHECK (food_id IS NULL OR recipe_id IS NULL)
  );

  CREATE TABLE weight_entries (
    id TEXT PRIMARY KEY,
    measured_at INTEGER NOT NULL,
    kg REAL NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX weight_entries_measured_at ON weight_entries (measured_at);

  -- Every model call (spec: Monetization readiness).
  CREATE TABLE usage_ledger (
    id TEXT PRIMARY KEY,
    at INTEGER NOT NULL,
    mode TEXT NOT NULL,               -- byok | hosted
    purpose TEXT NOT NULL,            -- ModelCall purpose: recognize | decompose | recall | leftovers | activity | label | link | estimate | review
    model_id TEXT NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    cost_usd REAL
  );

  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);  -- JSON values, e.g. locale
  `,
  `
  -- The day a meal counts toward. Existing meals get theirs from the default 04:00 switch.
  ALTER TABLE meals ADD COLUMN day TEXT NOT NULL DEFAULT '';
  UPDATE meals SET day = strftime('%Y-%m-%d', eaten_at / 1000, 'unixepoch', 'localtime', '-4 hours');
  CREATE INDEX meals_day ON meals (day);

  ALTER TABLE meal_items ADD COLUMN served_grams REAL;             -- set once leftovers are logged; grams is what was eaten
  ALTER TABLE meal_items ADD COLUMN via TEXT NOT NULL DEFAULT 'photo';  -- photo | recall | manual
  ALTER TABLE meal_items ADD COLUMN logged_at INTEGER NOT NULL DEFAULT 0;
  UPDATE meal_items SET logged_at = (SELECT created_at FROM meals WHERE meals.id = meal_items.meal_id);

  ALTER TABLE weight_entries ADD COLUMN day TEXT NOT NULL DEFAULT '';
  ALTER TABLE weight_entries ADD COLUMN morning INTEGER NOT NULL DEFAULT 1;  -- before eating
  UPDATE weight_entries SET day = strftime('%Y-%m-%d', measured_at / 1000, 'unixepoch', 'localtime', '-4 hours');

  -- Days marked complete; a missing row or a null completed_at means not complete.
  CREATE TABLE days (day TEXT PRIMARY KEY, completed_at INTEGER, updated_at INTEGER NOT NULL);

  CREATE TABLE week_targets (
    week_start TEXT PRIMARY KEY,
    daily_kcal REAL NOT NULL,
    maintenance REAL NOT NULL,
    rate_kg_per_week REAL NOT NULL,
    updated_at INTEGER NOT NULL
  );
  `,
  `
  -- Packaged goods the user has logged: their own copy, so old meals never change and the product is found offline.
  CREATE TABLE products (
    id TEXT PRIMARY KEY,              -- "product:<barcode>" or "product:<generated>"
    name TEXT NOT NULL,
    brand TEXT,
    barcode TEXT,
    basis TEXT NOT NULL,              -- g | ml: what per100g and amounts are measured in
    package_amount REAL,
    per100g TEXT NOT NULL,            -- JSON NutrientVector
    source TEXT NOT NULL,             -- off | label
    aliases TEXT NOT NULL,            -- JSON array of names the model has used for it
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  `,
  `
  ALTER TABLE products ADD COLUMN ingredients TEXT;  -- the printed ingredient list, when photographed
  `,
  `
  -- A user food is the user's own or a model's estimate for a name no food fitted (FoodSource user | estimate).
  ALTER TABLE user_foods ADD COLUMN source TEXT NOT NULL DEFAULT 'user';

  -- The food chosen for a name, so the same words link to it next time (spec: remembering corrections). Keyed by the
  -- name's words in any order, so one name has one choice: the latest.
  CREATE TABLE food_choices (
    locale TEXT NOT NULL,
    words TEXT NOT NULL,
    label TEXT NOT NULL,              -- the name as it was given
    food_id TEXT NOT NULL,            -- bundled, user or estimated food
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (locale, words)
  );
  `,
  `
  -- Photos and words on an equal footing: via says when an item was logged, no longer through which input.
  UPDATE meal_items SET via = 'live' WHERE via = 'photo';    -- live | recall | manual
  ALTER TABLE meal_items ADD COLUMN suggested_from TEXT;      -- photo | words | stated: how the model's grams came about
  `,
  `
  -- Typed meals were marked as filled in afterwards even when logged the day they were eaten. Afterwards means a day
  -- that had passed, so an item logged on its meal's own day (same 04:00 day switch as above) was logged live.
  UPDATE meal_items SET via = 'live'
  WHERE via = 'recall' AND logged_at > 0
    AND strftime('%Y-%m-%d', logged_at / 1000, 'unixepoch', 'localtime', '-4 hours') = (SELECT day FROM meals WHERE meals.id = meal_items.meal_id);
  `,
  `
  -- Everything logged before 2026-12-01 was logged the day it was eaten (the owner's word): the remaining afterwards marks
  -- came from the old rule that every typed meal was filled in afterwards.
  UPDATE meal_items SET via = 'live' WHERE via = 'recall';
  `,
  `
  -- What each model call took and returned, to look into a slow or wrong answer. Only the newest answers are kept.
  ALTER TABLE usage_ledger ADD COLUMN ms INTEGER;        -- request to answer
  ALTER TABLE usage_ledger ADD COLUMN call_id TEXT;      -- the provider's id for the call (OpenRouter generation id)
  ALTER TABLE usage_ledger ADD COLUMN output TEXT;       -- the model's answer as it came
  `,
  `
  -- The model's advice on a finished week, kept so it is written once. The fingerprint is what the advice was written
  -- from, to tell when the week has changed since.
  CREATE TABLE week_reviews (
    week_start TEXT PRIMARY KEY,
    fingerprint TEXT NOT NULL,
    advice TEXT NOT NULL,             -- JSON WeekAdvice
    model_id TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  `,
  `
  -- The user's own words for the meal, as last used for recognition: what they mean by them, learned from what they logged.
  ALTER TABLE meals ADD COLUMN text TEXT;
  `,
  `
  -- What one step of an item's amount is: one piece or one portion, with its grams. Null on items logged before units.
  ALTER TABLE meal_items ADD COLUMN unit_kind TEXT;   -- piece | portion
  ALTER TABLE meal_items ADD COLUMN unit_grams REAL;
  `,
  `
  -- Weight of one piece (biscuit, slice) of a product, as printed or as the user set it. Null when unknown.
  ALTER TABLE products ADD COLUMN piece_grams REAL;
  `,
  `
  -- The plain daily target each day was steered by, saved on the day (last write of the day wins). A past day is judged
  -- by its own target. Days before this table have no row and fall back to the day's current target.
  CREATE TABLE day_targets (
    day TEXT PRIMARY KEY,
    daily_kcal REAL NOT NULL,
    maintenance REAL NOT NULL,
    updated_at INTEGER NOT NULL
  );
  `,
  `
  -- One serving of a product as the source or label states it, in the product's basis units. Null when unknown.
  ALTER TABLE products ADD COLUMN serving_amount REAL;
  `,
  `
  -- Nutrients of a product that a model estimated because the label did not state them (JSON array of ids). Null until
  -- the product has been completed; '[]' when nothing was missing.
  ALTER TABLE products ADD COLUMN estimated TEXT;
  `,
  `
  -- What a product's estimate was made from: 'name' or 'list' (its printed ingredient list). Null on products completed
  -- before this was recorded, and on those not completed yet.
  ALTER TABLE products ADD COLUMN completed_from TEXT;
  `,
  `
  -- What the meal as a whole is called, and how many of it was logged (1 when null).
  ALTER TABLE meals ADD COLUMN title TEXT;
  ALTER TABLE meals ADD COLUMN portions REAL;
  `,
];

/** Migrations still to run for a database at `currentVersion` (its PRAGMA user_version). */
export function pendingMigrations(migrations: readonly string[], currentVersion: number): { version: number; sql: string }[] {
  return migrations.slice(currentVersion).map((sql, i) => ({ version: currentVersion + i + 1, sql }));
}
