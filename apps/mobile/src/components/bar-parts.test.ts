import { describe, expect, it } from 'vitest';
import { barParts } from './bar-parts';

const tones = (...a: Parameters<typeof barParts>) => barParts(...a).segments.map((s) => [s.tone, s.from, s.to]);

describe('barParts with the target under the need', () => {
  it('marks nothing while not past the target, the only thing there', () => {
    expect(barParts(1000, 2000, 2500)).toEqual({ segments: [{ from: 0, to: 0.5, tone: 'within' }] });
    expect(barParts(2000, 2000, 2500)).toEqual({ segments: [{ from: 0, to: 1, tone: 'within' }] });
  });

  it('marks the target once past it, and beside a need on the scale', () => {
    expect(barParts(2250, 2000, 2500).target).toBe(0.8);
    expect(barParts(500, 2000, 1500)).toMatchObject({ target: 1, need: 0.75 });
  });

  it('is over between the two', () => {
    expect(tones(2250, 2000, 2500)).toEqual([['within', 0, 0.8], ['over', 0.8, 0.9]]);
  });

  it('is over both past the need, the width standing for what was eaten', () => {
    expect(tones(4000, 2000, 3000)).toEqual([['within', 0, 0.5], ['over', 0.5, 0.75], ['overBoth', 0.75, 1]]);
  });
});

describe('barParts with the need under the target', () => {
  it('stays within past the need while under the target', () => {
    expect(tones(2700, 3000, 2400)).toEqual([['within', 0, 0.9]]);
  });

  it('is over both past the target', () => {
    expect(tones(4000, 3000, 2000)).toEqual([['within', 0, 0.75], ['overBoth', 0.75, 1]]);
  });

  it('is over both past a target at the need', () => {
    expect(tones(2500, 2000, 2000)).toEqual([['within', 0, 0.8], ['overBoth', 0.8, 1]]);
  });
});

describe('barParts otherwise', () => {
  it('is over past the target without a need', () => {
    expect(tones(2500, 2000)).toEqual([['within', 0, 0.8], ['over', 0.8, 1]]);
  });

  it('places the pace, and leaves it out at the target', () => {
    expect(barParts(0, 2000, undefined, 1000).pace).toBe(0.5);
    expect(barParts(500, 2000, 1500).need).toBe(0.75);
    expect(barParts(0, 2000, undefined, 2000).pace).toBeUndefined();
  });

  it('is empty without usable numbers', () => {
    expect(barParts(Number.NaN, 0).segments).toEqual([]);
  });
});

describe('barParts with a part to bring out', () => {
  const chosen = (eaten: number, start: number, amount: number) => barParts(eaten, 2000, undefined, undefined, { start, amount }).chosen?.map((s) => [s.tone, s.from, s.to]);

  it('cuts it out of the fill, in the tones it crosses', () => {
    expect(chosen(1500, 500, 500)).toEqual([['within', 0.25, 0.5]]);
    expect(chosen(2500, 1500, 1000)).toEqual([['within', 0.6, 0.8], ['over', 0.8, 1]]);
  });

  it('has none for a part that adds nothing', () => {
    expect(chosen(1500, 500, 0)).toBeUndefined();
  });
});
