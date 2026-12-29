import { describe, expect, it } from 'vitest';
import type { DayIntake } from '@scc/core';
import { historyOf, steeredTarget, targetFor } from '../history';

const day = (kcal: number, complete: boolean): DayIntake => ({ kcal, complete });
const intake = new Map([
  ['2026-12-21', day(2000, true)],
  ['2026-12-22', day(700, false)],
  ['2026-12-23', day(2400, true)],
]);

describe('historyOf', () => {
  it('lists every day of the period, from the first day at the earliest, and averages the complete ones', () => {
    const h = historyOf({ today: '2026-12-24', firstDay: '2026-12-21', length: 4, weekStart: 1, intake, targetOf: () => 2500, baseOf: () => 2400, needOf: (d) => (d === '2026-12-23' ? undefined : 2600) });
    expect(h.days.map((d) => d.kcal)).toEqual([2000, 700, 2400, undefined]);
    expect(h.days.map((d) => d.complete)).toEqual([true, false, true, false]);
    expect(h.weeks).toEqual([{ first: 0, last: 3, average: 2200, target: 2400 }]);
    expect(h).toMatchObject({ average: 2200, completeDays: 2, balance: -600, balanceDays: 1, max: 2600 });
  });
  it('cuts the period to its length, and has no average without a complete day', () => {
    const h = historyOf({ today: '2026-12-24', firstDay: '2026-12-01', length: 3, weekStart: 2, intake: new Map(), targetOf: () => undefined, baseOf: () => undefined, needOf: () => undefined });
    expect(h.days.map((d) => d.day)).toEqual(['2026-12-22', '2026-12-23', '2026-12-24']);
    expect(h).toMatchObject({ average: undefined, balance: undefined, max: 0 });
  });
});

describe('targetFor', () => {
  // 2026-12-14 and 2026-12-21 are Mondays.
  const of = targetFor(new Map([['2026-12-22', 2300]]), new Map([['2026-12-14', 2000], ['2026-12-21', 2100]]), 1, '2026-12-21');
  it("takes the day's own target, else its week's, and none during the baseline", () => {
    expect(of('2026-12-22')).toBe(2300);
    expect(of('2026-12-23')).toBe(2100);
    expect(of('2026-12-20')).toBeUndefined();
  });
});

describe('steeredTarget', () => {
  // 2026-12-21 is a Monday: 400 eaten above the first day's own target is taken from the six days left.
  const of = steeredTarget(() => 2500, new Map([['2026-12-21', 2000]]), new Map([['2026-12-21', day(2400, true)]]), '2026-12-21', 1, 1500);
  it("gives the day's target after the week's earlier days, as Today did", () => {
    expect(of('2026-12-21')).toBe(2000);
    expect(of('2026-12-22')).toBeCloseTo(2500 - 400 / 6);
  });
});
