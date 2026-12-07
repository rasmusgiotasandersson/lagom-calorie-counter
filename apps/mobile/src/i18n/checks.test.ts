import { describe, expect, it } from 'vitest';
import { checkGlossary, checkReviewed, reviewHash, checkSource, checkTranslations, placeholders } from './checks';

const source = {
  a: { text: 'Hello', note: 'Greeting.' },
  b: { text: '{{kcal}} kcal', note: 'Total.' },
};

describe('placeholders', () => {
  it('extracts a unique sorted set', () => {
    expect(placeholders('{{b}} and {{ a }} and {{b}}')).toEqual(['a', 'b']);
    expect(placeholders('none')).toEqual([]);
  });
});

describe('checkSource', () => {
  it('passes a complete catalog', () => expect(checkSource(source)).toEqual([]));
  it('flags empty note and empty text', () => {
    const errs = checkSource({ x: { text: 'T', note: '  ' }, y: { text: '', note: 'n' } });
    expect(errs).toHaveLength(2);
    expect(errs[0]).toContain('"x"');
    expect(errs[1]).toContain('"y"');
  });
});

describe('checkTranslations', () => {
  it('passes a matching file', () => {
    expect(checkTranslations(source, { sv: { a: 'Hej', b: '{{kcal}} kcal' } })).toEqual([]);
  });
  it('flags missing and extra keys', () => {
    const errs = checkTranslations(source, { sv: { a: 'Hej', z: 'x' } });
    expect(errs.some((e) => e.includes('missing key "b"'))).toBe(true);
    expect(errs.some((e) => e.includes('extra key "z"'))).toBe(true);
  });
  it('flags placeholder mismatch', () => {
    const errs = checkTranslations(source, { sv: { a: 'Hej', b: '{{energi}} kcal' } });
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain('placeholders');
  });
});

describe('checkGlossary', () => {
  const locales = ['en', 'sv'];
  it('passes a complete term', () => {
    expect(checkGlossary({ t: { note: 'n', translations: { en: 'a', sv: 'b' } } }, locales)).toEqual([]);
  });
  it('flags missing note and missing translation', () => {
    const errs = checkGlossary({ t: { note: '', translations: { en: 'a' } } }, locales);
    expect(errs).toHaveLength(2);
  });
});

describe('reviewHash', () => {
  it('is stable and changes with any of its three inputs', () => {
    const base = reviewHash('Hello', 'Greeting.', 'Hej');
    expect(reviewHash('Hello', 'Greeting.', 'Hej')).toBe(base);
    expect(base).toMatch(/^[0-9a-f]{14}$/);
    expect(reviewHash('Hello!', 'Greeting.', 'Hej')).not.toBe(base);
    expect(reviewHash('Hello', 'Greeting', 'Hej')).not.toBe(base);
    expect(reviewHash('Hello', 'Greeting.', 'Hej!')).not.toBe(base);
  });
  it('does not confuse field boundaries', () => {
    expect(reviewHash('ab', 'c', 'd')).not.toBe(reviewHash('a', 'bc', 'd'));
  });
});

describe('checkReviewed', () => {
  const tr = { sv: { a: 'Hej', b: '{{kcal}} kcal' } };
  const good = {
    sv: { a: reviewHash('Hello', 'Greeting.', 'Hej'), b: reviewHash('{{kcal}} kcal', 'Total.', '{{kcal}} kcal') },
  };
  it('passes when every hash matches', () => expect(checkReviewed(source, tr, good)).toEqual([]));
  it('flags a missing hash', () => {
    const errs = checkReviewed(source, tr, { sv: { a: good.sv.a } });
    expect(errs).toEqual(['sv: "b" changed since it was last reviewed; run pnpm --filter @scc/mobile i18n:review']);
  });
  it('flags a missing locale record', () => expect(checkReviewed(source, tr, {})).toHaveLength(2));
  it('flags a changed translation, English text or note', () => {
    expect(checkReviewed(source, { sv: { ...tr.sv, a: 'Hallå' } }, good)).toHaveLength(1);
    expect(checkReviewed({ ...source, a: { text: 'Hi', note: 'Greeting.' } }, tr, good)).toHaveLength(1);
    expect(checkReviewed({ ...source, a: { text: 'Hello', note: 'Other.' } }, tr, good)).toHaveLength(1);
  });
  it('ignores recorded keys that no longer exist', () => {
    expect(checkReviewed(source, tr, { sv: { ...good.sv, gone: 'abc' } })).toEqual([]);
  });
});
