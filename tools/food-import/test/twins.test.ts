import { describe, expect, it } from 'vitest';
import type { MappedFood } from '../src/map';
import { dropTwins, twinKey } from '../src/twins';

const food = (id: string, sv: string, kcal: number): MappedFood => ({
  id,
  source: id.startsWith('usda') ? 'usda' : 'lmv',
  scientificName: null,
  per100g: { ENERC_KCAL: kcal },
  wastePercent: null,
  names: { sv, en: sv },
  category: { sv: null, en: null },
  origin: { sv: 'source', en: 'source' },
});

describe('twinKey', () => {
  it('ignores order, commas and raw', () => {
    expect(twinKey('Morot, rå')).toBe(twinKey('Morot'));
    expect(twinKey('Lamm, lever, rått')).toBe(twinKey('Lamm lever rå'));
    expect(twinKey('Anka, med skinn, rå')).toBe(twinKey('Anka rå m. skinn'));
  });

  it('keeps med and utan with their word', () => {
    expect(twinKey('Potatis, bakad, utan skal, med salt')).not.toBe(twinKey('Potatis m. skal bakad u. salt'));
    expect(twinKey('Potatis, bakad, med skal, utan salt')).toBe(twinKey('Potatis m. skal bakad u. salt'));
  });

  it('keeps every other word', () => {
    expect(twinKey('Cashewnötter, råa')).not.toBe(twinKey('Cashewnötter rostade u. salt'));
  });
});

describe('dropTwins', () => {
  it('drops a USDA food that repeats a Swedish one, keeps the rest', () => {
    const lmv = [food('lmv:1', 'Morot', 36), food('lmv:2', 'Ärtskott', 23)];
    const usda = [food('usda:1', 'Morot, rå', 42), food('usda:2', 'Ärtskott, råa', 124), food('usda:3', 'Manchego', 390)];
    const { kept, dropped } = dropTwins(lmv, usda);
    expect(dropped.map((d) => [d.usda.id, d.twin.id])).toEqual([['usda:1', 'lmv:1']]);
    expect(kept.map((f) => f.id)).toEqual(['usda:2', 'usda:3']);
  });

  it('counts small energies as close', () => {
    expect(dropTwins([food('lmv:1', 'Te bryggt', 0)], [food('usda:1', 'Te, bryggt', 1)]).dropped).toHaveLength(1);
  });
});
