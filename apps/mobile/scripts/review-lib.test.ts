import { describe, expect, it } from 'vitest';
import { reviewHash } from '../src/i18n/checks';
import { batch, judge, pruneRecord, recordReviewed, selectItems, serializeLocale } from './review-lib';

const source = {
  a: { text: 'Hello', note: 'Greeting.' },
  b: { text: '{{kcal}} kcal', note: 'Total.' },
  c: { text: 'Save', note: 'Button.' },
};
const file = { a: 'Hej', b: '{{kcal}} kcal', c: 'Spara' };

describe('selectItems', () => {
  it('selects everything when nothing is recorded', () => {
    expect(selectItems(source, file, undefined, false).map((i) => i.key)).toEqual(['a', 'b', 'c']);
  });
  it('skips keys whose hash matches and keeps changed ones', () => {
    const rec = { a: reviewHash('Hello', 'Greeting.', 'Hej'), c: reviewHash('Save', 'Button.', 'Sparra') };
    expect(selectItems(source, file, rec, false).map((i) => i.key)).toEqual(['b', 'c']);
  });
  it('selects all with all=true', () => {
    const rec = { a: reviewHash('Hello', 'Greeting.', 'Hej') };
    expect(selectItems(source, file, rec, true)).toHaveLength(3);
  });
  it('carries english, note and translation', () => {
    expect(selectItems(source, file, undefined, false)[0]).toEqual({
      key: 'a',
      english: 'Hello',
      note: 'Greeting.',
      translation: 'Hej',
    });
  });
});

describe('batch', () => {
  it('splits into batches of the given size', () => {
    expect(batch([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(batch([], 40)).toEqual([]);
  });
});

describe('judge', () => {
  const item = { key: 'b', english: '{{kcal}} kcal', note: 'Total.', translation: '{{kcal}} kcl' };
  it('missing answer', () => expect(judge(item, undefined, true)).toEqual({ kind: 'missing' }));
  it('ok', () => expect(judge(item, { key: 'b', ok: true, problem: '', suggestion: '' }, true)).toEqual({ kind: 'ok' }));
  const bad = { key: 'b', ok: false, problem: 'typo' };
  it('applies a valid suggestion with apply', () => {
    expect(judge(item, { ...bad, suggestion: '{{kcal}} kcal ' }, true)).toEqual({ kind: 'fixed', text: '{{kcal}} kcal' });
  });
  it('reports a valid suggestion without apply', () => {
    expect(judge(item, { ...bad, suggestion: '{{kcal}} kcal' }, false)).toEqual({
      kind: 'problem',
      problem: 'typo',
      suggestion: '{{kcal}} kcal',
    });
  });
  it('refuses a suggestion with other placeholders', () => {
    expect(judge(item, { ...bad, suggestion: '{{energi}} kcal' }, true).kind).toBe('problem');
  });
  it('refuses an empty or unchanged suggestion', () => {
    expect(judge(item, { ...bad, suggestion: '' }, true).kind).toBe('problem');
    expect(judge(item, { ...bad, suggestion: '{{kcal}} kcl' }, true).kind).toBe('problem');
  });
});

describe('records', () => {
  it('recordReviewed hashes the given translation without mutating', () => {
    const before = { sv: { a: 'x' } };
    const after = recordReviewed(before, 'sv', source, 'c', 'Spara!');
    expect(after.sv!.c).toBe(reviewHash('Save', 'Button.', 'Spara!'));
    expect(after.sv!.a).toBe('x');
    expect(before.sv).toEqual({ a: 'x' });
  });
  it('pruneRecord drops removed keys and sorts', () => {
    const out = pruneRecord({ sv: { c: '1', gone: '2', a: '3' } }, source);
    expect(Object.keys(out.sv!)).toEqual(['a', 'c']);
  });
});

describe('serializeLocale', () => {
  it('keeps order and raw UTF-8, ends with a newline', () => {
    expect(serializeLocale({ z: 'å', a: 'ö' })).toBe('{\n  "z": "å",\n  "a": "ö"\n}\n');
  });
});
