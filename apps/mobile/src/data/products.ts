/** The user's packaged goods in user.db, and the food database the app uses: bundled foods plus these and the user's own foods (estimates). Platform-free. */

import { productFood, productName, nameMatchScore, withoutImpossible, type Food, type FoodDatabase, type FoodMatch, type Locale, type NutrientId, type NutrientVector, type Product, type ProductBasis } from '@scc/core';
import type { Db } from './db';
import { loadUserFoods, searchUserFoods } from './user-foods';

interface ProductRow {
  id: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  basis: ProductBasis;
  package_amount: number | null;
  piece_grams: number | null;
  serving_amount: number | null;
  estimated: string | null;
  completed_from: string | null;
  per100g: string;
  source: Product['source'];
  aliases: string;
  ingredients: string | null;
  created_at: number;
  updated_at: number;
}

/** `removed`: those taken out of lists too, which the meals that hold them still need. */
export async function loadProducts(db: Db, removed = false): Promise<Product[]> {
  const rows = await db.all<ProductRow>(`SELECT * FROM products ${removed ? '' : 'WHERE deleted_at IS NULL'} ORDER BY updated_at DESC, id`);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    ...(r.brand !== null ? { brand: r.brand } : {}),
    ...(r.barcode !== null ? { barcode: r.barcode } : {}),
    basis: r.basis,
    ...(r.package_amount !== null ? { packageAmount: r.package_amount } : {}),
    ...(r.piece_grams !== null ? { pieceGrams: r.piece_grams } : {}),
    ...(r.serving_amount !== null ? { servingAmount: r.serving_amount } : {}),
    ...(r.estimated !== null ? { estimated: JSON.parse(r.estimated) as NutrientId[] } : {}),
    ...(r.completed_from === 'name' || r.completed_from === 'list' ? { completedFrom: r.completed_from } : {}),
    // Rows stored before impossible values were dropped on the way in still hold them.
    per100g: withoutImpossible(JSON.parse(r.per100g) as NutrientVector),
    source: r.source,
    ...(r.ingredients !== null ? { ingredients: r.ingredients } : {}),
    aliases: JSON.parse(r.aliases) as string[],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function upsertProduct(db: Db, p: Product): Promise<void> {
  await db.run(
    `INSERT INTO products (id, name, brand, barcode, basis, package_amount, piece_grams, serving_amount, estimated, completed_from, per100g, source, aliases, ingredients, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, brand = excluded.brand, barcode = excluded.barcode, basis = excluded.basis,
       package_amount = excluded.package_amount, piece_grams = excluded.piece_grams, serving_amount = excluded.serving_amount, estimated = excluded.estimated, completed_from = excluded.completed_from, per100g = excluded.per100g, source = excluded.source, aliases = excluded.aliases, ingredients = excluded.ingredients,
       updated_at = excluded.updated_at, deleted_at = NULL`,
    [p.id, p.name, p.brand ?? null, p.barcode ?? null, p.basis, p.packageAmount ?? null, p.pieceGrams ?? null, p.servingAmount ?? null, p.estimated ? JSON.stringify(p.estimated) : null, p.completedFrom ?? null, JSON.stringify(p.per100g), p.source, JSON.stringify(p.aliases), p.ingredients ?? null, p.createdAt, p.updatedAt],
  );
}

/** Bundled foods plus the user's products and own foods. Those are few, so they are read and scored whole. */
export class FoodsWithProducts implements FoodDatabase {
  constructor(
    private readonly foods: FoodDatabase,
    private readonly userDb: Db,
  ) {}

  async search(query: string, locale: Locale, limit: number): Promise<readonly FoodMatch[]> {
    const [bundled, products, userFoods] = await Promise.all([this.foods.search(query, locale, limit), loadProducts(this.userDb), loadUserFoods(this.userDb)]);
    const own = products.flatMap((p) => {
      const score = nameMatchScore(query, productName(p));
      return score > 0 ? [{ food: productFood(p), score }] : [];
    });
    return [...own, ...searchUserFoods(userFoods, query, locale), ...bundled];
  }

  async get(id: string): Promise<Food | undefined> {
    return (await this.getMany([id])).get(id);
  }

  async getMany(ids: readonly string[]): Promise<ReadonlyMap<string, Food>> {
    const user = (id: string) => id.startsWith('product:') || id.startsWith('estimate:') || id.startsWith('user:');
    const out = new Map(await this.foods.getMany(ids.filter((id) => !user(id))));
    if (ids.some((id) => id.startsWith('product:'))) {
      for (const p of await loadProducts(this.userDb, true)) if (ids.includes(p.id)) out.set(p.id, productFood(p));
    }
    const own = ids.filter((id) => user(id) && !id.startsWith('product:'));
    for (const f of await loadUserFoods(this.userDb, own)) out.set(f.id, f);
    return out;
  }
}
