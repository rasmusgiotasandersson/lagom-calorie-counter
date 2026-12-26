import { describe, expect, it } from 'vitest';
import { simulateRun, type Sim } from './sim/simulate';

const DIET: Sim = { days: 56, truth: 2500, prior: 2500, eat: (i) => (i < 28 ? 2500 : 1900), changeDays: 28 };

describe('change in weight from the calibration', () => {
  it('finds a known loss within its own range', () => {
    const run = simulateRun(DIET, 1);
    const change = run.result.change!;
    expect(change.kg).toBeLessThan(0);
    expect(Math.abs(change.kg - run.change)).toBeLessThan(2 * change.sd);
  });

  it('is nothing over no time', () => {
    const change = simulateRun({ ...DIET, changeDays: 0, weigh: (i) => i < 56 }, 1).result.change!;
    expect(change.kg).toBeCloseTo(0, 9);
    expect(change.sd).toBeCloseTo(0, 6);
  });
});
