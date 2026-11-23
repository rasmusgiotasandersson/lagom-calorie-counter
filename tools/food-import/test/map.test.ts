import { describe, expect, it } from 'vitest';
import { convertUnit, mapCategory, mapFood, mapNutrients, newStats, type ApiNutrientValue } from '../src/map';

const v = (euroFIRkod: string, enhet: string, varde: number | null | undefined, vardetypkod = 'BE'): ApiNutrientValue => ({
  euroFIRkod,
  enhet,
  vardetypkod,
  ...(varde === undefined ? {} : { varde }),
});

describe('mapNutrients', () => {
  it('splits ENERC into kcal and kJ by unit', () => {
    const { per100g } = mapNutrients([v('ENERC', 'kJ', 3700), v('ENERC', 'kcal', 884)]);
    expect(per100g).toEqual({ ENERC_KJ: 3700, ENERC_KCAL: 884 });
  });

  it('renames THIACLHCL and keeps vitamin A and niacin equivalents in canonical units', () => {
    const { per100g } = mapNutrients([v('THIACLHCL', 'mg', 0.1), v('VITA', 'RE/µg', 12), v('NIAEQ', 'NE/mg', 4.5)]);
    expect(per100g).toEqual({ THIA: 0.1, VITA: 12, NIAEQ: 4.5 });
  });

  it('stores WASTE outside the nutrient vector', () => {
    expect(mapNutrients([v('WASTE', '%', 35), v('FAT', 'g', 1)])).toEqual({ per100g: { FAT: 1 }, wastePercent: 35 });
    expect(mapNutrients([v('FAT', 'g', 1)]).wastePercent).toBeNull();
  });

  it('omits missing values and keeps measured zeros', () => {
    const stats = newStats();
    const { per100g } = mapNutrients(
      [v('FAT', 'g', null), v('PROT', 'g', undefined), v('ZN', 'mg', 0, 'BL'), v('FE', 'mg', 0, 'TR'), v('CA', 'mg', 0, 'LZ')],
      stats,
    );
    expect(per100g).toEqual({ ZN: 0, FE: 0, CA: 0 });
    expect(per100g).not.toHaveProperty('FAT');
    expect(stats.unknownValues.get('FAT')).toBe(1);
  });

  it('treats a zero of unknown value type as unknown but keeps a nonzero one', () => {
    const { per100g } = mapNutrients([v('VITD', 'µg', 0, 'N'), v('CHORL', 'mg', 2, 'N'), v('VITB6', 'mg', 0, 'X')]);
    expect(per100g).toEqual({ CHORL: 2 });
  });

  it('skips and counts codes without a NutrientId', () => {
    const stats = newStats();
    const { per100g } = mapNutrients([v('WHOLE_x', 'g', 0), v('WHOLE_x', 'g', 0), v('VITD_x', 'µg', 1), v('FAT', 'g', 2)], stats);
    expect(per100g).toEqual({ FAT: 2 });
    expect(Object.fromEntries(stats.skippedCodes)).toEqual({ WHOLE_x: 2, VITD_x: 1 });
  });

  it('fails loudly on an unconvertible unit', () => {
    expect(() => mapNutrients([v('FAT', 'ml', 1)])).toThrow(/No conversion/);
    expect(() => mapNutrients([v('ENERC', 'cal', 1)])).toThrow(/ENERC/);
  });
});

describe('convertUnit', () => {
  it('converts metric mass units', () => {
    expect(convertUnit('K', 1, 'g', 'mg')).toBeCloseTo(1000);
    expect(convertUnit('SE', 2, 'mg', 'µg')).toBeCloseTo(2000);
    expect(convertUnit('CA', 500, 'µg', 'mg')).toBeCloseTo(0.5);
    expect(convertUnit('FAT', 3, 'g', 'g')).toBe(3);
  });
});

describe('mapFood', () => {
  it('assembles a food with names, categories and scientific name', () => {
    const f = mapFood({
      summary: { nummer: 1, namn: ' Nöt talg ', vetenskapligtNamn: 'Bos taurus' },
      nameEn: 'Beef tallow',
      nutrients: [v('ENERC', 'kcal', 884), v('FAT', 'g', 100), v('WASTE', '%', 0)],
      classSv: [{ typ: 'LanguaL', kod: 'x' }, { typ: 'Huvudgrupp', kod: 'Övrigt fett' }],
      classEn: [{ typ: 'Main group', kod: 'Other fats' }],
    });
    expect(f).toMatchObject({
      id: 'lmv:1',
      scientificName: 'Bos taurus',
      wastePercent: 0,
      names: { sv: 'Nöt talg', en: 'Beef tallow' },
      category: { sv: 'Övrigt fett', en: 'Other fats' },
      per100g: { ENERC_KCAL: 884, FAT: 100 },
    });
  });

  it('returns null category when there is no main group', () => {
    expect(mapCategory([{ typ: 'FoodEx2', kod: 'A037X' }])).toBeNull();
  });
});
