/**
 * FoodDatabase over the bundled foods.db. The ~19,000 names are read into memory once (about a megabyte) and
 * searched in JavaScript: SQLite's LIKE only folds ASCII case, so Å/Ä/Ö/É would not match, and one pass over the
 * names takes a few milliseconds. Nutrient JSON is read from SQLite on demand. Core's findFoods re-ranks what search returns.
 *
 * USDA foods fill the gaps of the primary source (spec: Food database): each source is searched on its own, the primary
 * one for the full limit as before, USDA for a third more places after it, so the primary source's results never change
 * because USDA has many near-twins of them.
 */

import { foodMatchScore, parseName, wordMatch, type BreadKind, type Food, type FoodDatabase, type FoodMatch, type FoodSource, type Locale, type NutrientVector } from '@scc/core';
import type { Db } from './db';
import retired from './retired-foods.json';

interface NameRow {
  food_id: string;
  locale: string;
  name: string;
  category: string | null;
}

interface FoodRow {
  id: string;
  source: string;
  scientific_name: string | null;
  per100g: string;
  bread: string | null;
}

interface Entry {
  readonly foodId: string;
  readonly name: string;
  /** Main-food and accompaniment words, as core's matcher sees them. */
  readonly words: readonly string[];
}

const MIN_WORD = 3;
const CHUNK = 500;
const isGap = (foodId: string) => foodId.startsWith('usda:');

/** Could this candidate word be the query word in another form, or part of a compound? Generous on purpose. */
function related(q: string, c: string): number {
  const w = wordMatch(q, c);
  if (w > 0) return w;
  // A longer word containing the other ("kycklingfilé" / "kyckling"): core splits compounds when scoring.
  if (c.length >= 4 && q.includes(c)) return 0.4;
  if (q.length >= 4 && c.includes(q)) return 0.4;
  return 0;
}

/** A filter keeping each food once, at its first (best) place: a food is reached through its own name and its aliases. */
const once = () => {
  const seen = new Set<string>();
  return (e: { foodId: string }) => !seen.has(e.foodId) && !!seen.add(e.foodId);
};

/** Ids the bundled database no longer holds, each with the Swedish food closest to it. The food import keeps this complete. */
const RETIRED: Readonly<Record<string, string>> = retired;

export class SqlFoodDatabase implements FoodDatabase {
  private constructor(
    private readonly db: Db,
    private readonly names: ReadonlyMap<string, ReadonlyMap<string, NameRow>>,
    private readonly byLocale: ReadonlyMap<Locale, readonly Entry[]>,
    private readonly aliases: ReadonlyMap<string, Readonly<Record<Locale, string[]>>>,
    private readonly everyday: ReadonlyMap<string, Readonly<Record<Locale, string[]>>>,
  ) {}

  static async open(db: Db): Promise<SqlFoodDatabase> {
    // A twin (a gap-filling food a model judged to repeat a primary one) is not offered itself; its names lead to the
    // primary food instead, as aliases, so "tomato paste" finds the Swedish "Tomato purée conc." through USDA's
    // "Tomato, paste, canned". It keeps its names for meals that linked it before.
    const rows = await db.all<NameRow & { twin_of: string | null }>(
      'SELECT n.food_id, n.locale, n.name, n.category, f.twin_of FROM food_names n JOIN foods f ON f.id = n.food_id',
    );
    const names = new Map<string, Map<string, NameRow>>();
    const byLocale = new Map<Locale, Entry[]>();
    const aliases = new Map<string, Record<Locale, string[]>>();
    for (const r of rows) {
      let perFood = names.get(r.food_id);
      if (!perFood) names.set(r.food_id, (perFood = new Map()));
      perFood.set(r.locale, r);
      const foodId = r.twin_of ?? r.food_id;
      if (r.twin_of) {
        const of = aliases.get(r.twin_of) ?? {};
        (of[r.locale] ??= []).push(r.name);
        aliases.set(r.twin_of, of);
      }
      const parsed = parseName(r.name);
      const entries = byLocale.get(r.locale) ?? [];
      entries.push({ foodId, name: r.name, words: [...parsed.head, ...parsed.side] });
      byLocale.set(r.locale, entries);
    }
    const everyday = new Map<string, Record<Locale, string[]>>();
    for (const r of await db.all<{ food_id: string; locale: string; name: string }>('SELECT food_id, locale, name FROM food_everyday_names')) {
      const of = everyday.get(r.food_id) ?? {};
      (of[r.locale] ??= []).push(r.name);
      everyday.set(r.food_id, of);
      const parsed = parseName(r.name);
      const entries = byLocale.get(r.locale) ?? [];
      entries.push({ foodId: r.food_id, name: r.name, words: [...parsed.head, ...parsed.side] });
      byLocale.set(r.locale, entries);
    }
    return new SqlFoodDatabase(db, names, byLocale, aliases, everyday);
  }

  async search(query: string, locale: Locale, limit = 50): Promise<readonly FoodMatch[]> {
    const entries = this.byLocale.get(locale);
    if (!entries) return [];
    const top = [
      ...this.rank(query, entries.filter((e) => !isGap(e.foodId)), limit),
      ...this.rank(query, entries.filter((e) => isGap(e.foodId)), Math.ceil(limit / 3)),
    ];
    const foods = await this.getMany(top.map((t) => t.foodId));
    const out: FoodMatch[] = [];
    for (const t of top) {
      const food = foods.get(t.foodId);
      if (food) out.push({ food, score: 0 });
    }
    return out;
  }

  private rank(query: string, entries: readonly Entry[], limit: number): { foodId: string }[] {
    const parsed = parseName(query);
    const words = [...parsed.head, ...parsed.side].filter((w) => w.length >= MIN_WORD);

    const scored: { foodId: string; score: number; size: number }[] = [];
    for (const e of entries) {
      let score = 0;
      for (const q of words) {
        let best = 0;
        for (const c of e.words) best = Math.max(best, related(q, c));
        score += best;
      }
      if (score > 0) scored.push({ foodId: e.foodId, score, size: e.words.length });
    }
    // Most query words covered first, then the shortest (least specific) name; core re-ranks properly.
    scored.sort((a, b) => b.score - a.score || a.size - b.size);
    // Half the places go to foods of the same kind, which may share no word with the query (zucchini, squash).
    const half = Math.ceil(limit / 2);
    const kind = entries
      .map((e) => ({ foodId: e.foodId, score: foodMatchScore(query, e.name), size: e.words.length }))
      .filter((e) => e.score > 0)
      .sort((a, b) => b.score - a.score || a.size - b.size)
      .filter(once())
      .slice(0, half);
    return [...kind, ...scored].filter(once()).slice(0, limit);
  }

  async get(id: string): Promise<Food | undefined> {
    return (await this.getMany([id])).get(id);
  }

  async getMany(ids: readonly string[]): Promise<ReadonlyMap<string, Food>> {
    // A food dropped from the database since it was logged is stood in for, so it never counts as nothing.
    const retired = ids.filter((id) => id in RETIRED);
    const unique = [...new Set([...ids, ...retired.map((id) => RETIRED[id]!)])];
    const result = new Map<string, Food>();
    for (let i = 0; i < unique.length; i += CHUNK) {
      const chunk = unique.slice(i, i + CHUNK);
      const rows = await this.db.all<FoodRow>(
        `SELECT id, source, scientific_name, per100g, bread FROM foods WHERE id IN (${chunk.map(() => '?').join(',')})`,
        chunk,
      );
      for (const r of rows) result.set(r.id, this.build(r));
    }
    for (const id of retired) {
      const stand = result.get(RETIRED[id]!);
      if (stand && !result.has(id)) result.set(id, { ...stand, id });
    }
    return result;
  }

  private build(r: FoodRow): Food {
    const names: Record<string, string> = {};
    const category: Record<string, string> = {};
    for (const [locale, n] of this.names.get(r.id) ?? []) {
      names[locale] = n.name;
      if (n.category) category[locale] = n.category;
    }
    return {
      id: r.id,
      source: r.source as FoodSource,
      names,
      per100g: JSON.parse(r.per100g) as NutrientVector,
      ...(r.scientific_name ? { scientificName: r.scientific_name } : {}),
      ...(Object.keys(category).length > 0 ? { category } : {}),
      ...(this.aliases.has(r.id) ? { aliases: this.aliases.get(r.id)! } : {}),
      ...(this.everyday.has(r.id) ? { everydayNames: this.everyday.get(r.id)! } : {}),
      ...(r.bread ? { bread: JSON.parse(r.bread) as BreadKind } : {}),
    };
  }
}
