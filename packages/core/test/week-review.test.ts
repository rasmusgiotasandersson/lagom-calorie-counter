import { describe, expect, it } from 'vitest';
import { summaryFingerprint, weekOf, weekSummary, weekToDate, type Food, type LocalDay, type Lookup, type Meal, type NutrientVector, type WeekSummaryInput } from '../src';

const food = (id: string, per100g: NutrientVector): Food => ({ id, source: 'user', names: { sv: id }, per100g });
// Bread: 250 kcal, 9 g protein, 3 g fat, 45 g carbs, 6 g fibre, 1 g salt per 100 g. Cheese has no fibre or salt value.
const foods = new Map([
  ['bread', food('bread', { ENERC_KCAL: 250, PROT: 9, FAT: 3, FASAT: 1, CHO: 45, FIBT: 6, NACL: 1 })],
  ['rice', food('rice', { ENERC_KCAL: 130, PROT: 2.7, FAT: 0.3, CHO: 28, FIBT: 0.4, NACL: 0 })],
  ['cheese', food('cheese', { ENERC_KCAL: 350, PROT: 25, FAT: 28, FASAT: 18, CHO: 0 })],
]);
const lookup: Lookup = { foods, recipes: new Map() };
const week = weekOf('2026-11-27', 5);
const meal = (day: LocalDay, items: [string, number][]): Meal => ({
  id: `${day}-${items[0]![0]}`,
  createdAt: 0,
  updatedAt: 0,
  eatenAt: 0,
  day,
  items: items.map(([f, grams], i) => ({ id: `${day}-${i}`, label: f, grams, via: 'live', loggedAt: 0, ref: { kind: 'food', foodId: f } })),
});
const input = (over: Partial<WeekSummaryInput>): WeekSummaryInput => ({
  week,
  firstDay: week[0]!,
  meals: week.map((d) => meal(d, [['bread', 800]])),
  completed: new Set(week),
  lookup,
  trend: [],
  sex: 'male',
  ageYears: 40,
  ...over,
});

describe('weekSummary', () => {
  it('compares complete days with the recommendations', () => {
    const s = weekSummary(input({}));
    expect(s.avgKcal).toBeCloseTo(2000);
    const by = new Map(s.measures.map((m) => [m.id, m]));
    expect(by.get('protein')).toMatchObject({ unit: 'E%', status: 'ok' });
    expect(by.get('protein')!.value).toBeCloseTo((72 * 4 * 100) / 2000);
    expect(by.get('carbs')!.value).toBeCloseTo(72);
    expect(by.get('carbs')!.status).toBe('high');
    // 48 g fibre against 3 g per MJ of 8.37 MJ
    expect(by.get('fibre')).toMatchObject({ unit: 'g', status: 'ok' });
    expect(by.get('fibre')!.low).toBeCloseTo(3 * 8.368);
    expect(by.get('salt')!.status).toBe('high');
    expect(by.has('freeSugars')).toBe(false);
  });
  it('needs three complete days for nutrients, and averages calories over every logged day', () => {
    const s = weekSummary(input({ completed: new Set(week.slice(0, 2)), meals: [meal(week[0]!, [['bread', 800]]), meal(week[1]!, [['bread', 400]])] }));
    expect(s.measures).toEqual([]);
    expect(s.loggedDays).toBe(2);
    expect(s.avgKcal).toBeCloseTo(1500);
  });
  it('leaves out a nutrient that too much of the energy has no value for', () => {
    // Cheese is 350 of 1350 kcal a day: fibre is known for 74% of the energy.
    const s = weekSummary(input({ meals: week.map((d) => meal(d, [['bread', 400], ['cheese', 100]])) }));
    const ids = s.measures.map((m) => m.id);
    expect(ids).toContain('protein');
    expect(ids).not.toContain('fibre');
  });
  it('lists foods of complete days by energy, and reads the trend across the week', () => {
    const s = weekSummary(input({ completed: new Set(week.slice(0, 3)), meals: week.map((d) => meal(d, [['bread', 100], ['cheese', 100]])), trend: [{ day: week[0]!, kg: 85 }, { day: '2026-12-04', kg: 84.6 }] }));
    expect(s.foods.map((f) => f.name)).toEqual(['cheese', 'bread']);
    expect(s.foods[0]!.grams).toBe(300);
    expect(s.trendChangeKg).toBeCloseTo(-0.4);
  });
  it('judges vitamins and minerals against the average requirement and the recommended intake, by sex and age', () => {
    // 800 g of this a day: 8 mg iron, 4 µg vitamin D, 120 mg vitamin C.
    const v = new Map([['v', food('v', { ENERC_KCAL: 250, PROT: 9, FAT: 3, CHO: 45, FE: 1, VITD: 0.5, VITC: 15 })]]);
    const at = (sex: 'female' | 'male', ageYears: number) => {
      const s = weekSummary(input({ lookup: { foods: v, recipes: new Map() }, meals: week.map((d) => meal(d, [['v', 800]])), sex, ageYears }));
      return new Map(s.measures.map((m) => [m.id, m]));
    };
    // Iron: a woman of 30 needs 15 (AR 9), so 8 is low; at 60 she needs 8 (AR 6); a man needs 9 (AR 7), so 8 is under.
    expect(at('female', 30).get('iron')).toMatchObject({ group: 'mineral', unit: 'mg', low: 15, ar: 9, status: 'low' });
    expect(at('female', 60).get('iron')!.status).toBe('ok');
    expect(at('male', 30).get('iron')).toMatchObject({ low: 9, ar: 7, status: 'under' });
    // Vitamin D under AR 7.5; vitamin C above a man's 110.
    expect(at('male', 30).get('vitD')).toMatchObject({ unit: 'µg', status: 'low' });
    expect(at('male', 30).get('vitC')!.status).toBe('ok');
  });
  it('names the foods a nutrient mostly came from', () => {
    // Per day: 400 g bread gives 36 g protein, 100 g cheese 25 g.
    const s = weekSummary(input({ meals: week.map((d) => meal(d, [['bread', 400], ['cheese', 100]])) }));
    expect(s.measures.find((m) => m.id === 'protein')!.sources.map((x) => x.name)).toEqual(['bread', 'cheese']);
    expect(s.measures.find((m) => m.id === 'protein')!.sources[0]!.share).toBeCloseTo(36 / (36 + 25));
  });
  it('lists what too little of the energy has a value for, and needs every part of a sum', () => {
    const s = weekSummary(input({}));
    // Bread has no omega-3 parts, vitamins or minerals other than salt.
    expect(s.unknown).toEqual(expect.arrayContaining(['omega3', 'vitD', 'iron', 'freeSugars']));
    expect(s.unknown).not.toContain('protein');
    const partial = new Map([['f', food('f', { ENERC_KCAL: 900, FAT: 100, 'F18:3': 2, 'F20:5': 1 })]]);
    const t = weekSummary(input({ lookup: { foods: partial, recipes: new Map() }, meals: week.map((d) => meal(d, [['f', 200]])) }));
    expect(t.unknown).toContain('omega3');
  });
  it('asks for new advice only when what the model sees changes', () => {
    const a = weekSummary(input({}));
    expect(summaryFingerprint(weekSummary(input({ target: 2500 })))).toBe(summaryFingerprint(a));
    expect(summaryFingerprint(weekSummary(input({ meals: week.map((d) => meal(d, [['bread', 600]])) })))).not.toBe(summaryFingerprint(a));
  });
});

describe('weekToDate', () => {
  const some = week.slice(0, 2);
  it('counts every logged day, complete or not, and says when it is too early to mean much', () => {
    const s = weekToDate(input({ meals: some.map((d) => meal(d, [['bread', 800]])), completed: new Set([some[0]!]) }));
    expect(s.loggedDays).toBe(2);
    expect(s.completeDays).toBe(1);
    expect(s.representative).toBe(false);
    expect(s.measures.length).toBeGreaterThan(0);
  });
  it('marks a shortfall as provisional while a logged day is not complete, and a share or an excess as final', () => {
    const s = weekToDate(input({ meals: some.map((d) => meal(d, [['rice', 1500]])), completed: new Set([some[0]!]) }));
    const by = new Map(s.measures.map((m) => [m.id, m]));
    // 1950 kcal of rice has 6 g fibre against 3 g per MJ (about 24 g): a shortfall on an unfinished day.
    expect(by.get('fibre')).toMatchObject({ status: 'low', provisional: true });
    expect(by.get('carbs')).toMatchObject({ status: 'high', provisional: false });
  });
  it('is final when every logged day is complete, and representative from three days', () => {
    const three = week.slice(0, 3);
    const s = weekToDate(input({ meals: three.map((d) => meal(d, [['bread', 800]])), completed: new Set(three) }));
    expect(s.representative).toBe(true);
    expect(s.measures.every((m) => !m.provisional)).toBe(true);
  });
  it('averages over logged days, so an unlogged day does not lower it', () => {
    const s = weekToDate(input({ meals: [meal(week[0]!, [['bread', 800]])], completed: new Set([week[0]!]) }));
    expect(new Map(s.measures.map((m) => [m.id, m])).get('carbs')!.value).toBeCloseTo(72);
  });
  it('leaves the review as it was', () => {
    expect(weekSummary(input({ completed: new Set(some) })).measures).toEqual([]);
  });
});
