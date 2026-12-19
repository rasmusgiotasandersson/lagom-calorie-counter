import { describe, expect, it } from 'vitest';
import type { Food, Lookup, Meal, Profile, WeightEntry } from '@scc/core';
import { assembleHome } from '../plan';
import { endedWeeks, summaryFor, targetOfWeek, weekToDateFor } from '../week-review';

describe('endedWeeks', () => {
  // Weeks start on Friday (5): 2026-11-20 is a Friday.
  it('lists weeks that have ended, oldest first, from the week of the first day', () => {
    expect(endedWeeks('2026-11-22', '2026-12-11', 5)).toEqual(['2026-11-20', '2026-11-27', '2026-12-04']);
  });
  it('does not list the week that today is in, nor the one ending today', () => {
    expect(endedWeeks('2026-11-20', '2026-11-26', 5)).toEqual([]);
    expect(endedWeeks('2026-11-20', '2026-11-27', 5)).toEqual(['2026-11-20']);
  });
  it('is empty when nothing has ended', () => {
    expect(endedWeeks('2026-12-02', '2026-12-03', 5)).toEqual([]);
  });
});

describe('targetOfWeek', () => {
  it('applies the saved target only to weeks starting on or after the baseline ends', () => {
    expect(targetOfWeek('2026-11-20', '2026-11-27', 2000)).toBeUndefined();
    expect(targetOfWeek('2026-11-27', '2026-11-27', 2000)).toBe(2000);
    expect(targetOfWeek('2026-12-04', '2026-11-27', undefined)).toBeUndefined();
    expect(targetOfWeek('2026-12-04', undefined, 2000)).toBeUndefined();
  });
});

describe('summaryFor', () => {
  const food: Food = { id: 'f', source: 'lmv', names: { en: 'f' }, per100g: { ENERC_KCAL: 100 } };
  const lookup: Lookup = { foods: new Map([['f', food]]), recipes: new Map() };
  const meal = (day: string, grams: number): Meal => ({
    id: day, createdAt: 1, updatedAt: 1, eatenAt: 1, day,
    items: [{ id: 'i' + day, label: 'Rice', grams, via: 'live', loggedAt: 1, ref: { kind: 'food', foodId: 'f' } }],
  });
  const profile: Profile = { sex: 'male', birthYear: 1985, heightCm: 180, activityText: '', activity: { work: 'seated', sessions: [] } };
  const weigh = (day: string, kg: number): WeightEntry => ({ id: day, createdAt: 1, updatedAt: 1, measuredAt: 1, day, morning: true, kg });
  const base = { today: '2026-12-10', prefs: { switchMinutes: 240, weekStart: 5 as const }, goalRate: undefined, lookup, completedDays: [] as string[], firstDay: '2026-11-20', savedWeekTarget: undefined };
  const meals = [meal('2026-11-21', 300), meal('2026-11-22', 500)];

  it('is undefined without a profile', () => {
    expect(summaryFor(assembleHome({ ...base, profile: undefined, weights: [], meals }), '2026-11-20', undefined)).toBeUndefined();
  });
  it('averages the logged days of the week and passes on the target only after the baseline', () => {
    const home = assembleHome({ ...base, profile, weights: [weigh('2026-11-20', 80)], meals });
    const first = summaryFor(home, '2026-11-20', 2000)!;
    expect(first.weekStart).toBe('2026-11-20');
    expect(first.loggedDays).toBe(2);
    expect(first.avgKcal).toBe(400);
    // The baseline ends on 2026-12-04, so a week starting 2026-11-20 had no target.
    expect(first.target).toBeUndefined();
    expect(summaryFor(home, '2026-12-04', 2000)?.target).toBe(2000);
  });
});

describe('weekToDateFor', () => {
  const food: Food = { id: 'f', source: 'lmv', names: { en: 'f' }, per100g: { ENERC_KCAL: 100 } };
  const lookup: Lookup = { foods: new Map([['f', food]]), recipes: new Map() };
  const meal = (day: string, grams: number): Meal => ({
    id: day, createdAt: 1, updatedAt: 1, eatenAt: 1, day,
    items: [{ id: 'i' + day, label: 'Rice', grams, via: 'live', loggedAt: 1, ref: { kind: 'food', foodId: 'f' } }],
  });
  const profile: Profile = { sex: 'male', birthYear: 1985, heightCm: 180, activityText: '', activity: { work: 'seated', sessions: [] } };
  // Weeks start on Friday: 2026-12-10 (Thursday) is in the week of 2026-12-04.
  const base = { today: '2026-12-10', prefs: { switchMinutes: 240, weekStart: 5 as const }, goalRate: undefined, lookup, weights: [] as WeightEntry[], firstDay: '2026-11-20', savedWeekTarget: undefined };

  it('is undefined without a profile', () => {
    expect(weekToDateFor(assembleHome({ ...base, profile: undefined, completedDays: [], meals: [meal('2026-12-05', 300)] }))).toBeUndefined();
  });
  it('counts the logged days of the current week only, complete or not, and is not representative before three', () => {
    const meals = [meal('2026-11-21', 300), meal('2026-12-04', 300), meal('2026-12-06', 500)];
    const w = weekToDateFor(assembleHome({ ...base, profile, completedDays: ['2026-12-04'], meals }))!;
    expect(w.weekStart).toBe('2026-12-04');
    expect(w.loggedDays).toBe(2);
    expect(w.completeDays).toBe(1);
    expect(w.representative).toBe(false);
  });
  it('is representative from three logged days', () => {
    const meals = [meal('2026-12-04', 300), meal('2026-12-05', 300), meal('2026-12-06', 500)];
    expect(weekToDateFor(assembleHome({ ...base, profile, completedDays: [], meals }))!.representative).toBe(true);
  });
});
