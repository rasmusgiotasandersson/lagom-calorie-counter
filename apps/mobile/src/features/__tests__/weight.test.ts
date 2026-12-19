import { describe, expect, it } from 'vitest';
import { chartModel, parseKg } from '../weight';

describe('parseKg', () => {
  it('accepts comma and dot', () => {
    expect(parseKg('82,4')).toBe(82.4);
    expect(parseKg(' 82.46 ')).toBe(82.5);
  });
  it('rejects empty, text and out of range', () => {
    for (const t of ['', 'abc', '24.9', '350.1', '-70']) expect(parseKg(t)).toBeUndefined();
    expect(parseKg('25')).toBe(25);
    expect(parseKg('350')).toBe(350);
  });
});

describe('chartModel', () => {
  const w = [{ day: '2026-11-20', kg: 80 }, { day: '2026-11-24', kg: 78 }];
  const interval = { from: '2026-11-20', to: '2026-11-24' };
  const fit = { startKg: 80.2, endKg: 78.4 };
  it('is undefined without weigh-ins in the interval', () => {
    expect(chartModel([], interval, undefined, 100, 50)).toBeUndefined();
    expect(chartModel(w, { from: '2026-12-01', to: '2026-12-10' }, fit, 100, 50)).toBeUndefined();
  });
  it('puts the interval ends at the sides, heavier higher, and the line from end to end', () => {
    const m = chartModel(w, interval, fit, 100, 50)!;
    expect(m.dots[0]!.x).toBe(0);
    expect(m.dots[1]!.x).toBe(100);
    expect(m.dots[0]!.y).toBeLessThan(m.dots[1]!.y);
    expect(m.line).toHaveLength(1);
    expect(m.line[0]!.from.x).toBe(0);
    expect(m.line[0]!.to.x).toBe(100);
    expect(m.line[0]!.from.y).toBeLessThan(m.line[0]!.to.y);
    expect([...m.dots, m.line[0]!.from, m.line[0]!.to].every((p) => p.y >= 0 && p.y <= 50)).toBe(true);
  });
  it('has no line without a fit', () => expect(chartModel(w, interval, undefined, 100, 50)!.line).toEqual([]));
  it('shows only the weigh-ins within the interval, with the line reaching past the last one', () => {
    const m = chartModel([...w, { day: '2026-10-01', kg: 90 }], { from: '2026-11-20', to: '2026-11-28' }, fit, 80, 50)!;
    expect(m.dots).toHaveLength(2);
    expect(m.dots[1]!.x).toBe(40);
    expect(m.line[0]!.to.x).toBe(80);
    expect(m.from).toBe('2026-11-20');
  });
  it('covers a one-day interval', () => {
    const m = chartModel([w[0]!], { from: '2026-11-20', to: '2026-11-20' }, undefined, 100, 50)!;
    expect(m.dots[0]!.x).toBe(0);
  });
});
