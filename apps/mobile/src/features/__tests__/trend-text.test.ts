import { describe, expect, it } from 'vitest';
import { fitTrend, addDays } from '@scc/core';
import { trendStatement, type TrendFormat } from '../trend-text';

const format: TrendFormat = { magnitude: (n) => n.toFixed(1), signed: (n) => (n > 0 ? '+' : '') + n.toFixed(1), day: (d) => `on ${d}` };
const from = '2026-11-01';
const fit = (kg: (i: number) => number, n = 30) => fitTrend(Array.from({ length: n }, (_, i) => ({ day: addDays(from, i), kg: kg(i) })), from, addDays(from, n - 1));

describe('trendStatement', () => {
  it('says too few without a fit', () => expect(trendStatement(undefined, format)).toEqual({ kind: 'tooFew' }));
  it('reports a loss as positive pace and a negative change', () => {
    expect(trendStatement(fit((i) => 80 - 0.1 * i), format)).toEqual({ kind: 'down', since: 'on 2026-11-01', week: '0.7', month: '3.0', change: '-2.9', range: { kind: 'within', low: '0.7', high: '0.7' } });
  });
  it('reports a gain', () => {
    expect(trendStatement(fit((i) => 70 + 0.05 * i), format)).toMatchObject({ kind: 'up', week: '0.4', change: '+1.5' });
  });
  it('still gives the pace of scatter, with a range reaching both ways', () => {
    const noise = [0.6, -0.4, 0.3, -0.7, 0.5, -0.2, 0.1, -0.5, 0.4, -0.3, 0.7, -0.6];
    expect(trendStatement(fit((i) => 80 + noise[i]!, 12), format)).toMatchObject({ range: { kind: 'across' } });
  });
  it('says level for a flat line', () => expect(trendStatement(fit(() => 80), format).kind).toBe('level'));
});
