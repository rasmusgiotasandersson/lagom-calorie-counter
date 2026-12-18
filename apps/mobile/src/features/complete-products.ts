/**
 * Giving every stored product the full set of nutrients (core's completeProducts): the model estimates what the label
 * does not state, once per product, and the result is kept with it. Products logged before this existed are completed
 * the next time something needs their nutrients (the week in review); new ones when the meal they are in is saved.
 */

import { completeProducts, type Product } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { type AppData, type Secrets } from '../data';
import { currentLocale } from '../i18n';
import { productSource } from './use-products';

/** Open Food Facts allows about 100 product reads a minute; the rest of a large backlog is caught up the next time. */
const MAX_LOOKUPS = 30;

/**
 * Products completed before ingredient lists were kept, and not asked about since: their list, if Open Food Facts has
 * one, fetched once by barcode. A product the lookup could not reach is left out of the result, so it is tried again;
 * one with no list is returned as it was, and `completeProducts` then marks it as made from its name.
 */
async function withListsFromOff(products: readonly Product[]): Promise<Product[]> {
  const wants = (p: Product) => p.source === 'off' && !!p.barcode && !p.ingredients && p.completedFrom === undefined && p.estimated !== undefined;
  const asked = new Set(products.filter(wants).slice(0, MAX_LOOKUPS).map((p) => p.id));
  const unreachable = new Set<string>();
  const lists = new Map<string, string>();
  const queue = products.filter((p) => asked.has(p.id));
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        try {
          const found = await productSource.byBarcode(p.barcode!, currentLocale());
          if (found?.ingredients) lists.set(p.id, found.ingredients);
        } catch {
          unreachable.add(p.id);
        }
      }
    }),
  );
  return products
    .filter((p) => !unreachable.has(p.id) && (!wants(p) || asked.has(p.id)))
    .map((p) => (lists.has(p.id) ? { ...p, ingredients: lists.get(p.id)! } : p));
}

/** `products` as they were, or completed where the key and the connection allow. Never throws: a product that could not be completed stays as it was and is tried again. */
export async function withAllNutrients(data: AppData, secrets: Secrets, products: readonly Product[]): Promise<Product[]> {
  try {
    const apiKey = await secrets.getApiKey();
    if (!apiKey) return [...products];
    const r = await completeProducts(await withListsFromOff(products), new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId }), currentLocale());
    if (r.modelId && r.usage) data.logUsage([{ purpose: 'estimate', modelId: r.modelId, usage: r.usage, at: Date.now(), mode: 'byok' }]).catch(() => undefined);
    const done = new Map(r.products.map((p) => [p.id, p]));
    return products.map((p) => done.get(p.id) ?? p);
  } catch {
    return [...products];
  }
}

/** Completes and saves every stored product that has not been completed. */
export async function completeStoredProducts(data: AppData, secrets: Secrets): Promise<void> {
  const all = await data.products();
  // Not completed yet, completed before the basis was recorded, or completed from the name with a list at hand since.
  const todo = all.filter((p) => p.estimated === undefined || p.completedFrom === undefined || (p.ingredients && p.completedFrom !== 'list'));
  if (todo.length === 0) return;
  const done = (await withAllNutrients(data, secrets, todo)).filter((p) => p.estimated !== undefined && p.completedFrom !== undefined);
  if (done.length > 0) await data.saveProducts(done);
}
