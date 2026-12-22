import { describe, expect, it } from 'vitest';
import type { MealItem } from '@scc/core';
import { editorReducer, initialState, manualItem, toEditItem, type EditorState } from '../editor';
import { addCorrections, canRecognize, correctionsOf, mergeRecognized, newSource, noteFor, settledOf, splitLink, withWords } from '../rerecognize';

const item = (id: string, label: string, grams = 100, over: Partial<MealItem> = {}): MealItem => ({ id, label, grams, via: 'live', loggedAt: 1, suggested: { label, grams, confidence: 1 }, ...over });
const answer = (...items: MealItem[]) => items.map((i) => ({ item: { ...i, loggedAt: 99 }, kind: 'primitive' as const, candidates: [] }));
const start = (): EditorState => initialState([toEditItem(item('a', 'ris')), toEditItem(item('b', 'kyckling'))]);
const rename = (s: EditorState, id: string, label: string) => editorReducer(s, { type: 'setLabel', id, label });

describe('recognizing again', () => {
  it('needs a photo or words', () => {
    expect(canRecognize(null)).toBe(false);
    expect(canRecognize(newSource({ photos: [], note: ' ' }))).toBe(false);
    expect(canRecognize(newSource({ photos: [], note: 'ris' }))).toBe(true);
  });

  it('can start from a recipe alone', () => {
    const recipe = { title: 'Pannkakor', ingredients: [{ name: 'mjölk', grams: 600 }] };
    expect(canRecognize(newSource({ photos: [], note: '', recipe }))).toBe(true);
  });

  it('says what was renamed and removed, with an amount only when it was set', () => {
    let s = rename(start(), 'a', 'bulgur');
    expect(correctionsOf(s, ['ris', 'kyckling'])).toEqual(['What was taken for "ris" is "bulgur".']);
    s = editorReducer(s, { type: 'setGrams', id: 'a', grams: 180 });
    s = editorReducer(s, { type: 'remove', id: 'b' });
    expect(correctionsOf(s, ['ris', 'kyckling'])).toEqual(['What was taken for "ris" is "bulgur", 180 g.', '"kyckling" is not part of the meal: leave it out.']);
    expect(correctionsOf(start(), ['ris', 'kyckling'])).toEqual([]);
  });

  it('a cleared name is not a correction', () => {
    expect(correctionsOf(rename(start(), 'a', ' '), ['ris', 'kyckling'])).toEqual([]);
  });

  it('keeps earlier corrections and sends each once, after the user\'s words', () => {
    const corrections = addCorrections(['x', 'y'], ['y', 'z']);
    expect(noteFor(newSource({ photos: [], note: 'lunch', corrections }), ['s'])).toBe('lunch\nx\ny\nz\ns');
  });

  it('keeps what the user set by hand, and replaces the rest', () => {
    let s = editorReducer(start(), { type: 'setGrams', id: 'a', grams: 250 });
    s = editorReducer(s, { type: 'add', item: manualItem('m', 'banan') });
    s = rename(s, 'b', 'kalkon');
    expect(settledOf(s)).toEqual(['"ris" is right, 250 g: list it once, by exactly that name.', 'Leave out "banan": it is already counted.']);
    const merged = mergeRecognized(s, answer(item('n1', 'Ris', 90), item('n2', 'kalkon', 120)));
    expect(merged.map((e) => [e.item.id, e.item.grams])).toEqual([['a', 250], ['n2', 120], ['m', 100]]);
    expect(merged[1]!.item.loggedAt).toBe(1);
  });

  it('does not lose an item the user set when the new answer leaves it out', () => {
    const s = editorReducer(start(), { type: 'link', id: 'a', ref: { kind: 'food', foodId: 'f' } });
    expect(mergeRecognized(s, answer(item('n', 'kyckling'))).map((e) => e.item.id)).toEqual(['n', 'a']);
  });

  it('does not add it twice when the user\'s words renamed it and the answer has its amount', () => {
    const s = editorReducer(initialState([toEditItem(item('a', 'mandel', 67))]), { type: 'setGrams', id: 'a', grams: 40 });
    expect(mergeRecognized(s, answer(item('n', 'rostade saltade mandlar', 40))).map((e) => e.item.id)).toEqual(['n']);
  });

  it('keeps the user\'s own item when the model lists it anyway', () => {
    const s = editorReducer(start(), { type: 'add', item: manualItem('m', 'banan') });
    expect(mergeRecognized(s, answer(item('n1', 'ris'), item('n2', 'banan'))).map((e) => e.item.id)).toEqual(['n1', 'm']);
  });

  it('a renamed item gives up its old food but keeps what was left of it', () => {
    let s = initialState([toEditItem(item('a', 'ris', 50, { servedGrams: 100 }))]);
    s = rename(s, 'a', 'bulgur');
    const [e] = mergeRecognized(s, answer(item('n', 'bulgur', 200)));
    expect(e!.item).toMatchObject({ id: 'n', grams: 100, servedGrams: 200 });
  });
});

describe('adding to a meal whose photos are gone', () => {
  const fixed = ['a', 'b'];

  it('tells the model to leave out what is there, and keeps it first', () => {
    expect(settledOf(start(), fixed)).toEqual(['Leave out "ris": it is already counted.', 'Leave out "kyckling": it is already counted.']);
    expect(correctionsOf(rename(start(), 'a', 'bulgur'), [], fixed)).toEqual([]);
    const merged = mergeRecognized(start(), answer(item('n', 'glass', 80)), fixed);
    expect(merged.map((e) => e.item.id)).toEqual(['a', 'b', 'n']);
    // What is added now was logged now.
    expect(merged[2]!.item.loggedAt).toBe(99);
  });

  it('does not add again what the model lists anyway', () => {
    expect(mergeRecognized(start(), answer(item('n', 'Ris', 90)), fixed).map((e) => e.item.id)).toEqual(['a', 'b']);
  });
});

describe('a recipe link in the words', () => {
  it('is taken apart from the words', () => {
    expect(splitLink('halv portion https://x.se/r?a=1.')).toEqual({ url: 'https://x.se/r?a=1', words: 'halv portion' });
    expect(splitLink(' lunch ')).toEqual({ words: 'lunch' });
    expect(noteFor(newSource({ photos: [], note: 'https://x.se/r' }))).toBe('');
  });
});

describe('a recipe written out', () => {
  const source = { photos: [], note: 'Soup: 3 dl lentils, 1 onion. I had half', corrections: [], touched: [], recipeWords: 'I had half' };
  it('is read as a recipe, and only what was said besides it goes with the meal', () => {
    expect(noteFor(source)).toBe('I had half');
    expect(withWords({ text: 'old' } as never, source)).toEqual({ text: 'I had half' });
    expect(withWords({ text: 'old' } as never, { ...source, recipeWords: '' })).toEqual({});
  });
});
