import { describe, expect, it } from 'vitest';
import { nutrientRows, resolveMeal, type Food, type Lookup, type Meal } from '../src';

const food = (id: string, per100g: Food['per100g']): Food => ({ id, source: 'user', names: { sv: id }, per100g });
const lookup: Lookup = {
  foods: new Map([
    ['a', food('a', { ENERC_KCAL: 100, PROT: 10, VITC: 20 })],
    ['b', food('b', { ENERC_KCAL: 200, PROT: 5 })],
  ]),
  recipes: new Map(),
};
const item = (id: string, grams: number) => ({ id, label: id, grams, via: 'live' as const, loggedAt: 0, ref: { kind: 'food' as const, foodId: id } });
const meal: Meal = { id: 'm', createdAt: 0, updatedAt: 0, eatenAt: 0, day: '2026-12-19', items: [item('a', 100), item('b', 100)] };
const find = (rows: ReturnType<typeof nutrientRows>, key: string) => rows.flatMap((g) => g.rows).find((r) => r.key === key)!;

describe('nutrientRows', () => {
  it('gives amounts, with a value no food gave as unknown and not zero', () => {
    const rows = nutrientRows(resolveMeal(meal, lookup));
    expect(find(rows, 'PROT')).toMatchObject({ value: 15, lowerBound: false });
    expect(find(rows, 'FIBT').value).toBeUndefined();
  });
  it('marks a sum over only some of the items as a lower bound', () => {
    expect(find(nutrientRows(resolveMeal(meal, lookup)), 'VITC')).toMatchObject({ value: 20, lowerBound: true });
  });
  it('leaves alcohol out when there is none, and groups the rows', () => {
    const rows = nutrientRows(resolveMeal(meal, lookup));
    expect(rows.flatMap((g) => g.rows).some((r) => r.key === 'ALC')).toBe(false);
    expect(rows.map((g) => g.group)).toEqual(['energy', 'macro', 'fat', 'vitamin', 'mineral']);
  });
  it('needs every part of omega-3', () => {
    expect(find(nutrientRows(resolveMeal(meal, lookup)), 'omega3').value).toBeUndefined();
  });
});
