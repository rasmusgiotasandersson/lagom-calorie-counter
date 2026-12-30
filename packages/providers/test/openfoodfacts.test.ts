import { describe, expect, it } from 'vitest';
import { MICRONUTRIENT_FACTOR, parseEstimates, OpenFoodFacts, OpenRouterModel, parseLabel, parsePortion, parseOffProduct, parseRecognition, recognitionSystemPrompt } from '../src';

const barry = { code: '7311443210509', product_name: 'Körsbär', brands: 'Bärry, Arla', quantity: '250 g', countries_tags: ['en:sweden'], nutriments: { 'energy-kcal_100g': 90, proteins_100g: 3, fat_100g: 2.6, carbohydrates_100g: 13, salt_100g: '0.1' } };

describe('Open Food Facts', () => {
  it('drops a salt value that cannot be true, and the sodium with it', () => {
    const p = parseOffProduct({ ...barry, nutriments: { 'energy-kcal_100g': 475, proteins_100g: 7.8, fat_100g: 18.2, salt_100g: 1307.5 } }, 'sv', 5)!;
    expect(p.per100g).toEqual({ ENERC_KCAL: 475, PROT: 7.8, FAT: 18.2 });
  });

  it('reads a product and leaves what it does not state unknown', () => {
    const p = parseOffProduct(barry, 'sv', 5)!;
    expect(p).toMatchObject({ id: 'product:7311443210509', brand: 'Bärry', name: 'Körsbär', basis: 'g', packageAmount: 250, local: true });
    expect(p.per100g).toMatchObject({ ENERC_KCAL: 90, NACL: 0.1, NA: 40 });
    expect(p.per100g.SUGAR).toBeUndefined();
    expect(parseOffProduct({ ...barry, nutriments: { fat_100g: 1 } }, 'sv', 5)).toBeUndefined();
    expect(parseOffProduct({ ...barry, nutriments: { 'energy-kj_100g': 418.4 } }, 'sv', 5)!.per100g.ENERC_KCAL).toBe(100);
  });
  it('reads the serving size, from its number or its printed text', () => {
    expect(parseOffProduct({ ...barry, serving_quantity: '30', serving_size: '30 g' }, 'sv', 5)!.servingAmount).toBe(30);
    expect(parseOffProduct({ ...barry, serving_quantity: 125 }, 'sv', 5)!.servingAmount).toBe(125);
    expect(parseOffProduct({ ...barry, serving_size: '2 dl' }, 'sv', 5)!.servingAmount).toBeUndefined(); // another basis than the package
    expect(parseOffProduct(barry, 'sv', 5)!.servingAmount).toBeUndefined();
  });
  it('reads a model\'s helping only when it is a sensible amount', () => {
    expect(parsePortion({ amount: 15 })).toBe(15);
    for (const bad of [{ amount: 0 }, { amount: -5 }, { amount: 'x' }, { amount: 99999 }, {}, null]) expect(parsePortion(bad)).toBeUndefined();
  });
  it('keeps the printed ingredient list, in the language asked for when there is one', () => {
    expect(parseOffProduct({ ...barry, ingredients_text: 'Cherries, sugar' }, 'sv', 5)!.ingredients).toBe('Cherries, sugar');
    expect(parseOffProduct({ ...barry, ingredients_text: 'Cherries, sugar', ingredients_text_sv: 'Körsbär, socker' }, 'sv', 5)!.ingredients).toBe('Körsbär, socker');
    expect(parseOffProduct(barry, 'sv', 5)!.ingredients).toBeUndefined();
  });
  it('subtracts fibre from the carbohydrate of a product sold only in North America', () => {
    const us = { ...barry, countries_tags: ['en:united-states'], nutriments: { ...barry.nutriments, fiber_100g: 3 } };
    expect(parseOffProduct(us, 'sv', 5)!.per100g.CHO).toBe(10);
    expect(parseOffProduct({ ...us, countries_tags: ['en:united-states', 'en:sweden'] }, 'sv', 5)!.per100g.CHO).toBe(13);
  });
  it('retries with fewer words, then reads the best hits', async () => {
    const urls: string[] = [];
    const fetch = (async (url: string) => {
      urls.push(url);
      if (url.includes('/product/')) return Response.json({ product: barry });
      const q = new URL(url).searchParams.get('q');
      return Response.json({ hits: q === 'Körsbär' ? [{ code: barry.code, product_name: 'Körsbär', brands: ['xx:Bärry'] }, { code: 'bad', product_name: 'x' }] : [] });
    }) as unknown as typeof globalThis.fetch;
    const found = await new OpenFoodFacts({ fetch }).search({ brand: 'Barry!"', product: 'Körsbär' }, 'sv');
    expect(found.map((p) => p.barcode)).toEqual(['7311443210509']);
    expect(urls).toHaveLength(3);
    expect(decodeURIComponent(urls[0]!)).not.toContain('"');
  });
  it('treats a missing barcode as not found and a failure as an error', async () => {
    const status = (s: number) => (async () => new Response('{}', { status: s })) as unknown as typeof globalThis.fetch;
    expect(await new OpenFoodFacts({ fetch: status(404) }).byBarcode('1', 'sv')).toBeUndefined();
    await expect(new OpenFoodFacts({ fetch: status(500) }).byBarcode('1', 'sv')).rejects.toThrow('500');
  });
});

describe('packages from the model', () => {
  it('parses a package and ignores the empty fields of other food', () => {
    const base = { name: 'n', grams: 10, confidence: 1, kind: 'primitive' };
    const [a, b] = parseRecognition({ items: [{ ...base, packageProduct: 'Körsbär', packageBrand: 'Bärry', packageSize: '', packageCount: 1 }, { ...base, packageProduct: '', packageBrand: '', packageSize: '', packageCount: 0 }] });
    expect(a!.pack).toEqual({ product: 'Körsbär', brand: 'Bärry', count: 1 });
    expect(b!.pack).toBeUndefined();
  });
  it('drops a package size the words do not state', async () => {
    const reply = (packageSize: string) => (async () => Response.json({ choices: [{ message: { content: JSON.stringify({ items: [{ name: 'n', grams: 10, confidence: 1, kind: 'primitive', amountFrom: 'stated', packageProduct: 'P', packageBrand: '', packageSize, packageCount: 1 }] }) } }] })) as unknown as typeof globalThis.fetch;
    const size = async (s: string, text: string) => (await new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch: reply(s) }).recall({ text, images: [], locale: 'sv', hints: [] })).items[0]!.pack!.size;
    expect(await size('120 g', 'en bärry körsbär')).toBeUndefined();
    expect(await size('33 cl', 'en cola 33 cl')).toBe('33 cl');
    expect(await size('50.5 g', 'en bar på 50,5 g')).toBe('50.5 g');
  });
  it('asks for packages only when told to', async () => {
    let body: any;
    const fetch = (async (_: string, i: RequestInit) => ((body = JSON.parse(String(i.body))), Response.json({ choices: [{ message: { content: '{"items":[]}' } }] }))) as unknown as typeof globalThis.fetch;
    const m = new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch });
    const req = { image: { base64: '', mimeType: 'image/jpeg' as const }, locale: 'sv', hints: [] };
    await m.recognize({ ...req, packages: true });
    expect(body.messages[0].content).toContain('packageProduct');
    const item = body.response_format.json_schema.schema.properties.items.items;
    expect(item.required).toContain('packageCount');
    expect(item.required).not.toContain('amountFrom');
    await m.recognize(req);
    expect(body.messages[0].content).toBe(recognitionSystemPrompt('sv'));
  });
  it('reads a label, dropping a misread barcode and unreadable numbers', () => {
    expect(parseLabel({ product: 'Öl', brand: '', size: '33 cl', barcode: '7311443210508', per: '100ml', portion: '', kcal: 43, proteinG: null, fatG: 0, alcoholPercent: 5 })).toEqual({ product: 'Öl', size: '33 cl', per: '100ml', alcoholPercent: 5, nutrients: { ENERC_KCAL: 43, FAT: 0, ALC: expect.closeTo(3.945) } });
    expect(parseLabel({ product: 'Pepparkakor', per: '100g', kcal: 450, pieceGrams: 4.5 })).toMatchObject({ pieceGrams: 4.5 });
    expect(parseLabel({ product: 'Pepparkakor', per: '100g', kcal: 450, pieceGrams: null })).not.toHaveProperty('pieceGrams');
  });
  it('reads a Nutrition Facts panel as available carbohydrate and salt', () => {
    const r = parseLabel({ per: 'portion', portion: '30 g', nutritionFacts: true, kcal: 120, carbohydrateG: 22, fibreG: 4, saltG: null, sodiumMg: 200 });
    expect(r.nutrients).toEqual({ ENERC_KCAL: 120, CHO: 18, FIBT: 4, NACL: 0.5 });
    expect(parseLabel({ per: '100g', nutritionFacts: false, kcal: 120, carbohydrateG: 22, fibreG: 4 }).nutrients.CHO).toBe(22);
  });
});

describe('nutrient estimates', () => {
  it('keeps usable values by position and drops a food without plausible energy', async () => {
    const { parseEstimates } = await import('../src');
    const out = parseEstimates({ foods: [{ ENERC_KCAL: 250, PROT: 10, CHO: -1, VITC: 3 }, { ENERC_KCAL: 5000 }] }, 3);
    expect(out).toEqual([{ ENERC_KCAL: 250, PROT: 10, VITC: 4 }, undefined, undefined]); // vitamin C scaled by 1/0.75
  });
});

describe('estimated nutrients', () => {
  it('scales the vitamins and minerals up and leaves energy, macronutrients and salt alone', () => {
    const [e] = parseEstimates({ foods: [{ ENERC_KCAL: 200, PROT: 10, FAT: 5, NACL: 1, FIBT: 3, VITC: 30, CA: 100, ID: 0 }] }, 1);
    expect(MICRONUTRIENT_FACTOR).toBeCloseTo(1.3333);
    expect(e).toMatchObject({ ENERC_KCAL: 200, PROT: 10, FAT: 5, NACL: 1, FIBT: 3, VITC: 40, CA: 133.333, ID: 0 });
  });
});

describe('restaurant items', () => {
  it('are kept although their number is no barcode', () => {
    const p = parseOffProduct({ code: '2000000148096', product_name: 'Fries, Medium', brands: "McDonald's", nutriments: { 'energy-kcal_100g': 296 }, serving_quantity: 114 }, 'sv', 1);
    expect(p).toMatchObject({ id: 'product:2000000148096', servingAmount: 114 });
    expect(p).not.toHaveProperty('barcode');
  });
});
