import { describe, expect, it } from 'vitest';
import type { Food, Lookup, Meal, Profile, WeightEntry } from '@scc/core';
import { assembleHome } from '../plan';
import { exportRows, toCsv } from '../export';

const food: Food = { id: 'f', source: 'lmv', names: { en: 'f' }, per100g: { ENERC_KCAL: 250, PROT: 10.04 } };
const lookup: Lookup = { foods: new Map([['f', food]]), recipes: new Map() };
const meal = (day: string, grams: number): Meal => ({
  id: day + grams, createdAt: 1, updatedAt: 1, eatenAt: 1, day,
  items: [{ id: 'i', label: 'x', grams, via: 'live', loggedAt: 1, ref: { kind: 'food', foodId: 'f' } }],
});
const weigh = (day: string, kg: number, measuredAt: number, morning: boolean): WeightEntry => ({ id: day + measuredAt, createdAt: 1, updatedAt: 1, measuredAt, day, morning, kg });
const profile: Profile = { sex: 'male', birthYear: 1985, heightCm: 180, activityText: '', activity: { work: 'seated', sessions: [] } };
const home = (over: Partial<Parameters<typeof assembleHome>[0]>) =>
  assembleHome({ today: '2026-11-24', prefs: { switchMinutes: 240, weekStart: 1 }, profile, goalRate: undefined, weights: [], meals: [], lookup, completedDays: [], firstDay: undefined, savedWeekTarget: undefined, ...over });

describe('exportRows', () => {
  it('is empty with nothing logged', () => {
    expect(exportRows(home({}))).toEqual([]);
  });

  it('has one row per day from the first meal or weigh-in to today, gaps included', () => {
    const rows = exportRows(home({
      meals: [meal('2026-11-22', 200), meal('2026-11-22', 100), meal('2026-11-24', 400)],
      weights: [weigh('2026-11-21', 80.123, 5, false), weigh('2026-11-21', 80.5, 9, true), weigh('2026-11-21', 79.9, 7, true)],
      completedDays: ['2026-11-22'],
      firstDay: '2026-11-22',
    }));
    expect(rows.map((r) => r.day)).toEqual(['2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24']);
    // The first weigh-in before eating wins over an earlier one after eating and a later morning one.
    expect(rows[0]).toMatchObject({ kcal: '', complete: '0', weight_kg: '79.9', weight_morning: '1' });
    expect(rows[1]).toMatchObject({ kcal: '750', protein_g: '30.1', complete: '1', weight_kg: '', weight_morning: '' });
    expect(rows[2]).toMatchObject({ kcal: '', complete: '0' });
    // The trend runs from the first weigh-in.
    expect(rows.every((r) => r.trend_kg !== '')).toBe(true);
  });

  it('leaves the trend empty until the plan can be made', () => {
    const rows = exportRows(home({ profile: undefined, meals: [meal('2026-11-24', 100)] }));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.trend_kg).toBe('');
  });
});

describe('toCsv', () => {
  it('writes a header and one line per row, with a decimal point whatever the language', () => {
    const csv = toCsv(exportRows(home({ meals: [meal('2026-11-24', 100)], weights: [weigh('2026-11-24', 80.25, 1, true)] })));
    const [header, line] = csv.trim().split('\n');
    expect(header).toBe('day,kcal,protein_g,fat_g,carbs_g,fibre_g,alcohol_g,complete,weight_kg,weight_morning,trend_kg');
    expect(line).toMatch(/^2026-11-24,250,10,0,0,0,0,0,80.25,1,\d+(\.\d+)?$/);
  });
});
