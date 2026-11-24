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
  const trend = [{ day: '2026-11-20', kg: 80 }, { day: '2026-11-22', kg: 79 }, { day: '2026-11-24', kg: 78.5 }];
  it('is undefined without weigh-ins', () => expect(chartModel([], [], '2026-11-24', 100, 50)).toBeUndefined());
  it('puts the first day at the left, today at the right, and heavier higher', () => {
    const m = chartModel(w, trend, '2026-11-24', 100, 50)!;
    expect(m.dots[0]!.x).toBe(0);
    expect(m.dots[1]!.x).toBe(100);
    expect(m.dots[0]!.y).toBeLessThan(m.dots[1]!.y);
    expect(m.line).toHaveLength(2);
    expect(m.dots.every((d) => d.y >= 0 && d.y <= 50)).toBe(true);
  });
  it('shows only the last 90 days', () => {
    const m = chartModel([{ day: '2020-01-01', kg: 90 }, { day: '2026-11-24', kg: 80 }], [], '2026-11-24', 100, 50)!;
    expect(m.dots).toHaveLength(1);
    expect(m.from).toBe('2026-08-27');
  });
});
