/** Looking up a scanned barcode: the user's own products first (no network), then the product database. Pure. */

import { labelIsPlausible, type Product, type ProductSource } from '@scc/core';

export type BarcodeLookup = { status: 'found'; product: Product } | { status: 'unknown' } | { status: 'offline' };

export async function findByBarcode(barcode: string, own: readonly Product[], source: ProductSource, locale: string): Promise<BarcodeLookup> {
  const mine = own.find((p) => p.barcode === barcode);
  if (mine) return { status: 'found', product: mine };
  try {
    const product = await source.byBarcode(barcode, locale);
    // A record whose numbers do not hang together is no better than none.
    return product && labelIsPlausible(product.per100g) ? { status: 'found', product } : { status: 'unknown' };
  } catch {
    return { status: 'offline' };
  }
}
