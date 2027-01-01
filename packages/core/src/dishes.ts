/**
 * Amounts set against what the food is served in (spec: Core user flow). Asked for grams, a model gives a usual helping
 * whatever the bowl; asked how large the bowl is and how full, it answers what it sees. So the weight that follows from
 * those measures is worked out here, and the two estimates of the same food count equally.
 */

import type { AmountRequest, AmountResult, RecognitionResult, ServingDish } from './ports';

/** A bowl's or a glass's content as a share of a straight-sided one: between a half sphere (0.67) and a cylinder (1). */
const SHAPE = 0.75;

/** What fills the dish weighs, in grams. Undefined when its sides hold nothing in (a plate), or a measure is not one. */
export function heldGrams(d: ServingDish): number | undefined {
  const inRange = d.widthCm >= 2 && d.widthCm <= 60 && d.depthCm > 0 && d.depthCm <= 40 && d.fullness > 0 && d.fullness <= 2 && d.gramsPerMl > 0 && d.gramsPerMl <= 1.6;
  return inRange ? (Math.PI / 4) * d.widthCm ** 2 * d.depthCm * SHAPE * d.fullness * d.gramsPerMl : undefined;
}

/** What the foods in a dish are multiplied by: halfway, in ratio, from their own weights to what the dish holds. */
const towards = (held: number | undefined, own: number): number => (held !== undefined && own > 0 ? Math.sqrt(held / own) : 1);

/**
 * The recognized foods with their weights set against their dishes, raw as before: `gramsFactor` is still to be applied.
 * A weight that is known rather than judged from the photo (from the words, of a package or a standard piece) counts as
 * part of what the dish holds, and stays.
 */
export function againstDishes(r: RecognitionResult, gramsFactor: number): RecognitionResult {
  if (!r.dishes?.length) return r;
  const fromPhoto = (i: RecognitionResult['items'][number]) => (i.amountFrom ?? 'photo') === 'photo';
  const scales = r.dishes.map((d, n) => towards(heldGrams(d), r.items.reduce((sum, i) => (i.dish === n ? sum + i.grams * (fromPhoto(i) ? gramsFactor : 1) : sum), 0)));
  return {
    ...r,
    items: r.items.map((i) => {
      const k = i.dish === undefined ? 1 : (scales[i.dish] ?? 1);
      if (k === 1 || !fromPhoto(i) || i.pack || i.standard || i.stated) return i;
      return { ...i, grams: i.grams * k, ...(i.range ? { range: { low: i.range.low * k, high: i.range.high * k } } : {}) };
    }),
  };
}

/** The same for added foods, which share their dishes with the meal's `others`. */
export function amountsAgainstDishes<R extends Pick<AmountResult, 'foods' | 'others' | 'dishes'>>(r: R, others: AmountRequest['others'], gramsFactor: number): R {
  if (!r.dishes?.length) return r;
  const replaced = new Set(r.foods.flatMap((f) => (f.replaces === undefined ? [] : [f.replaces])));
  // The same weight said back is no new estimate.
  const again = r.others.filter((o) => Math.round(o.grams) !== Math.round(others[o.index]?.grams ?? 0));
  const judged = new Map(again.map((o) => [o.index, o.grams * gramsFactor]));
  const scales = r.dishes.map((d, n) => {
    const added = r.foods.reduce((sum, f) => (f.dish === n ? sum + (f.grams ?? 0) * (f.stated ? 1 : gramsFactor) : sum), 0);
    const there = (d.others ?? []).reduce((sum, i) => (replaced.has(i) ? sum : sum + (judged.get(i) ?? others[i]?.grams ?? 0)), 0);
    return towards(heldGrams(d), added + there);
  });
  const otherScale = (i: number) => scales[r.dishes!.findIndex((d) => d.others?.includes(i))] ?? 1;
  return {
    ...r,
    foods: r.foods.map((f) => (f.grams === undefined || f.stated || f.dish === undefined ? f : { ...f, grams: f.grams * (scales[f.dish] ?? 1) })),
    others: again.map((o) => ({ ...o, grams: o.grams * otherScale(o.index) })),
  };
}
