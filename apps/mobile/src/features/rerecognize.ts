/**
 * Recognizing a meal again from its original photos and words after the user changed a text. Pure parts: what to tell
 * the model about the user's changes, and how the new answer is combined with what the user set by hand.
 */

import { withEatenShare, type Meal, type MealItem, type MealSuggestion, type RecipeReading } from '@scc/core';
import { hasNewLabel, toEditItem, type EditItem, type EditorState } from './editor';
import type { PendingPhoto } from './pending-photo';

/** What a meal was recognized from. */
export interface MealSource {
  readonly photos: readonly PendingPhoto[];
  readonly note: string;
  readonly barcode?: string;
  /** The recipe the dish was made from, read from a link or screenshots; kept so that recognizing again does not read it again. */
  readonly recipe?: RecipeReading;
  /** What `recipe` was read from (its link, or the words and photos), so that it is not read again for the same. */
  readonly recipeFrom?: string;
  /** The words besides a recipe written out in the note. */
  readonly recipeWords?: string;
  /** Items the inputs do not account for (the photos they came from are gone): recognizing adds to them. */
  readonly fixed?: readonly string[];
  /** The user's changes to earlier answers, oldest first. */
  readonly corrections: readonly string[];
  /** Items whose amount or food the user has set. */
  readonly touched: readonly string[];
}

export const newSource = (s: Pick<MealSource, 'photos' | 'note'> & Partial<MealSource>): MealSource => ({ corrections: [], touched: [], ...s });

/**
 * The meal with the person's own words for it: what they wrote, trimmed, which later words are read against. A meal
 * with no source keeps the words it had; a source with no words clears them.
 */
export function withWords(meal: Meal, source: MealSource | null): Meal {
  if (!source) return meal;
  const { text: _, ...rest } = meal;
  // A recipe written out is not words about the meal: only what was said besides it is read against later.
  const text = (source.recipeWords ?? source.note).trim();
  return text ? { ...rest, text } : rest;
}

const LINK = /https?:\/\/\S+/i;

/** The recipe link in the words, if any, and the words without it. */
export function splitLink(note: string): { readonly url?: string; readonly words: string } {
  const found = LINK.exec(note)?.[0];
  return found ? { url: found.replace(/[.,;:!?)\]]+$/, ''), words: note.replace(found, '').trim() } : { words: note.trim() };
}

export const canRecognize = (s: MealSource | null): s is MealSource => s !== null && (s.photos.length > 0 || s.note.trim() !== '' || s.recipe !== undefined);

const key = (label: string) => label.trim().toLowerCase();
const quote = (s: string) => `"${s.trim().replace(/"/g, "'")}"`;

/** Added by the user, or not covered by the inputs any more: it stays as it is, and the model must not count it again. */
export const isOwn = (e: EditItem, fixed: readonly string[] = []): boolean => e.item.via === 'manual' || fixed.includes(e.item.id);

const amountOf = (e: EditItem): number => Math.round(e.item.servedGrams ?? e.item.grams);

/** Names and removals: they hold from now on. `known` are the labels of the latest answer. */
export function correctionsOf(state: EditorState, known: readonly string[], fixed: readonly string[] = []): string[] {
  const renamed = state.items
    .filter((e) => !isOwn(e, fixed) && hasNewLabel(e))
    .map((e) => `What was taken for ${quote(e.matchedLabel)} is ${quote(e.item.label)}${e.touched && amountOf(e) > 0 ? `, ${amountOf(e)} g` : ''}.`);
  const present = new Set(state.items.filter((e) => !isOwn(e, fixed)).map((e) => key(e.matchedLabel)));
  const removed = known.filter((l) => !present.has(key(l))).map((l) => `${quote(l)} is not part of the meal: leave it out.`);
  return [...renamed, ...removed];
}

/** What the user set by hand, as it is now; said again each time since it may change. */
export function settledOf(state: EditorState, fixed: readonly string[] = []): string[] {
  return state.items.flatMap((e) => {
    if (!e.item.label.trim()) return [];
    if (isOwn(e, fixed)) return [`Leave out ${quote(e.item.label)}: it is already counted.`];
    return e.touched && !hasNewLabel(e) ? [`${quote(e.item.label)} is right, ${amountOf(e)} g: list it once, by exactly that name.`] : [];
  });
}

/** Later corrections repeat what still holds, so exact repeats are sent once. */
export const addCorrections = (earlier: readonly string[], now: readonly string[]): string[] => [...new Set([...earlier, ...now])];

/** The user's words and changes, as the one note the model reads. */
export const noteFor = (s: MealSource, settled: readonly string[] = []): string => [s.recipeWords ?? splitLink(s.note).words, ...s.corrections, ...settled].filter(Boolean).join('\n');

/**
 * The new answer, except where the user decided: an item they set the amount or food of keeps that while its name is
 * the same, items they added stay, and what they left of an item still applies.
 */
export function mergeRecognized(state: EditorState, items: MealSuggestion['items'], fixed: readonly string[] = []): EditItem[] {
  const own = state.items.filter((e) => isOwn(e, fixed));
  const old = state.items.filter((e) => !isOwn(e, fixed));
  const take = (label: string): EditItem | undefined => {
    const i = old.findIndex((e) => key(e.item.label) === key(label));
    return i < 0 ? undefined : old.splice(i, 1)[0];
  };
  const earliest = Math.min(...old.map((e) => e.item.loggedAt));
  // Answer items that are none of the earlier ones by name.
  const fresh = new Set<EditItem>();
  const merged = items.map((s): EditItem => {
    const before = take(s.item.label);
    if (before && before.touched && !hasNewLabel(before)) return before;
    const loggedAt = before?.item.loggedAt ?? (Number.isFinite(earliest) ? earliest : s.item.loggedAt);
    const item: MealItem = { ...s.item, loggedAt };
    const made = toEditItem(before && before.item.servedGrams !== undefined ? withEatenShare({ ...item, servedGrams: item.grams }, before.share) : item, s.kind);
    const e: EditItem = { ...made, ...(s.usual ? { usual: s.usual } : {}), ...(s.labelGap ? { labelGap: s.labelGap } : {}) };
    if (!before) fresh.add(e);
    return e;
  });
  // Never lose what the user set. A new name in the answer with exactly that amount is the same food under the name the user's
  // words now give it (mandel became rostade saltade mandlar), so it is not added twice.
  const answered = new Set([...fresh].map((e) => Math.round(e.item.servedGrams ?? e.item.grams)));
  const lost = old.filter((e) => e.touched && !hasNewLabel(e) && !answered.has(amountOf(e)));
  // The model was told to leave out what the user added; if it listed it anyway, the user's own stays and its goes.
  const taken = new Set([...lost, ...own].map((e) => key(e.item.label)));
  const first = own.filter((e) => fixed.includes(e.item.id));
  return [...first, ...merged.filter((e) => !fresh.has(e) || !taken.has(key(e.item.label))), ...lost, ...own.filter((e) => !first.includes(e))];
}

