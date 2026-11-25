/**
 * Recognizing a meal again from its original photos and words after the user changed a text. Pure parts: what to tell
 * the model about the user's changes, and how the new answer is combined with what the user set by hand.
 */

import { withEatenShare, type MealItem, type MealSuggestion } from '@scc/core';
import { hasNewLabel, toEditItem, type EditItem, type EditorState } from './editor';
import type { PendingPhoto } from './pending-photo';

/** What a meal was recognized from. */
export interface MealSource {
  readonly photos: readonly PendingPhoto[];
  readonly note: string;
  readonly barcode?: string;
  /** Photos as illustration of the words (filling gaps), rather than the meal itself. */
  readonly recall?: boolean;
  /** The user's changes to earlier answers, oldest first. */
  readonly corrections: readonly string[];
  /** Items whose amount or food the user has set. */
  readonly touched: readonly string[];
}

export const newSource = (s: Pick<MealSource, 'photos' | 'note'> & Partial<MealSource>): MealSource => ({ corrections: [], touched: [], ...s });

export const canRecognize = (s: MealSource | null): s is MealSource => s !== null && (s.photos.length > 0 || s.note.trim() !== '');

const key = (label: string) => label.trim().toLowerCase();
const quote = (s: string) => `"${s.trim().replace(/"/g, "'")}"`;

/** Added by the user, not by the model: it stays as it is, and the model must not count it again. */
export const isOwn = (e: EditItem): boolean => e.item.via === 'manual' && !e.item.suggested;

const amountOf = (e: EditItem): number => Math.round(e.item.servedGrams ?? e.item.grams);

/** Names and removals: they hold from now on. `known` are the labels of the latest answer. */
export function correctionsOf(state: EditorState, known: readonly string[]): string[] {
  const renamed = state.items
    .filter((e) => !isOwn(e) && hasNewLabel(e))
    .map((e) => `What was taken for ${quote(e.matchedLabel)} is ${quote(e.item.label)}${e.touched && amountOf(e) > 0 ? `, ${amountOf(e)} g` : ''}.`);
  const present = new Set(state.items.filter((e) => !isOwn(e)).map((e) => key(e.matchedLabel)));
  const removed = known.filter((l) => !present.has(key(l))).map((l) => `${quote(l)} is not part of the meal: leave it out.`);
  return [...renamed, ...removed];
}

/** What the user set by hand, as it is now; said again each time since it may change. */
export function settledOf(state: EditorState): string[] {
  return state.items.flatMap((e) => {
    if (!e.item.label.trim()) return [];
    if (isOwn(e)) return [`Leave out ${quote(e.item.label)}: it is already counted.`];
    return e.touched && !hasNewLabel(e) ? [`${quote(e.item.label)} is right, ${amountOf(e)} g: list it once, by exactly that name.`] : [];
  });
}

/** Later corrections repeat what still holds, so exact repeats are sent once. */
export const addCorrections = (earlier: readonly string[], now: readonly string[]): string[] => [...new Set([...earlier, ...now])];

/** The user's words and changes, as the one note the model reads. */
export const noteFor = (s: MealSource, settled: readonly string[] = []): string => [s.note.trim(), ...s.corrections, ...settled].filter(Boolean).join('\n');

/**
 * The new answer, except where the user decided: an item they set the amount or food of keeps that while its name is
 * the same, items they added stay, and what they left of an item still applies.
 */
export function mergeRecognized(state: EditorState, items: MealSuggestion['items']): EditItem[] {
  const old = [...state.items];
  const take = (label: string): EditItem | undefined => {
    const i = old.findIndex((e) => !isOwn(e) && key(e.item.label) === key(label));
    return i < 0 ? undefined : old.splice(i, 1)[0];
  };
  const earliest = Math.min(...state.items.map((e) => e.item.loggedAt));
  const merged = items.map((s): EditItem => {
    const before = take(s.item.label);
    if (before && before.touched && !hasNewLabel(before)) return before;
    const loggedAt = before?.item.loggedAt ?? (Number.isFinite(earliest) ? earliest : s.item.loggedAt);
    const item: MealItem = { ...s.item, loggedAt };
    return toEditItem(before && before.item.servedGrams !== undefined ? withEatenShare({ ...item, servedGrams: item.grams }, before.share) : item, s.kind);
  });
  // Never lose what the user set, even if the new answer has another name for it.
  return [...merged, ...old.filter((e) => e.touched && !isOwn(e) && !hasNewLabel(e)), ...state.items.filter(isOwn)];
}

/** Names the user changed that the model has not seen yet. */
export const hasUnseenNames = (state: EditorState): boolean => state.items.some((e) => !isOwn(e) && hasNewLabel(e));
