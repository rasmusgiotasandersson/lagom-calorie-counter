/**
 * Turning a model's recognition result into editable meal items, applying the model's benchmark-derived gram
 * correction (spec: Models). The raw estimate is kept in `suggested`, so the correction can be re-derived later.
 */

import type { LoggedVia, MealItem } from './model';
import type { RecognitionResult, RecognizedItem } from './ports';

export interface ModelProfile {
  readonly modelId: string;
  /** Multiplier applied to the model's gram estimates: total true weight / total predicted, from the benchmark. */
  readonly gramsFactor: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * What one step of an item's final amount is. Pieces the model counted win; then a package's count; then the unit of
 * the earlier item this one repeats, when that was counted in pieces (the copy's grams decide how many); otherwise the
 * item is one portion of its amount, the plate as estimated. None for an item without weight. This is the model's own
 * guess at the weight of a piece (its grams over its count); resolveSuggestion replaces it with a known weight (the
 * repeated item's, else the product's `pieceGrams`) when there is one.
 */
export function unitFor(grams: number, recognized: Pick<RecognizedItem, 'pieces' | 'pack' | 'portion'>, repeated?: MealItem['unit'], serving?: number): MealItem['unit'] | undefined {
  if (!(grams > 0)) return undefined;
  if (recognized.pieces !== undefined && recognized.pieces > 0) return { kind: 'piece', grams: round1(grams / recognized.pieces) };
  const count = recognized.pack?.count;
  if (count !== undefined && count > 0) return { kind: 'piece', grams: round1(grams / count) };
  if (repeated?.kind === 'piece') return repeated;
  // One portion: the producer's serving, else the model's usual helping, else what it was before, else this amount.
  return { kind: 'portion', grams: serving || recognized.portion || repeated?.grams || grams };
}

export function suggestedItems(
  result: RecognitionResult,
  profile: ModelProfile,
  newId: () => string,
  logged: { readonly via: LoggedVia; readonly at: number },
): MealItem[] {
  if (!(profile.gramsFactor > 0)) throw new RangeError(`gramsFactor must be positive, got ${profile.gramsFactor}`);
  return result.items.map((item) => {
    // The factor was measured on weights judged from photos; words, judged or stated, have their own (amounts.ts).
    const grams = Math.round(item.grams * ((item.amountFrom ?? 'photo') === 'photo' ? profile.gramsFactor : 1));
    // Only pieces are recorded here; no unit means one portion of the amount, which resolveSuggestion writes out.
    const unit = unitFor(grams, item);
    return {
      id: newId(),
      label: item.name,
      grams,
      ...(unit?.kind === 'piece' ? { unit } : {}),
      via: logged.via,
      loggedAt: logged.at,
      suggested: { label: item.name, grams: item.grams, confidence: item.confidence, from: item.amountFrom ?? 'photo' },
    };
  });
}
