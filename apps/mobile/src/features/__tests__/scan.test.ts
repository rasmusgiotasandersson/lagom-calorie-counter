import { describe, expect, it } from 'vitest';
import type { Product, ProductSource } from '@scc/core';
import { findByBarcode } from '../scan';

const product = (barcode: string, kcal = 100): Product => ({
  id: `product:${barcode}`,
  name: 'Thing',
  barcode,
  basis: 'g',
  per100g: { ENERC_KCAL: kcal, PROT: 5, FAT: 3, CHO: 13 },
  source: 'off',
  aliases: [],
  createdAt: 1,
  updatedAt: 1,
});

const source = (byBarcode: ProductSource['byBarcode']): ProductSource => ({ search: async () => [], byBarcode });
const never = source(async () => {
  throw new Error('must not be called');
});

describe('findByBarcode', () => {
  it('finds an own product without going to the network', async () => {
    const mine = product('7310865001573');
    expect(await findByBarcode('7310865001573', [mine], never, 'sv')).toEqual({ status: 'found', product: mine });
  });
  it('asks the source when the product is not the user\'s own', async () => {
    const theirs = product('7310865001573');
    expect(await findByBarcode('7310865001573', [product('4006381333931')], source(async () => theirs), 'sv')).toEqual({ status: 'found', product: theirs });
  });
  it('is unknown when the source has no record', async () => {
    expect(await findByBarcode('7310865001573', [], source(async () => undefined), 'sv')).toEqual({ status: 'unknown' });
  });
  it('is unknown when the record\'s numbers are implausible', async () => {
    expect(await findByBarcode('7310865001573', [], source(async () => product('7310865001573', 900)), 'sv')).toEqual({ status: 'unknown' });
  });
  it('is offline when the lookup throws', async () => {
    const down = source(async () => {
      throw new Error('network');
    });
    expect(await findByBarcode('7310865001573', [], down, 'sv')).toEqual({ status: 'offline' });
  });
});
