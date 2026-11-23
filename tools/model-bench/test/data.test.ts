import { describe, expect, it } from 'vitest';
import { parseCsvLine, parseDishMetadata, parseIngredientsMetadata } from '../src/csv';
import { ingredientBucket, makeRng, pickSubset, stratifiedOrder } from '../src/sample';
import { parseArgs, parseEnvValue, num, flag } from '../src/cli';
import { buildEstimate, estimateCallCost, formatEstimate, parseModelList } from '../src/pricing';
import type { TruthDish } from '../src/csv';

describe('csv', () => {
  it('parses quoted fields', () => {
    expect(parseCsvLine('a,"b,c",d,"x""y"')).toEqual(['a', 'b,c', 'd', 'x"y']);
  });

  it('parses a dish row with repeating groups of 7 and ignores any num_ingrs-like count', () => {
    const text = [
      'dish_1,300.5,200,10,20,30,ingr_1,rice,100,130,1,28,2,ingr_2,chicken breast,100,170.5,9,0,28',
      'dish_2,50,40,1,2,3,ingr_3,egg,40,50,1,2,3',
      '',
      'bad,row',
    ].join('\n');
    const dishes = parseDishMetadata(text);
    expect(dishes).toHaveLength(2);
    expect(dishes[0]).toMatchObject({ id: 'dish_1', kcal: 300.5, mass: 200, fat: 10, carb: 20, protein: 30 });
    expect(dishes[0]!.ingredients).toEqual([
      { id: 'ingr_1', name: 'rice', grams: 100, kcal: 130, fat: 1, carb: 28, protein: 2 },
      { id: 'ingr_2', name: 'chicken breast', grams: 100, kcal: 170.5, fat: 9, carb: 0, protein: 28 },
    ]);
    expect(dishes[1]!.ingredients).toHaveLength(1);
  });

  it('drops a trailing incomplete group', () => {
    const [d] = parseDishMetadata('dish_1,1,1,1,1,1,ingr_1,rice,1,1,1,1,1,ingr_2,oops,5');
    expect(d!.ingredients.map((i) => i.name)).toEqual(['rice']);
  });

  it('parses the ingredient table after its header', () => {
    const t = 'ingr,id,cal/g,fat(g),carb(g),protein(g)\nchicken,ingr_1,1.65,0.03,0,0.31\nrice,ingr_2,1.3,0,0.28,0.02\n';
    expect(parseIngredientsMetadata(t)).toEqual([
      { id: 'ingr_1', name: 'chicken', kcalPerGram: 1.65 },
      { id: 'ingr_2', name: 'rice', kcalPerGram: 1.3 },
    ]);
  });
});

const dish = (i: number, kcal: number, nIngr: number, mass = 100): TruthDish => ({
  id: `dish_${String(i).padStart(3, '0')}`,
  kcal,
  mass,
  fat: 0,
  carb: 0,
  protein: 0,
  ingredients: Array.from({ length: nIngr }, (_, k) => ({ id: `i${k}`, name: `n${k}`, grams: 10, kcal: 1, fat: 0, carb: 0, protein: 0 })),
});

describe('sampling', () => {
  const pool = Array.from({ length: 90 }, (_, i) => dish(i, 50 + i * 7, [1, 3, 6][i % 3]!));

  it('is deterministic for a seed and differs across seeds', () => {
    const a = stratifiedOrder(pool, 1).map((d) => d.id);
    expect(stratifiedOrder([...pool].reverse(), 1).map((d) => d.id)).toEqual(a);
    expect(stratifiedOrder(pool, 2).map((d) => d.id)).not.toEqual(a);
  });

  it('filters insane dishes', () => {
    const order = stratifiedOrder([dish(1, 100, 2, 29), dish(2, 100, 0), dish(3, 100, 2)], 1);
    expect(order.map((d) => d.id)).toEqual(['dish_003']);
  });

  it('buckets ingredient counts as 1, 2-4, 5+', () => {
    expect([1, 2, 4, 5, 9].map(ingredientBucket)).toEqual([0, 1, 1, 2, 2]);
  });

  it('deals strata round-robin so a prefix is balanced', () => {
    const first9 = stratifiedOrder(pool, 1).slice(0, 9);
    const terciles = new Set(first9.map((d) => Math.floor(((d.kcal - 50) / 7 / 90) * 3)));
    const buckets = new Set(first9.map((d) => ingredientBucket(d.ingredients.length)));
    expect(terciles.size).toBe(3);
    expect(buckets.size).toBe(3);
  });

  it('draws a reproducible subset', () => {
    const ids = pool.map((d) => d.id);
    expect(pickSubset(ids, 5, 1)).toEqual(pickSubset(ids, 5, 1));
    expect(new Set(pickSubset(ids, 5, 1)).size).toBe(5);
  });

  it('rng stays in [0, 1)', () => {
    const r = makeRng(7);
    for (let i = 0; i < 100; i++) expect(r()).toBeGreaterThanOrEqual(0);
  });
});

describe('cli', () => {
  it('parses flags', () => {
    const a = parseArgs(['--budget', '5', '--estimate-only', '--models=a,b']);
    expect(num(a, 'budget', 10)).toBe(5);
    expect(flag(a, 'estimate-only')).toBe(true);
    expect(a.flags.get('models')).toBe('a,b');
    expect(num(a, 'dishes', 80)).toBe(80);
  });

  it('reads an .env value', () => {
    const t = '# c\nOTHER=1\nexport OPENROUTER_API_KEY="abc"\n';
    expect(parseEnvValue(t, 'OPENROUTER_API_KEY')).toBe('abc');
    expect(parseEnvValue(t, 'MISSING')).toBeUndefined();
  });
});

describe('pricing', () => {
  const list = parseModelList({
    data: [
      { id: 'a/vision', pricing: { prompt: '0.000001', completion: '0.000004' }, architecture: { input_modalities: ['text', 'image'] } },
      { id: 'b/text', pricing: { prompt: '0.000001', completion: '0.000001' }, architecture: { input_modalities: ['text'] } },
    ],
  });

  it('estimates 1,500 input and 150 output tokens', () => {
    expect(estimateCallCost(list.get('a/vision'))).toBeCloseTo(1500e-6 + 150 * 4e-6, 10);
    expect(estimateCallCost(undefined)).toBeUndefined();
  });

  it('flags unknown and text-only models and renders a table', () => {
    const rows = buildEstimate(['a/vision', 'b/text', 'c/none'], 100, list);
    expect(rows.map((r) => r.note)).toEqual(['', 'no image input', 'not in /models list']);
    const text = formatEstimate(rows, 0.1);
    expect(text).toContain('a/vision');
    expect(text).toContain('below the estimate');
  });
});
