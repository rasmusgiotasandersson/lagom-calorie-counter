/**
 * Products that meals point at but that were never stored (renaming an item did that until 2026-12-30), fetched again
 * by their barcode, so that nothing logged counts as nothing. Platform-free.
 */

import { normalizeBarcode, type Product, type ProductSource } from '@scc/core';
import { type AppData } from '../data';

/** Never throws for a product that cannot be had now: it is asked for again the next time. */
export async function restoreMissingProducts(data: AppData, source: ProductSource, locale: string): Promise<void> {
  const found: Product[] = [];
  for (const id of await data.missingProducts()) {
    const barcode = normalizeBarcode(id.slice('product:'.length));
    if (!barcode) continue;
    const product = await source.byBarcode(barcode, locale).catch(() => undefined);
    if (product) found.push({ ...product, id });
  }
  if (found.length) await data.saveProducts(found);
}
