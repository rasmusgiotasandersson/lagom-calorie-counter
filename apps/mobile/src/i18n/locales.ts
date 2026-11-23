import { source, type SourceKey } from './source';
import sv from './locales/sv.json';

/** Source language. Its strings come from source.ts, so there is no en.json to drift. */
export const SOURCE_LOCALE = 'en';

/**
 * Supported locales. To add a language: add locales/<code>.json and one line to `translations` below.
 * Everything else (the language list, the checks, device-language matching) derives from this.
 */
const translations: Record<string, Record<string, string>> = {
  sv,
};

const en = Object.fromEntries(Object.entries(source).map(([key, entry]) => [key, entry.text])) as Record<
  SourceKey,
  string
>;

export const resources: Record<string, Record<string, string>> = { [SOURCE_LOCALE]: en, ...translations };

export const supportedLocales: string[] = Object.keys(resources);

/** Translation files only (excludes the source language); used by the check. */
export const translationFiles = translations;
