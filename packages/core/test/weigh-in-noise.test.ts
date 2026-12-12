import { describe, expect, it } from 'vitest';
import { addDays, estimateWeighInScatter, type LocalDay } from '../src';
import { rng } from './sim/simulate';

const FROM: LocalDay = '2026-11-27';
const GROSS = 2.8;

/** Daily morning weigh-ins around `trend(i)` with Gaussian scatter `sd`. */
function series(days: number, trend: (i: number) => number, sd: number, seed = 1) {
  const gauss = rng(seed);
  return Array.from({ length: days }, (_, i) => ({ day: addDays(FROM, i), kg: trend(i) + gauss(sd), morning: true }));
}

describe('estimateWeighInScatter', () => {
  it('recovers the scatter of a scale from weeks of weigh-ins', () => {
    const v = [1, 2, 3, 4, 5].map((seed) => estimateWeighInScatter(series(56, () => 85, 0.7, seed), GROSS)!.variance);
    const mean = v.reduce((a, x) => a + x, 0) / v.length;
    expect(Math.sqrt(mean)).toBeGreaterThan(0.6);
    expect(Math.sqrt(mean)).toBeLessThan(0.8);
  });

  it('does not count a steady change of weight as noise', () => {
    const e = estimateWeighInScatter(series(42, (i) => 90 - 0.07 * i, 0.5), GROSS)!;
    expect(Math.sqrt(e.variance)).toBeLessThan(0.65);
  });

  it('leaves out a mistyped weight even when it is the only week there is', () => {
    const w = series(7, () => 85, 0.5, 3).map((x, i) => (i === 3 ? { ...x, kg: 58 } : x));
    const e = estimateWeighInScatter(w, GROSS)!;
    expect(Math.sqrt(e.variance)).toBeLessThan(1);
  });

  it('is not thrown by one week with a step in it, among several', () => {
    const w = series(42, (i) => (i >= 17 ? 83.5 : 85), 0.5, 4);
    expect(Math.sqrt(estimateWeighInScatter(w, GROSS)!.variance)).toBeLessThan(0.7);
  });

  it('skips weeks with too few weigh-ins, ignores those not made in the morning, and says nothing without data', () => {
    expect(estimateWeighInScatter(series(7, () => 85, 0.5).filter((_, i) => i % 3 === 0), GROSS)).toBeUndefined();
    expect(estimateWeighInScatter(series(14, () => 85, 0.5).map((w) => ({ ...w, morning: false })), GROSS)).toBeUndefined();
    expect(estimateWeighInScatter([], GROSS)).toBeUndefined();
  });
});
