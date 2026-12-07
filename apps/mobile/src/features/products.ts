/** Choosing and keeping packaged goods while a meal is edited. Pure. */

import { packageAmountEaten, packageLabel, productName, type MealSuggestion, type PackageReading, type Product, type Recipe } from '@scc/core';
import { referencedRecipes, type EditorState } from './editor';

/** What an item that is (or may be) a packaged product offers: what was read on it, and the products it may be. */
export interface ProductChoice {
  readonly reading?: PackageReading;
  readonly options: readonly Product[];
}
export type ProductChoices = ReadonlyMap<string, ProductChoice>;

export function choicesOf(suggestion: Pick<MealSuggestion, 'items'>): ProductChoices {
  // A generic food may come with products too (vörtbröd, which only products have): any brand, no reading.
  return new Map(
    suggestion.items.flatMap((s) => (s.pack ? [[s.item.id, { reading: s.pack, options: s.products ?? [] }] as const] : s.products?.length ? [[s.item.id, { options: s.products }] as const] : [])),
  );
}

export const allOptions = (choices: ProductChoices): Product[] => [...choices.values()].flatMap((c) => c.options);

/** The amount to log when this product is chosen; undefined leaves the amount as it is. */
export function amountFor(choice: ProductChoice | undefined, product: Product): number | undefined {
  return choice?.reading ? packageAmountEaten(choice.reading, product) : undefined;
}

/**
 * The user's own products that fit what was typed in the food search: every word of the query is in the product's name,
 * brand or an alias. Plain containment, since this is search (the user reads the result), not a judgement of meaning.
 */
export function matchingProducts(own: readonly Product[], query: string, limit = 10): Product[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return own.filter((p) => {
    const hay = [productName(p), ...p.aliases].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  }).slice(0, limit);
}

/**
 * The products to store with the meal: those its items point at, and those that ingredients of its dishes point at (the
 * user can pick a product for an ingredient). Each item's product remembers what the model called it, so the same
 * package is recognized next time even when its printed and database names differ.
 */
export function productsToSave(state: EditorState, choices: ProductChoices, known: ReadonlyMap<string, Product>, now: number, recipes: ReadonlyMap<string, Recipe>): Product[] {
  const out = new Map<string, Product>();
  for (const { item, pieceSet, baseGrams } of state.items) {
    if (item.ref?.kind !== 'food') continue;
    const id = item.ref.foodId;
    const product = out.get(id) ?? choices.get(item.id)?.options.find((p) => p.id === id) ?? known.get(id);
    if (!product) continue;
    const reading = choices.get(item.id)?.reading;
    const alias = reading ? packageLabel(reading) : undefined;
    const aliases = alias && !product.aliases.includes(alias) ? [...product.aliases, alias] : product.aliases;
    out.set(id, { ...product, aliases, ...(pieceSet && baseGrams > 0 ? { pieceGrams: baseGrams } : {}), updatedAt: now });
  }
  for (const recipe of referencedRecipes(state, recipes))
    for (const { foodId } of recipe.ingredients) {
      const product = out.get(foodId) ?? known.get(foodId);
      if (product) out.set(foodId, { ...product, updatedAt: now });
    }
  return [...out.values()];
}
