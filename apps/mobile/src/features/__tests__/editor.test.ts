import { describe, expect, it } from 'vitest';
import type { MealItem, Recipe } from '@scc/core';
import { answered, buildMeal, editorReducer, initialState, manualItem, needsRematch, referencedRecipes, toEditItem, withAmount } from '../editor';

const item = (id: string, grams: number, label = id): MealItem => ({ id, label, grams, via: 'live', loggedAt: 1 });
const start = () => initialState([toEditItem(item('a', 100)), toEditItem(item('b', 40))]);

describe('editorReducer', () => {
  it('multiplies relative to the base grams, not the current ones', () => {
    let s = editorReducer(start(), { type: 'multiply', id: 'a', factor: 1.5 });
    expect(s.items[0]!.item.grams).toBe(150);
    s = editorReducer(s, { type: 'multiply', id: 'a', factor: 0.5 });
    expect(s.items[0]!.item.grams).toBe(50);
    s = editorReducer(s, { type: 'multiply', id: 'a', factor: 1 });
    expect(s.items[0]!.item.grams).toBe(100);
  });
  it('rounds a portion count to a tenth of a gram', () => {
    const s = editorReducer(initialState([toEditItem(item('a', 33))]), { type: 'multiply', id: 'a', factor: 1.5 });
    expect(s.items[0]!.item.grams).toBe(49.5);
    expect(editorReducer(s, { type: 'multiply', id: 'a', factor: 0.25 }).items[0]!.item.grams).toBe(8.3);
  });
  it('setGrams sanitizes invalid values', () => {
    const s = editorReducer(start(), { type: 'setGrams', id: 'a', grams: NaN });
    expect(s.items[0]!.item.grams).toBe(0);
    expect(editorReducer(s, { type: 'setGrams', id: 'a', grams: -5 }).items[0]!.item.grams).toBe(0);
    expect(editorReducer(s, { type: 'setGrams', id: 'a', grams: 12.5 }).items[0]!.item.grams).toBe(12.5);
  });
  it('removes and adds items', () => {
    let s = editorReducer(start(), { type: 'remove', id: 'a' });
    expect(s.items.map((e) => e.item.id)).toEqual(['b']);
    s = editorReducer(s, { type: 'add', item: manualItem('c') });
    expect(s.items.map((e) => e.item.id)).toEqual(['b', 'c']);
    expect(s.items[1]!.item.ref).toBeUndefined();
  });
  it('re-links an item and offers re-match only after the label changes', () => {
    let s = editorReducer(start(), { type: 'setLabel', id: 'a', label: 'rice' });
    expect(needsRematch(s.items[0]!)).toBe(true);
    s = editorReducer(s, { type: 'link', id: 'a', ref: { kind: 'food', foodId: 'lmv:1' } });
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:1' });
    expect(needsRematch(s.items[0]!)).toBe(false);
    expect(needsRematch(editorReducer(s, { type: 'setLabel', id: 'a', label: 'rice and beans' }).items[0]!)).toBe(true);
  });
  it('link can rename and marks recipes as composite', () => {
    const s = editorReducer(start(), { type: 'link', id: 'b', ref: { kind: 'recipe', recipeId: 'r1' }, label: 'Tzatziki' });
    expect(s.items[1]!.item.label).toBe('Tzatziki');
    expect(s.items[1]!.kind).toBe('composite');
  });
});

describe('renaming one item', () => {
  const renamed = () => editorReducer(start(), { type: 'setLabel', id: 'a', label: 'bulgur' });
  it('takes the food found for the new name, keeps the amount, and settles the name', () => {
    const s = editorReducer(renamed(), { type: 'relinked', id: 'a', label: 'bulgur', ref: { kind: 'food', foodId: 'lmv:829' } });
    expect(s.items[0]).toMatchObject({ touched: true, matchedLabel: 'bulgur', item: { label: 'bulgur', grams: 100, ref: { kind: 'food', foodId: 'lmv:829' } } });
    expect(needsRematch(s.items[0]!)).toBe(false);
    expect(s.items[1]).toEqual(start().items[1]);
  });
  it('drops the old food when none fits the new name, so the user is asked to choose', () => {
    const linked = editorReducer(start(), { type: 'link', id: 'a', ref: { kind: 'food', foodId: 'lmv:1' } });
    const s = editorReducer(editorReducer(linked, { type: 'setLabel', id: 'a', label: 'okänt' }), { type: 'relinked', id: 'a', label: 'okänt', ref: undefined });
    expect(s.items[0]!.item.ref).toBeUndefined();
  });
  it('ignores an answer for a name the user has typed on from', () => {
    const typedOn = editorReducer(renamed(), { type: 'setLabel', id: 'a', label: 'bulgur kokt' });
    expect(editorReducer(typedOn, { type: 'relinked', id: 'a', label: 'bulgur', ref: { kind: 'food', foodId: 'lmv:829' } })).toEqual(typedOn);
  });
});

describe('meal building', () => {
  const recipe = (id: string): Recipe => ({ id, name: id, ingredients: [], createdAt: 1, updatedAt: 1 });
  it('keeps only recipes still referenced', () => {
    const s = initialState([toEditItem({ id: 'x', label: 'x', grams: 1, via: 'live', loggedAt: 1, ref: { kind: 'recipe', recipeId: 'r1' } })]);
    const known = new Map([['r1', recipe('r1')], ['r2', recipe('r2')]]);
    expect(referencedRecipes(s, known).map((r) => r.id)).toEqual(['r1']);
  });
  it('leaves out rows with neither a name nor a food', () => {
    const s = editorReducer(start(), { type: 'add', item: manualItem('c', '', 200, 1) });
    const m = buildMeal({ id: 'm', createdAt: 1, updatedAt: 1, eatenAt: 5, day: '2026-11-24', items: [] }, s, 9, 'Item');
    expect(m.items.map((i) => i.id)).toEqual(['a', 'b']);
  });
  it('trims labels, falls back for a food without one and bumps updatedAt', () => {
    const named = initialState([toEditItem({ ...item('a', 100), ref: { kind: 'food', foodId: 'lmv:1' } })]);
    const s = editorReducer(named, { type: 'setLabel', id: 'a', label: '  ' });
    const m = buildMeal({ id: 'm', createdAt: 1, updatedAt: 1, eatenAt: 5, day: '2026-11-24', items: [] }, s, 9, 'Item');
    expect(m.items[0]!.label).toBe('Item');
    expect(m.updatedAt).toBe(9);
    expect(m.eatenAt).toBe(5);
  });
});

describe('units', () => {
  const pieces = (grams: number): MealItem => ({ ...item('a', grams), unit: { kind: 'piece', grams: 9 } });
  const built = (s: ReturnType<typeof initialState>) => buildMeal({ id: 'm', createdAt: 1, updatedAt: 1, eatenAt: 5, day: '2026-11-24', items: [] }, s, 9, 'Item');

  it('steps in pieces: two biscuits of 9 g, then 3, 4, 5', () => {
    let s = initialState([toEditItem(pieces(18))]);
    expect(s.items[0]).toMatchObject({ baseGrams: 9, unitKind: 'piece' });
    s = editorReducer(s, { type: 'multiply', id: 'a', factor: 5 });
    expect(s.items[0]!.item.grams).toBe(45);
  });
  it('is a portion of the logged amount without a unit', () => {
    expect(toEditItem(item('a', 300))).toMatchObject({ baseGrams: 300, unitKind: 'portion' });
  });
  it('writes the unit when saving, and reads it back', () => {
    let s = initialState([toEditItem(pieces(18)), toEditItem(item('b', 300))]);
    s = editorReducer(s, { type: 'multiply', id: 'a', factor: 3 });
    const m = built(s);
    expect(m.items.map((i) => i.unit)).toEqual([{ kind: 'piece', grams: 9 }, { kind: 'portion', grams: 300 }]);
    expect(m.items[0]!.grams).toBe(27);
    expect(toEditItem(m.items[0]!)).toMatchObject({ baseGrams: 9, unitKind: 'piece' });
  });
  it('a base set from a package is one piece of that amount, a dish total one portion', () => {
    let s = editorReducer(initialState([toEditItem(item('a', 300))]), { type: 'setBase', id: 'a', grams: 500 });
    expect(built(s).items[0]!.unit).toEqual({ kind: 'piece', grams: 500 });
    s = editorReducer(s, { type: 'setBase', id: 'a', grams: 350, kind: 'portion' });
    expect(built(s).items[0]!.unit).toEqual({ kind: 'portion', grams: 350 });
  });
  it('typed grams become the unit only while none is known', () => {
    const added = editorReducer(initialState(), { type: 'add', item: manualItem('m', 'senap') });
    const s = editorReducer(added, { type: 'setGrams', id: 'm', grams: 5 });
    expect(editorReducer(s, { type: 'multiply', id: 'm', factor: 2 }).items[0]!.item.grams).toBe(10);
    // Cleared while typing: the step stays.
    expect(editorReducer(s, { type: 'setGrams', id: 'm', grams: 0 }).items[0]!.baseGrams).toBe(5);
    const dish = initialState([toEditItem(manualItem('d', 'gryta', 400), 'composite')]);
    expect(editorReducer(dish, { type: 'setGrams', id: 'd', grams: 300 }).items[0]!.baseGrams).toBe(400);
  });

  it('setPiece keeps the count and changes the weight of one piece; setGrams keeps the weight and changes the count', () => {
    let s = editorReducer(initialState([toEditItem(pieces(18))]), { type: 'setPiece', id: 'a', grams: 4.5 });
    expect(s.items[0]).toMatchObject({ baseGrams: 4.5, unitKind: 'piece', pieceSet: true, touched: true });
    expect(s.items[0]!.item.grams).toBe(9); // two pieces still
    expect(built(s).items[0]!.unit).toEqual({ kind: 'piece', grams: 4.5 });
    s = editorReducer(s, { type: 'setGrams', id: 'a', grams: 18 });
    expect(s.items[0]).toMatchObject({ baseGrams: 4.5 }); // four pieces now
    expect(editorReducer(s, { type: 'setPiece', id: 'a', grams: 0 })).toEqual(s);
  });
  it('setPiece on an item with leftovers keeps the eaten share of the served pieces', () => {
    const left = { ...item('a', 9), servedGrams: 18, unit: { kind: 'piece' as const, grams: 9 } };
    const s = editorReducer(initialState([toEditItem(left)]), { type: 'setPiece', id: 'a', grams: 4.5 });
    expect(s.items[0]!.item).toMatchObject({ servedGrams: 9, grams: 4.5 });
  });
  it('keeps the unit when a food is linked', () => {
    const s = editorReducer(initialState([toEditItem(pieces(18))]), { type: 'link', id: 'a', ref: { kind: 'food', foodId: 'f' } });
    expect(built(s).items[0]!.unit).toEqual({ kind: 'piece', grams: 9 });
  });
});

describe('items with leftovers', () => {
  // 100 g served, 75 g eaten.
  const left = () => initialState([toEditItem({ ...item('a', 75), servedGrams: 100 })]);
  it('shows the served amount as the base and keeps the eaten share', () => {
    expect(left().items[0]!.baseGrams).toBe(100);
    expect(left().items[0]!.share).toBe(0.75);
  });
  it('treats an edited amount as the new served amount, rescaled with the same share', () => {
    const s = editorReducer(left(), { type: 'setGrams', id: 'a', grams: 200 });
    expect(s.items[0]!.item.servedGrams).toBe(200);
    expect(s.items[0]!.item.grams).toBe(150);
  });
  it('multipliers scale the served amount', () => {
    const s = editorReducer(left(), { type: 'multiply', id: 'a', factor: 0.5 });
    expect(s.items[0]!.item.servedGrams).toBe(50);
    expect(s.items[0]!.item.grams).toBe(37.5);
  });
  it('never lets served fall below eaten, including through rounding and zero', () => {
    for (const grams of [0, 0.3, 10.06, 33.33, 99.99, 1234.567]) {
      const it = editorReducer(left(), { type: 'setGrams', id: 'a', grams }).items[0]!.item;
      expect(it.servedGrams ?? it.grams).toBeGreaterThanOrEqual(it.grams);
    }
    const rounded = withAmount({ ...item('a', 99.99), servedGrams: 100 }, 10.06, 0.9999);
    expect(rounded.grams).toBeLessThanOrEqual(rounded.servedGrams!);
  });
  it('keeps the share after typing through zero', () => {
    let s = editorReducer(left(), { type: 'setGrams', id: 'a', grams: 0 });
    s = editorReducer(s, { type: 'setGrams', id: 'a', grams: 40 });
    expect(s.items[0]!.item.servedGrams).toBe(40);
    expect(s.items[0]!.item.grams).toBe(30);
  });
  it('items without leftovers keep editing eaten grams', () => {
    const s = editorReducer(start(), { type: 'setGrams', id: 'a', grams: 120 });
    expect(s.items[0]!.item.grams).toBe(120);
    expect(s.items[0]!.item.servedGrams).toBeUndefined();
  });
  it('manual items say how they were logged', () => {
    expect(manualItem('z', '', 100, 7)).toMatchObject({ via: 'manual', loggedAt: 7 });
  });
});

describe('an item added by hand, waiting for the model', () => {
  const added = editorReducer(initialState(), { type: 'add', item: manualItem('a', 'Ost'), unsized: true });

  it('takes the model amount as its portion', () => {
    const s = editorReducer(added, { type: 'sized', id: 'a', grams: 25, suggested: { label: 'Ost', grams: 22, confidence: 1, from: 'photo' } });
    expect(s.items[0]).toMatchObject({ baseGrams: 25, item: { grams: 25, suggested: { grams: 22 } } });
    expect(s.items[0]!.unsized).toBeUndefined();
  });

  it('keeps an amount the person set first', () => {
    const typed = editorReducer(added, { type: 'setGrams', id: 'a', grams: 40 });
    const s = editorReducer(typed, { type: 'sized', id: 'a', grams: 25 });
    expect(s.items[0]!.item.grams).toBe(40);
  });

  it('keeps the starting amount when none comes', () => {
    const s = editorReducer(added, { type: 'sized', id: 'a' });
    expect(s.items[0]!.item.grams).toBe(100);
    expect(s.items[0]!.unsized).toBeUndefined();
  });
});

describe('a meal judged together', () => {
  const both = () => editorReducer(initialState([toEditItem(item('a', 40)), toEditItem(item('b', 200))]), { type: 'add', item: manualItem('n'), unsized: true });
  const ids = (s: ReturnType<typeof both>) => s.items.map((e) => e.item.id);

  it('gives a vaguer row\'s place to the exact food', () => {
    const s = editorReducer(both(), { type: 'sized', id: 'n', grams: 35, replaces: 'a' });
    expect(ids(s)).toEqual(['b', 'n']);
    expect(s.items[1]!.item.grams).toBe(35);
  });

  it('keeps the amount the person set on the row that is replaced', () => {
    const set = editorReducer(both(), { type: 'setGrams', id: 'a', grams: 60 });
    const s = editorReducer(set, { type: 'sized', id: 'n', grams: 35, replaces: 'a' });
    expect(s.items[1]).toMatchObject({ amountSet: true, item: { grams: 60 } });
  });

  it('judges other amounts again, never one the person set', () => {
    let s = editorReducer(both(), { type: 'setGrams', id: 'a', grams: 60 });
    s = editorReducer(s, { type: 'resized', id: 'a', grams: 10 });
    s = editorReducer(s, { type: 'resized', id: 'b', grams: 150 });
    expect(s.items.slice(0, 2).map((e) => e.item.grams)).toEqual([60, 150]);
  });

  it('asks again about what is marked for it', () => {
    const s = editorReducer(editorReducer(both(), { type: 'sized', id: 'n', grams: 30 }), { type: 'resize', ids: ['n'] });
    expect(s.items[2]!.unsized).toBe(true);
  });
});

describe('the whole meal', () => {
  const amounts = (s: ReturnType<typeof start>) => s.items.map((e) => e.item.grams);
  it('scales every item by the change in count, and back again', () => {
    let s = editorReducer(initialState([toEditItem(item('a', 33)), toEditItem(item('b', 5))]), { type: 'scaleMeal', portions: 0.5 });
    expect(amounts(s)).toEqual([16.5, 2.5]);
    expect(s.items.map((e) => e.baseGrams)).toEqual([33, 5]);
    s = editorReducer(s, { type: 'scaleMeal', portions: 2 });
    expect(amounts(s)).toEqual([66, 10]);
    expect(editorReducer(s, { type: 'scaleMeal', portions: 0 })).toBe(s);
    expect(amounts(editorReducer(s, { type: 'scaleMeal', portions: 1 }))).toEqual([33, 5]);
  });
  it('keeps the name and count through item edits and saves them', () => {
    let s = editorReducer(start(), { type: 'setTitle', title: ' Skinkmacka ' });
    s = editorReducer(s, { type: 'scaleMeal', portions: 2 });
    s = editorReducer(s, { type: 'setGrams', id: 'a', grams: 10 });
    s = editorReducer(s, { type: 'remove', id: 'b' });
    const saved = buildMeal({ id: 'm', createdAt: 1, updatedAt: 1, eatenAt: 1, day: '2026-12-24', items: [] }, s, 2, 'x');
    expect(saved).toMatchObject({ title: 'Skinkmacka', portions: 2 });
    expect(initialState([], saved)).toMatchObject({ title: 'Skinkmacka', portions: 2 });
  });
  it('takes the name from a new answer unless the person has typed one', () => {
    expect(answered(initialState([], { title: 'Macka', portions: 2 }), [], 'Gröt')).toEqual({ items: [], title: 'Gröt' });
    const typed = editorReducer(start(), { type: 'setTitle', title: 'Frukost' });
    expect(answered(typed, [], 'Gröt')).toMatchObject({ title: 'Frukost' });
  });
});

describe('an item added by hand', () => {
  it('waits for the model through the choice of its food, and takes its amount and unit', () => {
    let s = editorReducer(initialState(), { type: 'add', item: manualItem('n'), unsized: true });
    s = editorReducer(s, { type: 'link', id: 'n', ref: { kind: 'food', foodId: 'lmv:1' }, label: 'Matfettsblandning' });
    expect(s.items[0]!.unsized).toBe(true);
    s = editorReducer(s, { type: 'sized', id: 'n', grams: 10, unit: { kind: 'portion', grams: 5 } });
    expect(s.items[0]!.item.grams).toBe(10);
    expect(s.items[0]!.baseGrams).toBe(5);
  });
});

describe('not the usual after all', () => {
  it('takes the name read without it, once', () => {
    const s = initialState([{ ...toEditItem(item('a', 100)), usual: 'ord' }]);
    const next = editorReducer(s, { type: 'notUsual', id: 'a' });
    expect(next.items[0]).toMatchObject({ item: { label: 'ord' }, touched: true });
    expect(next.items[0]!.usual).toBeUndefined();
    expect(editorReducer(next, { type: 'notUsual', id: 'a' })).toEqual(next);
  });
});
