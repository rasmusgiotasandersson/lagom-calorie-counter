import { describe, expect, it } from 'vitest';
import type { Food, Lookup, Meal, Profile, WeightEntry } from '@scc/core';
import { assembleHome, browseFrom, buildIntake, weekProgress } from '../plan';

const food: Food = { id: 'f', source: 'lmv', names: { en: 'f' }, per100g: { ENERC_KCAL: 100 } };
const lookup: Lookup = { foods: new Map([['f', food]]), recipes: new Map() };
const meal = (day: string, grams: number, resolved = true): Meal => ({
  id: day + grams, createdAt: 1, updatedAt: 1, eatenAt: 1, day,
  items: [{ id: 'i', label: 'x', grams, via: 'live', loggedAt: 1, ...(resolved ? { ref: { kind: 'food' as const, foodId: 'f' } } : {}) }],
});
const profile: Profile = { sex: 'male', birthYear: 1985, heightCm: 180, activityText: '', activity: { work: 'seated', sessions: [] } };
const weigh = (day: string, kg: number): WeightEntry => ({ id: day, createdAt: 1, updatedAt: 1, measuredAt: 1, day, morning: true, kg });
const prefs = { switchMinutes: 240, weekStart: 5 as const };

describe('buildIntake', () => {
  it('sums day totals, carbohydrate and each meal\'s square per amount source, and takes completion from the marks', () => {
    const m = buildIntake([meal('2026-11-23', 200), meal('2026-11-23', 100), meal('2026-11-22', 50)], lookup, new Set(['2026-11-23', '2026-11-20']));
    expect(m.get('2026-11-23')).toEqual({ kcal: 300, complete: true, squares: { weighed: 200 ** 2 + 100 ** 2 }, carbsG: 0 });
    expect(m.get('2026-11-22')).toEqual({ kcal: 50, complete: false, squares: { weighed: 50 ** 2 }, carbsG: 0 });
    expect(m.get('2026-11-20')).toEqual({ kcal: 0, complete: true, carbsG: 0 });
  });
  it('counts only the known part of a day with unresolved items', () => {
    expect(buildIntake([meal('2026-11-23', 200), meal('2026-11-23', 100, false)], lookup, new Set()).get('2026-11-23')!.kcal).toBe(200);
  });
});

describe('weekProgress', () => {
  // Week from Friday 2026-11-20 to Thursday 2026-11-26.
  const week = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26'];
  it('counts days since the first day and today only once ticked', () => {
    expect(weekProgress(week, '2026-11-21', '2026-11-24', new Set(['2026-11-21', '2026-11-23']))).toEqual({ done: 2, total: 3 });
    expect(weekProgress(week, '2026-11-21', '2026-11-24', new Set(['2026-11-21', '2026-11-24']))).toEqual({ done: 2, total: 4 });
  });
  it('is empty on a first, unticked day', () => {
    expect(weekProgress(week, '2026-11-24', '2026-11-24', new Set())).toEqual({ done: 0, total: 0 });
  });
});

describe('assembleHome', () => {
  const base = { today: '2026-11-24', prefs, goalRate: undefined, weights: [] as WeightEntry[], meals: [], lookup, completedDays: [], firstDay: undefined, savedWeekTarget: undefined };
  it('is not ready without profile and weight, and says what is missing', () => {
    const h = assembleHome({ ...base, profile: undefined });
    expect(h.result).toEqual({ ready: false, missing: ['profile', 'weight'] });
    expect(h.firstDay).toBe('2026-11-24');
  });
  it('builds a plan with a baseline and a changed week target to save', () => {
    const h = assembleHome({ ...base, profile, weights: [weigh('2026-11-22', 80)], meals: [meal('2026-11-24', 500)], firstDay: '2026-11-22' });
    expect(h.result.ready).toBe(true);
    if (!h.result.ready) return;
    expect(h.result.plan.baseline).toMatchObject({ active: true, day: 3 });
    expect(h.result.plan.weekTargetChanged).toBe(true);
    expect(h.result.plan.budget.todayEaten).toBe(500);
  });
});

describe('browseFrom', () => {
  it('reaches back a while before the first meal, so a new user can still add yesterday', () => {
    expect(browseFrom('2026-11-27', undefined)).toBe('2026-09-28');
    expect(browseFrom('2026-11-27', '2026-11-27')).toBe('2026-09-28');
    expect(browseFrom('2026-11-27', '2026-01-01')).toBe('2026-01-01');
  });
});
