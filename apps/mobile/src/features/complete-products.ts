/**
 * Giving every stored product the full set of nutrients (core's completeProducts): the model estimates what the label
 * does not state, once per product, and the result is kept with it. Products logged before this existed are completed
 * the next time something needs their nutrients (the week in review); new ones when the meal they are in is saved.
 */

import { completeProducts, type Product } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { type AppData, type Secrets } from '../data';
import { currentLocale } from '../i18n';

/** `products` as they were, or completed where the key and the connection allow. Never throws: a product that could not be completed stays as it was and is tried again. */
export async function withAllNutrients(data: AppData, secrets: Secrets, products: readonly Product[]): Promise<Product[]> {
  try {
    const apiKey = await secrets.getApiKey();
    if (!apiKey) return [...products];
    const r = await completeProducts(products, new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId }), currentLocale());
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
  const todo = all.filter((p) => p.estimated === undefined);
  if (todo.length === 0) return;
  const done = (await withAllNutrients(data, secrets, todo)).filter((p) => p.estimated !== undefined);
  if (done.length > 0) await data.saveProducts(done);
}
