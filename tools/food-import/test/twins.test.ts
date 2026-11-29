import { describe, expect, it } from 'vitest';
import type { MappedFood } from '../src/map';
import { markTwins } from '../src/twins';

const food = (id: string): MappedFood => ({
  id,
  source: id.startsWith('usda') ? 'usda' : 'lmv',
  scientificName: null,
  per100g: { ENERC_KCAL: 40 },
  wastePercent: null,
  names: { sv: id, en: id },
  category: { sv: null, en: null },
  origin: { sv: 'source', en: 'source' },
});

describe('markTwins', () => {
  it('marks a USDA food with the Swedish food the cached answer names', () => {
    const marked = markTwins([food('lmv:1')], [food('usda:1'), food('usda:2'), food('usda:3')], { 'usda:1': 'lmv:1', 'usda:2': null });
    expect(marked.map((f) => f.twinOf)).toEqual(['lmv:1', undefined, undefined]);
  });

  it('ignores an answer naming a food that is no longer there', () => {
    expect(markTwins([food('lmv:1')], [food('usda:1')], { 'usda:1': 'lmv:9' })[0]!.twinOf).toBeUndefined();
  });
});
