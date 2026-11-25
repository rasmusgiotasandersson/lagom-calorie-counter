import { describe, expect, it } from 'vitest';
import { findFoods, labelIsPlausible, labelPer100, normalizeBarcode, packageAmountEaten, parseQuantity, productFood, productFromLabel, rankProducts, suggestMeal, sureProduct, type FoodDatabase, type PackageReading, type Product } from '../src';

const product = (id: string, brand: string, name: string, kcal: number, over: Partial<Product> = {}): Product => ({
  id: `product:${id}`, brand, name, basis: 'g', per100g: { ENERC_KCAL: kcal }, source: 'off', aliases: [], createdAt: 1, updatedAt: 1, ...over,
});
const snickers = product('1', 'Snickers', 'Snickers', 481, { packageAmount: 50 });
const cola = product('2', 'Coca-Cola', 'Coca-Cola Original Taste', 44, { basis: 'ml', packageAmount: 330 });

describe('reading packages', () => {
  it('parses sizes and refuses text without one', () => {
    for (const [t, amount, basis] of [['33 cl', 330, 'ml'], ['6 x 330 ml', 1980, 'ml'], ['50,5 g', 50.5, 'g'], ['300 g ℮', 300, 'g'], ['1L', 1000, 'ml'], ['3 dl', 300, 'ml'], ['50 G', 50, 'g'], ['1,5 kg', 1500, 'g']] as const) expect(parseQuantity(t), t).toEqual({ amount, basis });
    for (const t of ['4 pieces', '', '12 glas', '0 g']) expect(parseQuantity(t), t).toBeUndefined();
  });
  it('accepts a barcode only with the right check digit', () => {
    expect(normalizeBarcode('7 311443 210509')).toBe('7311443210509');
    expect(normalizeBarcode('7311443210508')).toBeUndefined();
    expect(normalizeBarcode('040000494072')).toBe('0040000494072');
    expect(normalizeBarcode('73550013')).toBe('73550013');
    expect(normalizeBarcode('123')).toBeUndefined();
  });
  it('catches implausible labels but not real ones', () => {
    expect(labelIsPlausible({ ENERC_KCAL: 90, PROT: 3, FAT: 2.6, CHO: 13, SUGAR: 13 })).toBe(true);
    expect(labelIsPlausible({ ENERC_KCAL: 377, PROT: 3, FAT: 2.6, CHO: 13, SUGAR: 13 })).toBe(false); // kJ as kcal
    expect(labelIsPlausible({ ENERC_KCAL: 90, PROT: 3, FAT: 26, CHO: 13 })).toBe(false); // lost decimal point
    expect(labelIsPlausible({ ENERC_KCAL: 240, PROT: 0, FAT: 0, CHO: 97, SUGAR: 0 })).toBe(true); // sweetened with sugar alcohols
    expect(labelIsPlausible({ ENERC_KCAL: 43, PROT: 0.4, FAT: 0, CHO: 3, ALC: 4 })).toBe(true); // beer
    expect(labelIsPlausible({})).toBe(false);
  });
  it('scales a label given per portion', () => {
    expect(labelPer100({ per: 'portion', portion: '30 g', nutrients: { ENERC_KCAL: 120, NACL: 0.3 } })).toEqual({ basis: 'g', per100g: { ENERC_KCAL: 400, NACL: 1, NA: 400 } });
    expect(labelPer100({ per: 'portion', nutrients: { ENERC_KCAL: 120 } })).toBeUndefined();
  });
});

describe('choosing a product', () => {
  const reading: PackageReading = { brand: 'Snickers', product: 'Snickers', size: '50 g', count: 1 };
  it('links when the good candidates agree, preferring the printed size', () => {
    const big = { ...snickers, id: 'product:9', packageAmount: 75 };
    const m = rankProducts(reading, [big, snickers, cola]);
    expect(m.map((x) => x.product.id)).toEqual(['product:1', 'product:9']);
    expect(sureProduct(m)?.id).toBe('product:1');
  });
  it('asks when equally good candidates differ in calories', () => {
    expect(sureProduct(rankProducts(reading, [snickers, { ...snickers, id: 'product:8', per100g: { ENERC_KCAL: 380 } }]))).toBeUndefined();
  });
  it('trusts a product the user confirmed for the same reading, whatever else matches', () => {
    const odd = product('7', 'Arla', 'Bärryghurt', 90, { aliases: ['Snickers'] });
    expect(sureProduct(rankProducts({ product: 'snickers' }, [snickers, odd]))?.id).toBe('product:7');
  });
  it('never takes one variant for another without asking', () => {
    const zero = product('5', 'Coca-Cola', 'Coca-Cola Zero', 0.3);
    expect(sureProduct(rankProducts({ brand: 'Coca-Cola', product: 'Coca-Cola' }, [zero]))).toBeUndefined();
    expect(sureProduct(rankProducts({ brand: 'Coca-Cola', product: 'Coca-Cola Zero' }, [product('6', 'Coca-Cola', 'Coca-Cola', 42)]))).toBeUndefined();
    expect(sureProduct(rankProducts({ brand: 'Coca-Cola', product: 'Coca-Cola Zero' }, [zero]))?.id).toBe('product:5');
  });
  it('never offers a product with implausible values', () => {
    expect(rankProducts(reading, [{ ...snickers, per100g: { ENERC_KCAL: 2000 } }])).toEqual([]);
  });
  it('uses the printed size before the product\'s, and neither without a count', () => {
    expect(packageAmountEaten({ ...reading, size: '75 g', count: 0.5 }, snickers)).toBe(37.5);
    expect(packageAmountEaten({ product: 'x', count: 2 }, snickers)).toBe(100);
    expect(packageAmountEaten({ product: 'x', size: '75 g' }, snickers)).toBeUndefined();
    expect(packageAmountEaten({ product: 'x', size: '1 l', count: 1 }, snickers)).toBe(50); // units disagree
  });
  it('lets the label in hand override the database and keeps the identity', () => {
    const p = productFromLabel({ per: '100g', nutrients: { ENERC_KCAL: 500 } }, snickers, 'x', () => 'n', 9)!;
    expect(p).toMatchObject({ id: 'product:1', name: 'Snickers', packageAmount: 50, source: 'label', createdAt: 1, updatedAt: 9 });
    expect(p.per100g.ENERC_KCAL).toBe(500);
    expect(productFromLabel({ per: '100g', nutrients: {} }, snickers, 'x', () => 'n', 9)).toBe(snickers);
    expect(productFromLabel({ per: '100g', nutrients: {} }, undefined, 'x', () => 'n', 9)).toBeUndefined();
    expect(productFromLabel({ per: '100ml', size: '25 cl', nutrients: { ENERC_KCAL: 40 } }, undefined, 'Läsk', () => 'n', 9)).toMatchObject({ id: 'product:n', name: 'Läsk', basis: 'ml', packageAmount: 250 });
  });
});

describe('suggestMeal with packages', () => {
  const foods: FoodDatabase = {
    search: async () => [{ food: productFood(snickers), score: 1 }, { food: { id: 'lmv:1', source: 'lmv', names: { sv: 'Snickers choklad' }, per100g: { ENERC_KCAL: 490 } }, score: 1 }],
    get: async () => undefined,
    getMany: async () => new Map(),
  };
  const run = (pack: PackageReading, own: Product[], search: () => Promise<Product[]>) => {
    let n = 0;
    const usage = { inputTokens: 1, outputTokens: 1 };
    return suggestMeal(
      {
        vision: { modelId: 'v', recognize: async () => ({ modelId: 'v', usage, items: [{ name: 'snickers', grams: 60, confidence: 1, kind: 'composite', pack }] }) },
        decomposer: { decompose: async () => { throw new Error('a package is never decomposed'); } },
        foods, profile: { modelId: 'v', gramsFactor: 1.12 }, newId: () => `i${n++}`, now: () => 1,
        products: { own: async () => own, source: { search, byBarcode: async () => undefined } },
      },
      { image: { base64: '', mimeType: 'image/jpeg' }, locale: 'sv', hints: [], packages: true },
    );
  };
  const pack: PackageReading = { brand: 'Snickers', product: 'Snickers', count: 1 };
  it('logs the package exactly, without the photo gram correction', async () => {
    const s = await run(pack, [], async () => [snickers]);
    expect(s.items[0]!.item).toMatchObject({ grams: 50, ref: { kind: 'food', foodId: 'product:1' } });
  });
  it('takes the weight the model knows, uncorrected, when no size is printed or stored', async () => {
    const { packageAmount: _, ...sizeless } = snickers;
    expect((await run(pack, [], async () => [sizeless])).items[0]!.item.grams).toBe(60);
    expect((await run({ product: 'Snickers', brand: 'Snickers' }, [], async () => [snickers])).items[0]!.item.grams).toBe(67);
  });
  it('does not search online for a product the user already has', async () => {
    const s = await run(pack, [snickers], async () => { throw new Error('searched'); });
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'product:1' });
  });
  it('offers the candidates unlinked when unsure', async () => {
    const s = await run(pack, [], async () => [snickers, { ...snickers, id: 'product:8', per100g: { ENERC_KCAL: 380 } }]);
    expect(s.items[0]!.item.ref).toBeUndefined();
    expect(s.items[0]!.products).toHaveLength(2);
  });
  it('falls back to a generic food when nothing is found or the lookup fails', async () => {
    for (const search of [async () => [], async () => { throw new Error('offline'); }]) {
      const s = await run({ ...pack, size: '50 g' }, [], search);
      expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:1' });
      expect(s.items[0]!.item.grams).toBe(50);
      expect(s.items[0]!.pack).toBeDefined();
    }
  });
  it('keeps products out of name matching unless asked', async () => {
    expect((await findFoods(foods, 'snickers', 'sv')).map((m) => m.food.id)).toEqual(['lmv:1']);
    expect((await findFoods(foods, 'snickers', 'sv', 5, true)).map((m) => m.food.id)).toContain('product:1');
  });
});
