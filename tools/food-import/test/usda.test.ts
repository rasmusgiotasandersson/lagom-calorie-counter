import { describe, expect, it } from 'vitest';
import { hasBrand, leftOutReason, mapUsdaFood, mapUsdaNutrients, newUsdaStats, selectFoods, type UsdaFood, type UsdaNutrient } from '../src/usda';

const n = (number: string, amount: number | null | undefined, unitName = 'g'): UsdaNutrient => ({
  nutrient: { number, unitName },
  ...(amount === undefined ? {} : { amount }),
});

const food = (fdcId: number, description: string, category = 'Vegetables and Vegetable Products', foodNutrients: UsdaNutrient[] = []): UsdaFood => ({
  fdcId,
  description,
  foodCategory: { description: category },
  foodNutrients,
});

describe('hasBrand', () => {
  it('flags brands written in capitals', () => {
    expect(hasBrand('HORMEL, Cure 81 Ham')).toBe(true);
    expect(hasBrand('Snacks, KRAFT, CORNNUTS, plain')).toBe(true);
    expect(hasBrand("DENNY'S, french fries")).toBe(true);
    expect(hasBrand('Beverages, ABBOTT, ENSURE PLUS, ready-to-drink')).toBe(true);
  });

  it('flags known brands written in ordinary case', () => {
    expect(hasBrand('Pillsbury Golden Layer Buttermilk Biscuits, refrigerated dough')).toBe(true);
    expect(hasBrand('Cake, pound, Bimbo Bakeries USA, Panque Casero')).toBe(true);
  });

  it('keeps short tokens, acronyms and ordinary words', () => {
    expect(hasBrand('Beef, ground, NFS')).toBe(false);
    expect(hasBrand("Pears, raw (Includes foods for USDA's Food Distribution Program)")).toBe(false);
    expect(hasBrand('Milk, UHT, whole')).toBe(false);
    expect(hasBrand('Cheese, blue')).toBe(false);
    expect(hasBrand('Spices, pepper, black')).toBe(false);
    expect(hasBrand('Seaweed, Canadian Cultivated EMI-TSUNOMATA, dry')).toBe(false);
  });
});

describe('leftOutReason', () => {
  const sr = (description: string, category: string) => ({ ...food(1, description, category), dataset: 'sr-legacy' as const });

  it('leaves out fast, restaurant and baby foods of SR Legacy', () => {
    expect(leftOutReason(sr('Pizza', 'Fast Foods'))).toBe('category');
    expect(leftOutReason(sr('Beans', 'Restaurant Foods'))).toBe('category');
    expect(leftOutReason(sr('Applesauce', 'Baby Foods'))).toBe('category');
    expect(leftOutReason(sr('Apples, raw', 'Fruits and Fruit Juices'))).toBeNull();
  });

  it('keeps a restaurant dish of Foundation Foods', () => {
    expect(leftOutReason({ ...food(2, 'Restaurant, Latino, tamale, pork', 'Restaurant Foods'), dataset: 'foundation' })).toBeNull();
  });

  it('leaves out infant formula and brands', () => {
    expect(leftOutReason(sr('Infant formula, ready-to-feed', 'Dairy and Egg Products'))).toBe('infant formula');
    expect(leftOutReason(sr('KRAFT, mayonnaise', 'Fats and Oils'))).toBe('brand');
  });
});

describe('selectFoods', () => {
  it('prefers a Foundation food over an SR Legacy food with the same description, ignoring case', () => {
    const { kept, leftOut } = selectFoods([food(10, 'Kale, raw')], [food(20, 'kale, Raw'), food(21, 'Carrots, raw')]);
    expect(kept.map((f) => f.fdcId)).toEqual([10, 21]);
    expect(leftOut.get('duplicate')).toBe(1);
  });

  it('counts what is left out by reason', () => {
    const { kept, leftOut } = selectFoods(
      [],
      [food(1, 'Pizza', 'Fast Foods'), food(2, 'Infant formula, powder', 'Dairy and Egg Products'), food(3, 'HORMEL, ham', 'Pork Products'), food(4, 'Apples, raw')],
    );
    expect(kept.map((f) => f.fdcId)).toEqual([4]);
    expect(Object.fromEntries(leftOut)).toEqual({ category: 1, 'infant formula': 1, brand: 1 });
  });
});

describe('mapUsdaNutrients', () => {
  it('subtracts fibre from carbohydrate by difference', () => {
    const v = mapUsdaNutrients([n('203', 2), n('204', 1), n('205', 20), n('291', 5)], 'Vegetables and Vegetable Products');
    expect(v.CHO).toBe(15);
    expect(v.FIBT).toBe(5);
  });

  it('never goes below zero when fibre exceeds the difference', () => {
    expect(mapUsdaNutrients([n('205', 3), n('291', 4)], null).CHO).toBe(0);
  });

  it('leaves carbohydrate unknown when fibre is unknown, unless the food has none', () => {
    const stats = newUsdaStats();
    expect(mapUsdaNutrients([n('205', 20)], 'Vegetables and Vegetable Products', stats)).not.toHaveProperty('CHO');
    expect(stats.carbUnknown).toBe(1);
    expect(mapUsdaNutrients([n('205', 3.2)], 'Dairy and Egg Products').CHO).toBe(3.2);
    expect(mapUsdaNutrients([n('205', 0.4)], 'Spices and Herbs').CHO).toBe(0.4);
  });

  it('takes carbohydrate by summation as it is, since it excludes fibre', () => {
    expect(mapUsdaNutrients([n('205.2', 12), n('291', 3)], null).CHO).toBe(12);
  });

  it('recomputes energy with the EU factors', () => {
    // 4*10 + 9*5 + 4*(30-10) + 2*10 + 7*2 = 40 + 45 + 80 + 20 + 14
    const v = mapUsdaNutrients([n('203', 10), n('204', 5), n('205', 30), n('291', 10), n('221', 2), n('208', 999, 'kcal')], null);
    expect(v.ENERC_KCAL).toBe(199);
    expect(v.ENERC_KJ).toBe(832.6);
  });

  it('treats missing fibre and alcohol as zero in the energy sum once carbohydrate is known', () => {
    const v = mapUsdaNutrients([n('203', 1), n('204', 1), n('205', 0.9)], null);
    expect(v.ENERC_KCAL).toBe(16.6);
  });

  it("falls back to USDA's own energy when a macronutrient is unknown", () => {
    const stats = newUsdaStats();
    const v = mapUsdaNutrients([n('203', 5), n('208', 120, 'kcal'), n('268', 502, 'kJ')], null, stats);
    expect(v.ENERC_KCAL).toBe(120);
    expect(v.ENERC_KJ).toBe(502.1);
    expect(stats.energyFromUsda).toBe(1);
    expect(mapUsdaNutrients([n('958', 77, 'kcal')], null).ENERC_KCAL).toBe(77);
  });

  it('gives no energy when nothing allows it', () => {
    const stats = newUsdaStats();
    expect(mapUsdaNutrients([n('203', 5)], null, stats)).not.toHaveProperty('ENERC_KCAL');
    expect(stats.energyMissing).toBe(1);
  });

  it('keeps missing nutrients missing and measured zeros as zeros', () => {
    const v = mapUsdaNutrients([n('301', 0, 'mg'), n('303', null, 'mg'), n('306', undefined, 'mg')], null);
    expect(v).toEqual({ CA: 0 });
  });

  it('converts units and derives salt from sodium', () => {
    const v = mapUsdaNutrients([n('307', 400, 'mg'), n('405', 500, 'µg'), n('301', 0.1, 'g'), n('328', 2, 'µg')], null);
    expect(v.NA).toBe(400);
    expect(v.NACL).toBe(1);
    expect(v.RIBF).toBe(0.5);
    expect(v.CA).toBe(100);
    expect(v.VITD).toBe(2);
  });

  it('skips and counts a nutrient whose unit cannot be converted', () => {
    const stats = newUsdaStats();
    expect(mapUsdaNutrients([n('301', 5, 'IU')], null, stats)).not.toHaveProperty('CA');
    expect(stats.unitSkips.get('CA: IU')).toBe(1);
  });

  it('uses the alternative Foundation numbers and vitamin D in International Units', () => {
    const v = mapUsdaNutrients([n('298', 4), n('293', 2), n('269.3', 1.5), n('324', 40, 'IU')], null);
    expect(v).toMatchObject({ FAT: 4, FIBT: 2, SUGAR: 1.5, VITD: 1 });
  });

  it('maps vitamin A, retinol and beta-carotene as micrograms', () => {
    expect(mapUsdaNutrients([n('320', 100, 'µg'), n('319', 90, 'µg'), n('321', 40, 'µg')], null)).toMatchObject({ VITA: 100, RETOL: 90, CARTBTOT: 40 });
  });
});

describe('mapUsdaFood', () => {
  const translations = {
    names: { '5': { en: 'Cheese, blue', sv: 'Ost, blåmögel' } },
    categories: { 'Dairy and Egg Products': 'Mejeri och ägg' },
  };

  it('assembles a food with an id, English source names and a machine-translated Swedish name', () => {
    const f = mapUsdaFood({ ...food(5, ' Cheese, blue ', 'Dairy and Egg Products', [n('203', 21)]), dataset: 'sr-legacy' }, translations);
    expect(f).toMatchObject({
      id: 'usda:5',
      source: 'usda',
      names: { sv: 'Ost, blåmögel', en: 'Cheese, blue' },
      category: { sv: 'Mejeri och ägg', en: 'Dairy and Egg Products' },
      origin: { sv: 'machine', en: 'source' },
    });
  });

  it('gives no Swedish name when there is no cached translation, or it is for another wording', () => {
    expect(mapUsdaFood({ ...food(6, 'Cheese, brie'), dataset: 'sr-legacy' }, translations).names.sv).toBeNull();
    expect(mapUsdaFood({ ...food(5, 'Cheese, blue, crumbled'), dataset: 'sr-legacy' }, translations).names.sv).toBeNull();
  });
});
