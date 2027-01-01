import { describe, expect, it } from 'vitest';
import { barParts } from './bar-parts';

describe('barParts', () => {
  it('fills up to the value while at or under the limit', () => {
    expect(barParts(0.5)).toEqual({ fill: 0.5 });
    expect(barParts(1)).toEqual({ fill: 1 });
  });

  it('lets the whole width stand for the value once past the limit', () => {
    expect(barParts(1.25)).toEqual({ fill: 0.8, limit: 0.8 });
  });

  it('keeps the mark at its place on the new scale', () => {
    expect(barParts(0.5, 0.6)).toEqual({ fill: 0.5, mark: 0.6 });
    expect(barParts(1.25, 1)).toEqual({ fill: 0.8, limit: 0.8, mark: 0.8 });
    expect(barParts(1.25, 0.5)).toEqual({ fill: 0.8, limit: 0.8, mark: 0.4 });
  });

  it('is empty for a value that is no number', () => {
    expect(barParts(Number.NaN)).toEqual({ fill: 0 });
    expect(barParts(-1)).toEqual({ fill: 0 });
  });
});
