/** Pure checking logic for the i18n resources. No I/O, so it can be unit-tested. */

export type SourceCatalog = Record<string, { text: string; note: string }>;
export type Glossary = Record<string, { note?: string; translations?: Record<string, string> }>;

const PLACEHOLDER = /\{\{\s*([^}\s,]+)[^}]*\}\}/g;

export function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))].sort();
}

const blank = (s: unknown) => typeof s !== 'string' || s.trim() === '';

export function checkSource(source: SourceCatalog): string[] {
  const errors: string[] = [];
  for (const [key, entry] of Object.entries(source)) {
    if (blank(entry?.text)) errors.push(`source: "${key}" has empty or missing text`);
    if (blank(entry?.note)) errors.push(`source: "${key}" has empty or missing note (translator context is required)`);
  }
  return errors;
}

/** `translations` maps locale code to its flat key/text file (source language excluded). */
export function checkTranslations(source: SourceCatalog, translations: Record<string, Record<string, string>>): string[] {
  const errors: string[] = [];
  for (const [locale, file] of Object.entries(translations)) {
    for (const key of Object.keys(source)) {
      if (!(key in file)) errors.push(`${locale}: missing key "${key}"`);
    }
    for (const key of Object.keys(file)) {
      if (!(key in source)) errors.push(`${locale}: extra key "${key}" not in source`);
    }
    for (const [key, entry] of Object.entries(source)) {
      const value = file[key];
      if (value === undefined) continue;
      if (blank(value)) {
        errors.push(`${locale}: "${key}" is empty`);
        continue;
      }
      const want = placeholders(entry.text);
      const got = placeholders(value);
      if (want.join('|') !== got.join('|')) {
        errors.push(`${locale}: "${key}" placeholders {${got.join(', ')}} do not match source {${want.join(', ')}}`);
      }
    }
  }
  return errors;
}

/** `locales` is every supported locale code, including the source language. */
export function checkGlossary(glossary: Glossary, locales: string[]): string[] {
  const errors: string[] = [];
  for (const [term, entry] of Object.entries(glossary)) {
    if (blank(entry?.note)) errors.push(`glossary: "${term}" has empty or missing note`);
    for (const locale of locales) {
      if (blank(entry?.translations?.[locale])) errors.push(`glossary: "${term}" has no translation for "${locale}"`);
    }
  }
  return errors;
}

/** Per locale, per key: the review hash recorded when a model last reviewed that translation. */
export type ReviewedRecord = Record<string, Record<string, string>>;

/**
 * Fingerprint of everything a review judged: the English text, the translator note and the translation.
 * cyrb53 (53-bit, hex), written out here so this file stays free of node:crypto and platform APIs.
 */
export function reviewHash(text: string, note: string, translation: string): string {
  const str = JSON.stringify([text, note, translation]);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const n = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return n.toString(16).padStart(14, '0');
}

/** Every translation must have been reviewed in its current form. Record entries for removed keys are ignored. */
export function checkReviewed(
  source: SourceCatalog,
  translations: Record<string, Record<string, string>>,
  reviewed: ReviewedRecord,
): string[] {
  const errors: string[] = [];
  for (const [locale, file] of Object.entries(translations)) {
    for (const [key, entry] of Object.entries(source)) {
      const value = file[key];
      if (value === undefined) continue;
      if (reviewed[locale]?.[key] !== reviewHash(entry.text, entry.note, value)) {
        errors.push(`${locale}: "${key}" changed since it was last reviewed; run pnpm --filter @scc/mobile i18n:review`);
      }
    }
  }
  return errors;
}

export function checkAll(input: {
  source: SourceCatalog;
  translations: Record<string, Record<string, string>>;
  glossary: Glossary;
  locales: string[];
  reviewed: ReviewedRecord;
}): string[] {
  return [
    ...checkSource(input.source),
    ...checkTranslations(input.source, input.translations),
    ...checkGlossary(input.glossary, input.locales),
    ...checkReviewed(input.source, input.translations, input.reviewed),
  ];
}
