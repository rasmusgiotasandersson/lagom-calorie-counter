import { describe, expect, it } from 'vitest';
import { monthGrid, shiftMonth } from '../calendar';

const days = (grid: ReturnType<typeof monthGrid>) => grid.flat().filter((d) => d !== null);

describe('monthGrid', () => {
  it('has the month length, in full weeks', () => {
    for (const [y, m, n] of [[2026, 11, 30], [2026, 12, 31], [2026, 2, 28], [2024, 2, 29]] as const) {
      const g = monthGrid(y, m);
      expect(days(g)).toHaveLength(n);
      expect(g.every((w) => w.length === 7)).toBe(true);
    }
  });
  it('starts on Monday: a month starting on Monday has no leading blanks', () => {
    const g = monthGrid(2026, 6); // 1 June 2026 is a Monday
    expect(g[0]![0]).toBe('2026-06-01');
    expect(g).toHaveLength(5);
  });
  it('puts a month starting on Sunday at the end of the first row', () => {
    const g = monthGrid(2026, 11); // 1 November 2026 is a Sunday
    expect(g[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
    expect(g[1]![0]).toBe('2026-11-02');
    expect(g.at(-1)!.at(-1)).toBeNull();
  });
  it('can need six rows', () => expect(monthGrid(2026, 3)).toHaveLength(6)); // starts on a Sunday, 31 days
  it('runs the days in order', () => {
    const d = days(monthGrid(2027, 1));
    expect(d[0]).toBe('2027-01-01');
    expect(d.at(-1)).toBe('2027-01-31');
  });
});

describe('shiftMonth', () => {
  it('crosses year ends', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 6, 0)).toEqual({ year: 2026, month: 6 });
    expect(shiftMonth(2026, 3, -15)).toEqual({ year: 2024, month: 12 });
  });
});
