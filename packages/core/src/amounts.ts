/**
 * Amounts learned from the user's corrections (spec: Remembering amounts). The benchmark's gram correction is one
 * factor for all foods; a food the model keeps misjudging (palt, dense and round) gets the user's own factor instead:
 * what they logged against what the model judged, the last few times with the same model. Photos and words count
 * alike: both are the model judging a weight, from what it sees or from "2 palt". A weight the words state is not.
 *
 * A ratio rather than a usual portion, so two palt one day and three the next still scale with what was seen or said. Which earlier
 * item is the same food is not judged here: it is the food linked (by the user or the linking model), or for a dish
 * without one, the same words in its name.
 */

import type { Meal, MealItem } from './model';

/** One item whose weight the model judged: what it estimated and what the user let stand or set. */
export interface PastAmount {
  readonly foodId?: string;
  /** The name's words in any order (nameWords). */
  readonly words: string;
  readonly modelId: string;
  /** The model's own grams, before any correction. */
  readonly raw: number;
  /** What was on the plate: the served grams when leftovers were logged. */
  readonly logged: number;
  readonly at: number;
}

/** The newest this many items of a food count; older habits may have changed. */
const RECENT = 5;
/**
 * A ratio beyond these is clamped to them, not dropped: a suggestion ten times too large that the user corrects every
 * time (100 g of butter for 10 g) is a misjudged weight too, and dropping it meant the correction was never learned.
 */
const MIN_RATIO = 0.1;
const MAX_RATIO = 4;

/** The words of a name in any order, so that "kokt potatis" is "Potatis, kokt". */
export const nameWords = (name: string): string => name.toLocaleLowerCase().split(/[^\p{L}\p{N}%]+/u).filter(Boolean).sort().join(' ');

const foodOf = (item: MealItem): string | undefined => (item.ref?.kind === 'food' ? item.ref.foodId : undefined);

/** The judged items of saved meals, newest first. Items from before `from` was kept count when suggested live, as photos. */
export function pastAmounts(meals: readonly Meal[]): PastAmount[] {
  const out: PastAmount[] = [];
  for (const m of meals) {
    if (m.deletedAt !== undefined || !m.modelId) continue;
    for (const i of m.items) {
      const raw = i.suggested?.grams ?? 0;
      const logged = i.servedGrams ?? i.grams;
      const from = i.suggested?.from ?? (i.via === 'live' ? 'photo' : 'stated');
      if (from === 'stated' || !(raw > 0) || !(logged > 0)) continue;
      const foodId = foodOf(i);
      out.push({ ...(foodId ? { foodId } : {}), words: nameWords(i.label), modelId: m.modelId, raw, logged, at: m.eatenAt });
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

/**
 * The factor for a new estimate of this item: the median of the user's recent ratios, pulled toward the prior (the
 * photo correction for a photo, 1 for words) as if that were one more observation, so a single correction moves the
 * estimate halfway and five move it most of the way. Undefined when the user has no history for it with this model.
 */
export function learnedFactor(past: readonly PastAmount[], item: MealItem, modelId: string, prior: number): number | undefined {
  const mine = past.filter((p) => p.modelId === modelId);
  const foodId = foodOf(item);
  const byFood = foodId ? mine.filter((p) => p.foodId === foodId) : [];
  const words = nameWords(item.label);
  const same = byFood.length ? byFood : mine.filter((p) => p.words === words);
  const ratios = same
    .map((p) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, p.logged / p.raw)))
    .slice(0, RECENT);
  if (!ratios.length) return undefined;
  const n = ratios.length;
  return Math.exp((n * Math.log(median(ratios)) + Math.log(prior)) / (n + 1));
}

/**
 * A model's estimate for one food added by hand, corrected like the estimate of a recognized one: by what the user's own
 * corrections of that food have shown, else by the model's photo factor. A stated amount stays.
 */
export function correctedAmount(raw: number, item: MealItem, past: readonly PastAmount[], profile: { readonly modelId: string; readonly gramsFactor: number }, from: 'photo' | 'words' | 'stated'): number {
  if (from === 'stated') return Math.round(raw);
  const prior = from === 'photo' ? profile.gramsFactor : 1;
  return Math.round(raw * (learnedFactor(past, item, profile.modelId, prior) ?? prior));
}
