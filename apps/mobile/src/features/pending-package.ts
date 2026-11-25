/**
 * The scanned package on its way to the Review screen, held in memory only. The Scan screen sets it, the Review
 * screen takes it. `product` is absent when the barcode is unknown, so the screen can offer reading the label.
 */

import type { Product } from '@scc/core';

export interface PendingPackage {
  readonly barcode: string;
  readonly product?: Product;
}

let pending: PendingPackage | null = null;

export const setPendingPackage = (p: PendingPackage): void => {
  pending = p;
};
export const getPendingPackage = (): PendingPackage | null => pending;
export const clearPendingPackage = (): void => {
  pending = null;
};
