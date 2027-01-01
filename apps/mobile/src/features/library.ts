/** The library page (#86): every product and recipe, and what changing or deleting one does. */

import { productName, type Meal, type Product, type Recipe } from '@scc/core';
import type { AppData } from '../data';
import { loadKept } from './kept';

export type Entry =
  | { readonly kind: 'product'; readonly id: string; readonly name: string; readonly product: Product }
  | { readonly kind: 'recipe'; readonly id: string; readonly name: string; readonly recipe: Recipe }
  /** Saved without logging and neither of the above, such as several foods together: it can only be deleted. */
  | { readonly kind: 'kept'; readonly id: string; readonly name: string; readonly meal: Meal };

export const nameKey = (name: string) => name.trim().toLowerCase();
const holdsOwnEntry = (m: Meal) => m.items.length === 1 && (m.items[0]!.ref?.kind === 'recipe' || !!(m.items[0]!.ref?.kind === 'food' && m.items[0]!.ref.foodId.startsWith('product:')));

/** One row per product, and per recipe name (its last saved version), by name. */
export async function loadEntries(data: AppData): Promise<Entry[]> {
  const [products, all, removed, kept] = await Promise.all([data.products(), data.allRecipes(), data.removed(), loadKept(data)]);
  const names = new Set<string>();
  const recipes = all.filter((r) => !removed.has(r.id) && r.name.trim() && !names.has(nameKey(r.name)) && !!names.add(nameKey(r.name)));
  return [
    ...products.map((product): Entry => ({ kind: 'product', id: product.id, name: productName(product), product })),
    ...recipes.map((recipe): Entry => ({ kind: 'recipe', id: recipe.id, name: recipe.name, recipe })),
    ...kept
      .filter((m) => !holdsOwnEntry(m) && !m.items.some((i) => removed.has(i.ref?.kind === 'recipe' ? i.ref.recipeId : (i.ref?.foodId ?? ''))))
      .map((meal): Entry => ({ kind: 'kept', id: meal.id, name: meal.title ?? meal.items.map((i) => i.label).join(', '), meal })),
  ].sort((a, b) => a.name.localeCompare(b.name));
}

/** The ids that are this entry now, and those of its earlier versions, which past meals hold. */
export async function versionsOf(data: AppData, entry: Entry): Promise<{ live: string[]; older: string[] }> {
  if (entry.kind === 'kept') return { live: [], older: [] };
  const [replaced, removed] = [(await data.getSetting('replaced')) ?? {}, await data.removed()];
  const live = entry.kind === 'product' ? [entry.id] : (await data.allRecipes()).filter((r) => !removed.has(r.id) && nameKey(r.name) === nameKey(entry.name)).map((r) => r.id);
  return { live, older: Object.keys(replaced).filter((old) => live.includes(replaced[old]!)) };
}

export async function deleteEntry(data: AppData, entry: Entry): Promise<void> {
  if (entry.kind === 'kept') return data.setSetting('kept', (await loadKept(data)).filter((m) => m.id !== entry.id));
  await data.remove((await versionsOf(data, entry)).live);
}

/** From now on `next` is offered wherever one of `old` would have been, and `old` leave the lists. */
export async function replace(data: AppData, old: readonly string[], next: string): Promise<void> {
  const before = (await data.getSetting('replaced')) ?? {};
  const moved = Object.fromEntries(Object.entries(before).map(([k, v]) => [k, old.includes(v) ? next : v]));
  await data.setSetting('replaced', { ...moved, ...Object.fromEntries(old.map((id) => [id, next])) });
  await data.remove(old);
}

/**
 * What happens to meals already logged when what an entry holds changes: 'keep' leaves them, by storing the change as
 * a new version; 'recount' writes it into every version, so their calories follow.
 */
export type Past = 'keep' | 'recount';

/** Saves a changed product. `past` only matters when meals hold it and its values changed; without it, it is changed in place. */
export async function saveProductEdit(data: AppData, before: Product, edited: Product, newId: () => string, past?: Past): Promise<void> {
  const after = { ...edited, updatedAt: Date.now() };
  if (past === 'keep') {
    const id = `product:${newId()}`;
    await data.saveProducts([{ ...after, id, createdAt: after.updatedAt }]);
    return replace(data, [before.id], id);
  }
  const older = past === 'recount' ? (await versionsOf(data, { kind: 'product', id: before.id, name: '', product: before })).older : [];
  await data.saveProducts([after, ...older.map((id) => ({ ...after, id }))]);
  // Saving brings a product back into the lists; earlier versions stay out of them.
  await data.remove(older);
}

/** Saves a changed recipe: every recipe of its name is renamed with it, and takes the ingredients where they changed. */
export async function saveRecipeEdit(data: AppData, before: Recipe, edited: Recipe, newId: () => string, past?: Past): Promise<void> {
  const after = { ...edited, updatedAt: Date.now() };
  const { live, older } = await versionsOf(data, { kind: 'recipe', id: before.id, name: before.name, recipe: before });
  if (past === 'keep') {
    const id = newId();
    await data.saveRecipes([{ ...after, id, basedOnRecipeId: before.id, createdAt: after.updatedAt }]);
    return replace(data, live, id);
  }
  const changed = JSON.stringify(before.ingredients) !== JSON.stringify(after.ingredients);
  const stored = await data.getRecipes(past === 'recount' ? [...live, ...older] : live);
  await data.saveRecipes([...stored.values()].map((r) => ({ ...r, name: after.name, updatedAt: after.updatedAt, ...(changed ? { ingredients: after.ingredients } : {}) })));
}

/** Whether a product or recipe in the library already has this name. */
export const nameTaken = (entries: readonly Entry[], name: string): boolean => entries.some((e) => e.kind !== 'kept' && nameKey(e.name) === nameKey(name));

/** A copy under its own name, beside the one it was made from. Based on itself, so its own name finds it again. */
export async function saveRecipeVariant(data: AppData, recipe: Recipe, newId: () => string): Promise<void> {
  const id = newId();
  const now = Date.now();
  await data.saveRecipes([{ ...recipe, id, basedOnRecipeId: id, createdAt: now, updatedAt: now }]);
}

/** Without the barcode and aliases, which go on finding the product it was made from. */
export async function saveProductVariant(data: AppData, product: Product, newId: () => string): Promise<void> {
  const { barcode: _, ...rest } = product;
  const now = Date.now();
  await data.saveProducts([{ ...rest, id: `product:${newId()}`, aliases: [], createdAt: now, updatedAt: now }]);
}
