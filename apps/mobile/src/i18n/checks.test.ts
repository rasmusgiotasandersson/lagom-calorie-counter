import { describe, expect, it } from 'vitest';
import { checkGlossary, checkSource, checkTranslations, placeholders } from './checks';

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
