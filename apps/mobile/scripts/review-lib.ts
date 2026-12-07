/** Pure parts of the translation review: selection, batching, applying a model answer. No I/O, so it is unit-tested. */
import { placeholders, reviewHash, type ReviewedRecord, type SourceCatalog } from '../src/i18n/checks';

export interface ReviewItem {
  key: string;
  english: string;
  note: string;
  translation: string;
}

export interface ModelAnswer {
  key: string;
  ok: boolean;
  problem: string;
  suggestion: string;
}

/** Keys of `file` (in source order) that need review: hash missing or different, or all of them with `all`. */
export function selectItems(
  source: SourceCatalog,
  file: Record<string, string>,
  recorded: Record<string, string> | undefined,
  all: boolean,
): ReviewItem[] {
  const items: ReviewItem[] = [];
  for (const [key, entry] of Object.entries(source)) {
    const translation = file[key];
    if (translation === undefined) continue;
    if (!all && recorded?.[key] === reviewHash(entry.text, entry.note, translation)) continue;
    items.push({ key, english: entry.text, note: entry.note, translation });
  }
  return items;
}

export function batch<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export type Outcome =
  | { kind: 'ok' }
  | { kind: 'fixed'; text: string }
  | { kind: 'problem'; problem: string; suggestion: string; reason?: string }
  | { kind: 'missing' };

/**
 * What to do with one model answer. A usable suggestion has the same placeholders as the English and differs
 * from the current text; it is only `fixed` when `apply` is set.
 */
export function judge(item: ReviewItem, answer: ModelAnswer | undefined, apply: boolean): Outcome {
  if (!answer) return { kind: 'missing' };
  if (answer.ok) return { kind: 'ok' };
  const suggestion = answer.suggestion.trim();
  const base = { kind: 'problem' as const, problem: answer.problem, suggestion };
  if (!suggestion) return { ...base, reason: 'no suggestion given' };
  if (suggestion === item.translation) return { ...base, reason: 'suggestion equals the current text' };
  if (placeholders(suggestion).join('|') !== placeholders(item.english).join('|')) {
    return { ...base, reason: 'suggestion changes the {{placeholders}}' };
  }
  if (!apply) return base;
  return { kind: 'fixed', text: suggestion };
}

/** Records the hash for a reviewed (ok or corrected) item. Returns a new record; the input is not mutated. */
export function recordReviewed(
  reviewed: ReviewedRecord,
  locale: string,
  source: SourceCatalog,
  key: string,
  translation: string,
): ReviewedRecord {
  const entry = source[key]!;
  return { ...reviewed, [locale]: { ...reviewed[locale], [key]: reviewHash(entry.text, entry.note, translation) } };
}

/** Sorted keys, only keys that still exist in the source. */
export function pruneRecord(reviewed: ReviewedRecord, source: SourceCatalog): ReviewedRecord {
  const out: ReviewedRecord = {};
  for (const locale of Object.keys(reviewed).sort()) {
    const inner: Record<string, string> = {};
    for (const key of Object.keys(reviewed[locale]!).sort()) {
      if (key in source) inner[key] = reviewed[locale]![key]!;
    }
    out[locale] = inner;
  }
  return out;
}

/** Locale file as it is on disk: key order kept, 2-space indent, raw UTF-8, trailing newline. */
export function serializeLocale(file: Record<string, string>): string {
  return JSON.stringify(file, null, 2) + '\n';
}
