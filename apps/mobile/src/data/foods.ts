/**
 * FoodDatabase over the bundled foods.db. The ~19,000 names are read into memory once (about a megabyte) and
 * searched in JavaScript: SQLite's LIKE only folds ASCII case, so Å/Ä/Ö/É would not match, and one pass over the
 * names takes a few milliseconds. Nutrient JSON is read from SQLite on demand. Core's findFoods re-ranks what search returns.
 *
 * USDA foods fill the gaps of the primary source (spec: Food database): each source is searched on its own, the primary
 * one for the full limit as before, USDA for a third more places after it, so the primary source's results never change
 * because USDA has many near-twins of them.
 */

import { foodMatchScore, parseName, wordMatch, type Food, type FoodDatabase, type FoodMatch, type FoodSource, type Locale, type NutrientVector } from '@scc/core';
import type { Db } from './db';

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

export class SqlFoodDatabase implements FoodDatabase {
  private constructor(
    private readonly db: Db,
    private readonly names: ReadonlyMap<string, ReadonlyMap<string, NameRow>>,
    private readonly byLocale: ReadonlyMap<Locale, readonly Entry[]>,
  ) {}

  static async open(db: Db): Promise<SqlFoodDatabase> {
    // A twin (a gap-filling food repeating a primary one) keeps its names, for meals that linked it, but is not searched.
    const rows = await db.all<NameRow & { twin_of: string | null }>(
      'SELECT n.food_id, n.locale, n.name, n.category, f.twin_of FROM food_names n JOIN foods f ON f.id = n.food_id',
    );
    const names = new Map<string, Map<string, NameRow>>();
    const byLocale = new Map<Locale, Entry[]>();
    for (const r of rows) {
      let perFood = names.get(r.food_id);
      if (!perFood) names.set(r.food_id, (perFood = new Map()));
      perFood.set(r.locale, r);
      if (r.twin_of) continue;
      const parsed = parseName(r.name);
      const entries = byLocale.get(r.locale) ?? [];
      entries.push({ foodId: r.food_id, name: r.name, words: [...parsed.head, ...parsed.side] });
      byLocale.set(r.locale, entries);
    }
    return new SqlFoodDatabase(db, names, byLocale);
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
      .slice(0, half);
    const seen = new Set(kind.map((k) => k.foodId));
    return [...kind, ...scored.filter((s) => !seen.has(s.foodId))].slice(0, limit);
  }

  async get(id: string): Promise<Food | undefined> {
    return (await this.getMany([id])).get(id);
  }

  async getMany(ids: readonly string[]): Promise<ReadonlyMap<string, Food>> {
    const unique = [...new Set(ids)];
    const result = new Map<string, Food>();
    for (let i = 0; i < unique.length; i += CHUNK) {
      const chunk = unique.slice(i, i + CHUNK);
      const rows = await this.db.all<FoodRow>(
        `SELECT id, source, scientific_name, per100g FROM foods WHERE id IN (${chunk.map(() => '?').join(',')})`,
        chunk,
      );
      for (const r of rows) result.set(r.id, this.build(r));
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
    };
  }
}
