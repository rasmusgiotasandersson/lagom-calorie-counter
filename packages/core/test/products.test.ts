import { describe, expect, it } from 'vitest';
import { completeProducts, type NutrientEstimator, defaultPortion, withEstimatedServing, type PortionEstimator, ingredientTotal, ingredientsAt, withIngredients, type LabelReading, type Recipe, findFoods, labelIsPlausible, labelPer100, normalizeBarcode, packageAmountEaten, parseQuantity, productFood, productFromLabel, rankProducts, suggestMeal, sureProduct, type FoodDatabase, type FoodLinker, type PackageReading, type Product, type SuggestDeps, withoutImpossible } from '../src';

const product = (id: string, brand: string, name: string, kcal: number, over: Partial<Product> = {}): Product => ({
  id: `product:${id}`, brand, name, basis: 'g', per100g: { ENERC_KCAL: kcal }, source: 'off', aliases: [], createdAt: 1, updatedAt: 1, ...over,
});
const snickers = product('1', 'Snickers', 'Snickers', 481, { packageAmount: 50 });
const cola = product('2', 'Coca-Cola', 'Coca-Cola Original Taste', 44, { basis: 'ml', packageAmount: 330 });

describe('default portion', () => {
  it('prefers the stated serving, then a piece, then a guess of about 100 kcal, never above the package', () => {
    expect(defaultPortion({ ...snickers, servingAmount: 25 })).toBe(25);
    expect(defaultPortion({ ...snickers, pieceGrams: 12 })).toBe(12);
    expect(defaultPortion({ per100g: { ENERC_KCAL: 100 }, packageAmount: 1000 })).toBe(100);
    expect(defaultPortion({ per100g: { ENERC_KCAL: 500 }, packageAmount: 400 })).toBe(20);
    expect(defaultPortion(snickers)).toBe(20);
    expect(defaultPortion({ per100g: { ENERC_KCAL: 44 }, packageAmount: 330 })).toBe(225); // a glass, not the can
    expect(defaultPortion({ servingAmount: 600, per100g: { ENERC_KCAL: 44 }, packageAmount: 330 })).toBe(330);
    expect(defaultPortion({ per100g: { ENERC_KCAL: 100 } })).toBe(100);
  });
  it('asks the model for a helping only when none is stated, keeps it, and caps it at the package', async () => {
    const bbq = product('9', 'Heinz', 'BBQ Sauce', 170, { packageAmount: 480 });
    const asked: string[] = [];
    const est = (amount: number | undefined): PortionEstimator => ({ estimatePortion: async (r) => (asked.push(r.name), { amount, modelId: 'm', usage: { inputTokens: 1, outputTokens: 1 } as never }) });
    expect((await withEstimatedServing(bbq, est(20), 'en')).product.servingAmount).toBe(20);
    expect((await withEstimatedServing(bbq, est(900), 'en')).product.servingAmount).toBe(88.2); // capped at 150 kcal
    expect((await withEstimatedServing({ ...bbq, packageAmount: 50 }, est(900), 'en')).product.servingAmount).toBe(50);
    expect((await withEstimatedServing(bbq, est(undefined), 'en')).product.servingAmount).toBeUndefined();
    expect((await withEstimatedServing({ ...bbq, servingAmount: 15 }, est(20), 'en')).product.servingAmount).toBe(15);
    expect(asked).toHaveLength(4);
    const failing: PortionEstimator = { estimatePortion: async () => { throw new Error('offline'); } };
    expect((await withEstimatedServing(bbq, failing, 'en')).product).toBe(bbq);
    expect((await withEstimatedServing(bbq, undefined, 'en')).product).toBe(bbq);
  });
  it('takes the serving from a per-portion label', () => {
    const r: LabelReading = { product: 'Kex', per: 'portion', portion: '30 g', size: '300 g', nutrients: { ENERC_KCAL: 150, PROT: 2, FAT: 6, CHO: 21 } };
    expect(productFromLabel(r, undefined, 'Kex', () => 'x', 1)).toMatchObject({ servingAmount: 30, packageAmount: 300 });
  });
});

describe('completing products', () => {
  const est = (per100g: ({ [k: string]: number } | undefined)[]): NutrientEstimator => ({ estimate: async () => ({ per100g: per100g as never, modelId: 'm', usage: { inputTokens: 1, outputTokens: 1 } as never }) });
  it("keeps the label's values, fills in the rest as estimated, and marks them", async () => {
    const pizza = product('5', 'Grandiosa', 'Pizza', 240, { per100g: { ENERC_KCAL: 240, PROT: 10, NACL: 1.2 } });
    const r = await completeProducts([pizza], est([{ ENERC_KCAL: 300, PROT: 12, VITC: 1, CA: 150, NACL: 2 }]), 'sv');
    expect(r.products).toHaveLength(1);
    const p = r.products[0]!;
    expect(p.per100g).toMatchObject({ ENERC_KCAL: 240, PROT: 10, NACL: 1.2, VITC: 1, CA: 150, NA: 480 });
    expect(p.estimated).toEqual(expect.arrayContaining(['VITC', 'CA']));
    expect(p.estimated).not.toContain('ENERC_KCAL');
    expect(p.estimated).not.toContain('NACL');
  });
  it("sends the printed ingredient list with the name, when there is one", async () => {
    let asked: readonly string[] = [];
    const spy: NutrientEstimator = { estimate: async (q) => ((asked = q.names), { per100g: [undefined, undefined] as never, modelId: 'm', usage: { inputTokens: 1, outputTokens: 1 } as never }) };
    await completeProducts([product('8', 'Alpro', 'Sojadryck', 40, { ingredients: 'Vatten, soja 8%, kalciumkarbonat, vitamin D' }), product('9', 'X', 'Y', 50)], spy, 'sv');
    expect(asked[0]).toBe('Alpro Sojadryck (ingredients, in falling order of weight: Vatten, soja 8%, kalciumkarbonat, vitamin D)');
    expect(asked[1]).toBe('X Y');
  });
  it('completes a product again when a list has turned up, replacing the earlier estimates but never the label', async () => {
    const before = product('10', 'Alpro', 'Sojadryck', 40, { per100g: { ENERC_KCAL: 40, PROT: 3, VITD: 0.2, CA: 10 }, estimated: ['VITD', 'CA'], completedFrom: 'name', ingredients: 'Vatten, soja, kalciumkarbonat, vitamin D' });
    const r = await completeProducts([before], est([{ ENERC_KCAL: 99, PROT: 99, VITD: 0.75, CA: 120 }]), 'sv');
    expect(r.products[0]!.per100g).toMatchObject({ ENERC_KCAL: 40, PROT: 3, VITD: 0.75, CA: 120 });
    expect(r.products[0]!.completedFrom).toBe('list');
    expect((await completeProducts([r.products[0]!], est([{}]), 'sv')).products).toEqual([]);
  });
  it('marks a product completed earlier, and with no list, as made from its name, without asking the model', async () => {
    let asked = false;
    const spy: NutrientEstimator = { estimate: async () => ((asked = true), { per100g: [] as never, modelId: 'm', usage: { inputTokens: 1, outputTokens: 1 } as never }) };
    const old = product('11', 'A', 'Old', 100, { estimated: ['VITC'] });
    expect((await completeProducts([old], spy, 'sv')).products.map((p) => p.completedFrom)).toEqual(['name']);
    expect(asked).toBe(false);
  });
  it('asks once per product, skips completed ones, and leaves a product alone when nothing usable came back', async () => {
    const done = product('6', 'A', 'Done', 100, { estimated: [], completedFrom: 'name' });
    const todo = product('7', 'B', 'Todo', 100);
    let asked: readonly string[] = [];
    const spy: NutrientEstimator = { estimate: async (q) => ((asked = q.names), { per100g: [undefined] as never, modelId: 'm', usage: { inputTokens: 1, outputTokens: 1 } as never }) };
    expect((await completeProducts([done, todo], spy, 'sv')).products).toEqual([]);
    expect(asked).toEqual(['B Todo']);
    expect((await completeProducts([done], spy, 'sv')).products).toEqual([]);
    expect((await completeProducts([todo], undefined, 'sv')).products).toEqual([]);
    const failing: NutrientEstimator = { estimate: async () => { throw new Error('offline'); } };
    expect((await completeProducts([todo], failing, 'sv')).products).toEqual([]);
  });
});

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
    expect(labelPer100({ per: 'portion', portion: '330 ml', alcoholPercent: 5, nutrients: { ENERC_KCAL: 142 } })!.per100g).toMatchObject({ ENERC_KCAL: 43.03, ALC: 3.945 });
  });
});

describe('a product from a label', () => {
  it('adds the printed list to a known product when the photo shows only the list', () => {
    const known = product('12', 'X', 'Kex', 100);
    const made = productFromLabel({ per: '100g', nutrients: {}, ingredients: 'Vete, socker' }, known, 'x', () => 'n', 5)!;
    expect(made).toMatchObject({ id: known.id, ingredients: 'Vete, socker', per100g: known.per100g });
    expect(productFromLabel({ per: '100g', nutrients: {} }, known, 'x', () => 'n', 5)).toBe(known);
  });
  it('takes the printed weight of one piece, and keeps a known one when the label has none', () => {
    const r = { product: 'Pepparkakor', per: '100g' as const, nutrients: { ENERC_KCAL: 450, PROT: 5, FAT: 15, CHO: 70 } };
    const made = productFromLabel({ ...r, pieceGrams: 4.5 }, undefined, 'x', () => 'n', 1)!;
    expect(made.pieceGrams).toBe(4.5);
    expect(productFromLabel(r, made, 'x', () => 'n', 2)!.pieceGrams).toBe(4.5);
    expect(productFromLabel(r, undefined, 'x', () => 'n', 2)).not.toHaveProperty('pieceGrams');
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
  const run = (pack: PackageReading, own: Product[], search: () => Promise<Product[]>, linker?: FoodLinker, grams = 60, pastAmounts?: SuggestDeps['pastAmounts']) => {
    let n = 0;
    const usage = { inputTokens: 1, outputTokens: 1 };
    return suggestMeal(
      {
        vision: { modelId: 'v', recognize: async () => ({ modelId: 'v', usage, items: [{ name: 'snickers', grams, confidence: 1, kind: 'composite', pack }] }) },
        decomposer: { decompose: async () => { throw new Error('a package is never decomposed'); } },
        foods, profile: { modelId: 'v', gramsFactor: 1.12 }, newId: () => `i${n++}`, now: () => 1,
        products: { own: async () => own, source: { search, byBarcode: async () => undefined } },
        ...(linker ? { linker } : {}),
        ...(pastAmounts ? { pastAmounts } : {}),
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
  it('keeps the photo\'s weight for a loose piece of a known product, not its whole package', async () => {
    // One bite-sized piece (6 g seen) of a product whose package is 50 g: the brand still gives the values.
    const s = await run(pack, [snickers], async () => [], undefined, 6);
    expect(s.items[0]!.item).toMatchObject({ grams: 7, ref: { kind: 'food', foodId: 'product:1' } });
  });
  it('learns a loose piece\'s weight from earlier corrections, but never a whole package\'s', async () => {
    // The user corrected this piece from 6 g (model) to 3 g three times: the factor moves most of the way to 0.5.
    const past = async () => [1, 2, 3].map((at) => ({ foodId: 'product:1', words: 'snickers', modelId: 'v', raw: 6, logged: 3, at }));
    const learned = Math.round(6 * Math.exp((3 * Math.log(0.5) + Math.log(1.12)) / 4));
    expect((await run(pack, [snickers], async () => [], undefined, 6, past)).items[0]!.item.grams).toBe(learned);
    expect((await run(pack, [snickers], async () => [], undefined, 60, past)).items[0]!.item.grams).toBe(50);
  });
  it('does not search online for a product the user already has', async () => {
    const s = await run(pack, [snickers], async () => { throw new Error('searched'); });
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'product:1' });
  });
  it('counts the plain food and offers the candidates when unsure which product', async () => {
    const s = await run(pack, [], async () => [snickers, { ...snickers, id: 'product:8', per100g: { ENERC_KCAL: 380 } }]);
    expect(s.items[0]!.item).toMatchObject({ label: 'Snickers', grams: 50, ref: { kind: 'food', foodId: 'lmv:1' } });
    expect(s.items[0]!.products).toHaveLength(2);
  });
  const two = async () => [snickers, { ...snickers, id: 'product:8', packageAmount: 36, per100g: { ENERC_KCAL: 380 } }];
  const asked: { name: string; options: readonly string[]; product?: 'package' | 'food' }[][] = [];
  const linker = (pick: { option?: number; plainer?: string } | 'fail'): FoodLinker => ({
    async link(r) {
      asked.push([...r.items]);
      if (pick === 'fail') throw new Error('offline');
      return { picks: r.items.map((i) => (i.product ? pick : {})), modelId: 'l', usage: { inputTokens: 1, outputTokens: 1 } };
    },
  });
  it('asks the model which product it is, with the sizes, and takes that product\'s size', async () => {
    asked.length = 0;
    const s = await run(pack, [], two, linker({ option: 1 }));
    expect(asked[0]).toEqual([{ name: 'Snickers', options: ['Snickers, 50 g', 'Snickers, 36 g'], product: 'package' }]);
    expect(s.items[0]!.item).toMatchObject({ grams: 36, ref: { kind: 'food', foodId: 'product:8' } });
    expect(s.items[0]!.products).toHaveLength(2);
    expect(s.calls.map((c) => c.purpose)).toEqual(['recognize', 'link']);
  });
  it('takes the generic food the model names when no product is the same, and the plain food when the call fails', async () => {
    for (const l of [linker({ plainer: 'snickers choklad' }), linker('fail')]) {
      const s = await run(pack, [], two, l);
      expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:1' });
      expect(s.items[0]!.products).toHaveLength(2);
    }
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

describe('several photos of one package', () => {
  const usage = { inputTokens: 1, outputTokens: 1 };
  const image = { base64: 'D', mimeType: 'image/jpeg' as const };
  const run = (packs: PackageReading[], label: LabelReading, opts: { own?: Product[]; barcode?: string; known?: Product; details?: boolean } = {}) => {
    let n = 0;
    const seen: unknown[] = [];
    const s = suggestMeal(
      {
        vision: { modelId: 'v', recognize: async () => ({ modelId: 'v', usage, items: packs.map((pack) => ({ name: 'x', grams: 60, confidence: 1, kind: 'primitive' as const, pack })) }) },
        decomposer: { decompose: async (r) => (seen.push(r), { modelId: 'd', usage, ingredients: [{ name: 'vete', grams: 60 }] }) },
        labels: { readLabel: async (r) => (seen.push(r.images), { modelId: 'l', usage, label }) },
        foods: { search: async () => [{ food: { id: 'lmv:9', source: 'lmv', names: { sv: 'Vete' }, per100g: {} }, score: 1 }], get: async () => undefined, getMany: async () => new Map() },
        profile: { modelId: 'v', gramsFactor: 1 }, newId: () => `i${n++}`, now: () => 5,
        products: { own: async () => opts.own ?? [], source: { search: async () => [snickers], byBarcode: async () => opts.known } },
      },
      { image, locale: 'sv', hints: [], packages: true },
      { details: opts.details === false ? [] : [image, image], ...(opts.barcode ? { barcode: opts.barcode } : {}) },
    );
    return s.then((result) => ({ result, seen }));
  };
  const table: LabelReading = { per: '100g', size: '40 g', ingredients: 'socker, jordnötter', nutrients: { ENERC_KCAL: 500 } };
  const pack: PackageReading = { brand: 'Bar', product: 'Nöt', count: 1, showsLabel: true };

  it('says why a photographed label gave no values', async () => {
    const gap = async (label: LabelReading) => (await run([pack], label)).result.items[0]!.labelGap;
    expect(await gap({ per: '100g', ingredients: 'vete, salt', nutrients: {} })).toBe('ingredients');
    expect(await gap({ per: '100g', nutrients: {} })).toBe('noValues');
    expect(await gap(table)).toBeUndefined();
    // A reading that fails: the label is not there to answer with.
    expect(await gap(undefined as never)).toBe('failed');
    expect((await run([pack], table, { details: false })).result.items[0]!.labelGap).toBeUndefined();
  });

  it('takes values, size and ingredients from the photos and the name from the front', async () => {
    const { result } = await run([pack], table, { barcode: '7311443210509' });
    expect(result.items[0]!.item).toMatchObject({ grams: 40, ref: { kind: 'food', foodId: 'product:7311443210509' } });
    expect(result.items[0]!.products![0]).toMatchObject({ name: 'Nöt', brand: 'Bar', ingredients: 'socker, jordnötter', source: 'label', barcode: '7311443210509' });
    expect(result.calls.map((c) => c.purpose)).toEqual(['recognize', 'label']);
  });
  it('updates the product the user already has', async () => {
    const own = product('77', 'Bar', 'Nöt', 480);
    expect((await run([pack], table, { own: [own] })).result.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'product:77' });
  });
  it('does not spend a label call when no label shows, or cannot tell whose label it is', async () => {
    const { showsLabel: _, ...front } = pack;
    expect((await run([front], table)).seen).toEqual([]);
    expect((await run([pack, pack], table)).seen).toEqual([]);
    expect((await run([pack], table, { details: false })).seen).toEqual([]);
  });
  it('breaks down a printed ingredient list when there are no values', async () => {
    const { result, seen } = await run([{ ...pack, product: 'Okänd' }], { per: '100g', ingredients: 'vete 100 %', nutrients: {} });
    expect(seen.at(-1)).toMatchObject({ printed: 'vete 100 %' });
    expect(result.items[0]!.item.ref?.kind).toBe('recipe');
  });
});

describe('editing a dish', () => {
  const recipe: Recipe = { id: 'r', name: 'Korv stroganoff', ingredients: [{ foodId: 'korv', grams: 100 }, { foodId: 'grädde', grams: 100 }], createdAt: 1, updatedAt: 1 };
  it('works on the amounts of the plate, and keeps proportions when the amount is cleared', () => {
    expect(ingredientsAt(recipe, 300).map((i) => i.grams)).toEqual([150, 150]);
    expect(ingredientTotal(ingredientsAt(recipe, 0))).toBe(200);
  });
  it('makes one personal version, with the title the user sees, and leaves the original alone', () => {
    const own = withIngredients(recipe, [{ foodId: 'korv', grams: 150 }, { foodId: 'grädde', grams: 50 }], ' Min stroganoff ', false, () => 'n', 9);
    expect(own).toMatchObject({ id: 'n', name: 'Min stroganoff', basedOnRecipeId: 'r' });
    expect(withIngredients(own, [], 'X', true, () => 'm', 10)).toMatchObject({ id: 'n', basedOnRecipeId: 'r', createdAt: 9, updatedAt: 10 });
  });
  it('uses the own version without a call, or as the starting point when the user writes something', async () => {
    const own: Recipe = { ...recipe, id: 'own', basedOnRecipeId: 'r' };
    const usage = { inputTokens: 1, outputTokens: 1 };
    const asked: unknown[] = [];
    const run = (note?: string) => suggestMeal(
      {
        vision: { modelId: 'v', recognize: async () => ({ modelId: 'v', usage, items: [{ name: 'Korv stroganoff', grams: 300, confidence: 1, kind: 'composite' }] }) },
        decomposer: { decompose: async (r) => (asked.push(r.usual), { modelId: 'd', usage, ingredients: [{ name: 'zzz', grams: 300 }] }) },
        foods: { search: async () => [], get: async () => undefined, getMany: async () => new Map([['korv', { id: 'korv', source: 'lmv' as const, names: { sv: 'Falukorv' }, per100g: {} }]]) },
        profile: { modelId: 'v', gramsFactor: 1 }, newId: () => 'i', now: () => 1, ownRecipe: async () => own,
      },
      { image: { base64: '', mimeType: 'image/jpeg' }, locale: 'sv', hints: [], ...(note ? { note } : {}) },
    );
    expect((await run()).items[0]!.item.ref).toEqual({ kind: 'recipe', recipeId: 'own' });
    expect((await run('korv stroganoff')).calls).toHaveLength(1);
    expect(asked).toEqual([]);
    const s = await run('korv stroganoff med extra grädde');
    expect(asked).toEqual([[{ name: 'Falukorv', grams: 100 }]]);
    expect(s.unmatchedIngredients).toEqual(['zzz']);
  });
});

describe('withoutImpossible', () => {
  it('keeps possible values, pure salt included', () => {
    const salt = { NACL: 98, NA: 39200 };
    expect(withoutImpossible(salt)).toBe(salt);
    const stock = { PROT: 15, FAT: 10, CHO: 20, NACL: 45 };
    expect(withoutImpossible(stock)).toBe(stock);
  });

  it('drops salt that does not fit beside the macronutrients, also when only sodium says so', () => {
    expect(withoutImpossible({ PROT: 7, FAT: 20, CHO: 62, NACL: 40, NA: 16000 })).toEqual({ PROT: 7, FAT: 20, CHO: 62 });
    expect(withoutImpossible({ NA: 523000, CA: 100 })).toEqual({ CA: 100 });
  });

  it('drops anything counted in grams above 100 g', () => {
    expect(withoutImpossible({ SUGAR: 295, FIBT: 6, CA: 400 })).toEqual({ FIBT: 6, CA: 400 });
  });
});
