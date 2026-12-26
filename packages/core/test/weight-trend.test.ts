import { describe, expect, it } from 'vitest';
import { addDays, fitTrend, trendStart, type CalibrationFit, type LocalDay } from '../src';

const day0 = '2026-11-01';
const series = (n: number, kg: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ day: addDays(day0, i), kg: kg(i) }));

describe('fitTrend', () => {
  it('fits an exact steady loss', () => {
    const f = fitTrend(series(30, (i) => 80 - 0.1 * i), day0, addDays(day0, 29))!;
    expect(f.n).toBe(30);
    expect(f.perDay).toBeCloseTo(-0.1, 10);
    expect(f.perWeek).toBeCloseTo(-0.7, 10);
    expect(f.perMonth).toBeCloseTo(-0.1 * 365.25 / 12, 10);
    expect(f.change).toBeCloseTo(-2.9, 10);
    expect(f.startKg).toBeCloseTo(80, 10);
    expect(f.endKg).toBeCloseTo(77.1, 10);
    expect(f.se).toBeCloseTo(0, 10);
    expect(f.clear).toBe(true);
  });
  it('fits a gain', () => {
    const f = fitTrend(series(20, (i) => 70 + 0.05 * i), day0, addDays(day0, 19))!;
    expect(f.perWeek).toBeCloseTo(0.35, 10);
    expect(f.clear).toBe(true);
    expect(f.perWeekRange[0]).toBeLessThanOrEqual(f.perWeek);
    expect(f.perWeekRange[1]).toBeGreaterThanOrEqual(f.perWeek);
  });
  it('is not clear for scatter around a constant', () => {
    const noise = [0.6, -0.4, 0.3, -0.7, 0.5, -0.2, 0.1, -0.5, 0.4, -0.3, 0.7, -0.6];
    const f = fitTrend(series(12, (i) => 80 + noise[i]!), day0, addDays(day0, 11))!;
    expect(f.se).toBeGreaterThan(0);
    expect(f.clear).toBe(false);
    expect(f.perWeekRange[0]).toBeLessThan(0);
    expect(f.perWeekRange[1]).toBeGreaterThan(0);
  });
  it('is undefined with fewer than three weigh-ins', () => {
    expect(fitTrend(series(2, () => 80), day0, addDays(day0, 30))).toBeUndefined();
    expect(fitTrend([], day0, addDays(day0, 30))).toBeUndefined();
  });
  it('is undefined when the weigh-ins span less than seven days', () => {
    expect(fitTrend(series(7, (i) => 80 - i), day0, addDays(day0, 30))).toBeUndefined();
    expect(fitTrend(series(8, (i) => 80 - i), day0, addDays(day0, 30))).toBeDefined();
  });
  it('counts several weigh-ins on one day, and needs three', () => {
    const w = [{ day: day0, kg: 80 }, { day: day0, kg: 80.2 }, { day: addDays(day0, 10), kg: 79 }];
    expect(fitTrend(w, day0, addDays(day0, 10))!.n).toBe(3);
    expect(fitTrend(w.slice(0, 2), day0, addDays(day0, 10))).toBeUndefined();
  });
  it('ignores weigh-ins outside the interval', () => {
    const w = [{ day: '2026-10-01', kg: 120 }, ...series(10, (i) => 80 - 0.1 * i), { day: '2026-12-30', kg: 50 }];
    const f = fitTrend(w, day0, addDays(day0, 9))!;
    expect(f.n).toBe(10);
    expect(f.perDay).toBeCloseTo(-0.1, 10);
  });
  it('takes the change over the interval itself when the weigh-ins stop early', () => {
    const f = fitTrend(series(10, (i) => 80 - 0.1 * i), day0, addDays(day0, 29))!;
    expect(f.change).toBeCloseTo(-2.9, 10);
    expect(f.endKg).toBeCloseTo(77.1, 10);
  });
});

describe('fitTrend with a calibration', () => {
  const to = addDays(day0, 19);
  const model = (water?: CalibrationFit['water'], persistence = 0): CalibrationFit => ({ weighIns: 19, morningSdKg: 0.3, lingering: { sdKg: 0.3, persistence }, innovations: [], logLikelihood: 0, ...(water ? { water } : {}) });
  it('takes the water out, so a drop from less carbohydrate is not read as tissue', () => {
    const signal = new Map(Array.from({ length: 20 }, (_, i) => [addDays(day0, i), i < 5 ? 0 : -1] as const));
    const w = series(20, (i) => 80 - (i < 5 ? 0 : 1.5));
    expect(fitTrend(w, day0, to)!.clear).toBe(true);
    const f = fitTrend(w, day0, to, model({ kg: 1.5, sd: 0.1, signal }))!;
    expect(f.perDay).toBeCloseTo(0, 10);
    expect(f.startKg).toBeCloseTo(80, 10);
  });
  it('is less sure when deviations linger from day to day', () => {
    const w = series(20, (i) => 80 - 0.05 * i);
    expect(fitTrend(w, day0, to, model(undefined, 0.8))!.se).toBeGreaterThan(fitTrend(w, day0, to, model())!.se);
  });
  it('widens when the weigh-ins stray more than the learnt levels allow', () => {
    const w = series(20, (i) => 80 + (i % 4 < 2 ? 2 : -2));
    expect(fitTrend(w, day0, to, model())!.se).toBeGreaterThan(2 * fitTrend(series(20, () => 80), day0, to, model())!.se);
  });
});

describe('trendStart', () => {
  const today = '2026-12-18';
  const weekStart = '2026-12-11';
  // Four weeks at -0.5 (from 2026-11-20), before that -0.25.
  const rates = (start: LocalDay): Promise<number | undefined> => Promise.resolve(start >= '2026-11-20' ? -0.5 : start >= '2026-10-01' ? -0.25 : undefined);
  const base = { today, firstDay: '2026-09-01', firstWeigh: '2026-08-20', rate: -0.5, weekStart, rateOfWeek: rates };
  it('starts at the first day of the run with the same goal rate', async () => {
    expect(await trendStart(base)).toBe('2026-11-20');
  });
  it('stops at a week without a saved goal', async () => {
    const gap = (s: LocalDay) => Promise.resolve(s === '2026-11-27' ? undefined : -0.5);
    expect(await trendStart({ ...base, rateOfWeek: gap })).toBe('2026-12-04');
  });
  it('is this week when the previous one had another rate', async () => {
    expect(await trendStart({ ...base, rateOfWeek: () => Promise.resolve(-0.25) })).toBe(weekStart);
  });
  it('is the first logged day without a goal', async () => {
    expect(await trendStart({ ...base, rate: 0 })).toBe('2026-09-01');
    expect(await trendStart({ ...base, rate: 0, firstDay: undefined })).toBe('2026-08-20');
    expect(await trendStart({ ...base, rate: 0, firstDay: undefined, firstWeigh: undefined })).toBe(today);
  });
  it('is never before the first day, nor after today', async () => {
    expect(await trendStart({ ...base, firstDay: '2026-12-01' })).toBe('2026-12-01');
    expect(await trendStart({ ...base, rate: 0, firstDay: '2027-01-05' })).toBe(today);
  });
  it('walks back at most a year', async () => {
    const calls: LocalDay[] = [];
    const always = (s: LocalDay) => (calls.push(s), Promise.resolve(-0.5));
    const start = await trendStart({ ...base, firstDay: '2020-01-01', rateOfWeek: always });
    expect(calls).toHaveLength(52);
    expect(start).toBe(addDays(weekStart, -7 * 52));
  });
});
