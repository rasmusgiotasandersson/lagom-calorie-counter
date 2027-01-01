/**
 * The model's amounts for what the person adds to a meal by hand or scans: every amount is its estimate, from the meal's
 * photos while they are kept, else from the words and a usual helping. The whole meal is in view in one call, so the
 * model sees them together. Without a key, the starting amounts stay.
 */

import { useCallback, useEffect, useRef, useState, type Dispatch } from 'react';
import { useTranslation } from 'react-i18next';
import { addDays, amountsAgainstDishes, correctedAmount, dayOf, pastAmounts, type AmountEstimate, type AmountRequest, type Lookup, type MealItem } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { useData, useSecrets } from '../data';
import { useToast } from '../components/Toast';
import { currentLocale } from '../i18n';
import { needsRematch, type EditItem, type EditorAction, type EditorState } from './editor';
import type { PendingPhoto } from './pending-photo';

export interface Sizing {
  /** Items the model is being asked about. */
  readonly pending: ReadonlySet<string>;
  readonly busy: boolean;
  /** The amount of an ingredient added to the dish `itemId`. */
  ingredient(itemId: string, name: string): Promise<number | undefined>;
}

/** An item is ready to be sized once it has a name that has been looked up. */
export const readyToSize = (e: EditItem): boolean => !!e.unsized && e.item.label.trim() !== '' && !needsRematch(e);

const amount = (e: EditItem) => e.item.servedGrams ?? e.item.grams;

/** `fixed` are the items the inputs no longer account for: the model leaves their amounts. */
export function useSizing(state: EditorState, dispatch: Dispatch<EditorAction>, lookup: Lookup, inputs: { readonly photos: readonly PendingPhoto[]; readonly note: string; readonly fixed: readonly string[] }, onModel: (modelId: string) => void): Sizing {
  const { t } = useTranslation();
  const data = useData();
  const secrets = useSecrets();
  const toast = useToast();
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const running = useRef(false);

  /** One call about `foods`, with the model's raw amounts also corrected by what the person has had. Undefined without a key. */
  const estimate = useCallback(
    async (foods: readonly MealItem[], others: AmountRequest['others'], dish?: AmountRequest['dish']) => {
      const apiKey = await secrets.getApiKey().catch(() => null);
      if (!apiKey) return undefined;
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const images = inputs.photos.filter((p) => !p.recipeShot).map((p) => ({ base64: p.base64, mimeType: p.mimeType }));
      const asked = foods.map((item) => {
        const known = item.ref?.kind === 'food' && item.ref.foodId.startsWith('product:') && item.grams > 0 && item.grams !== 100 ? item.grams : undefined;
        return { name: item.label.trim(), ...(known ? { known } : {}) };
      });
      const answer = await model.estimateAmounts({ foods: asked, images, note: inputs.note, others, ...(dish ? { dish } : {}), locale: currentLocale() });
      const r = amountsAgainstDishes(answer, others, DEFAULT_MODEL.gramsFactor);
      data.logUsage([{ purpose: 'amount', modelId: r.modelId, usage: r.usage, at: Date.now(), mode: 'byok' }]).catch(() => undefined);
      if (r.foods.every((f) => f.grams === undefined)) throw new Error('No amount in the answer');
      const today = dayOf(Date.now(), 0);
      const past = await data.mealsInDays(addDays(today, -90), addDays(today, 1)).then(pastAmounts).catch(() => []);
      onModel(r.modelId);
      const judged = images.length ? ('photo' as const) : ('words' as const);
      /** The amount to show and the raw one to remember; `item` is what past corrections are looked up by. */
      const corrected = (item: MealItem, raw: number, stated = false) => {
        const from = stated ? ('stated' as const) : judged;
        return { grams: correctedAmount(raw, item, past, DEFAULT_MODEL, from), suggested: { label: item.label.trim(), grams: raw, confidence: 1, from } };
      };
      const sized = (item: MealItem, e: AmountEstimate | undefined) => {
        if (e?.grams === undefined) return {};
        const { grams, suggested } = corrected(item, e.grams, e.stated);
        // A product's own unit stands; else pieces where one is a clear thing, else the usual helping.
        const unit = item.unit ?? (e.pieces ? { kind: 'piece' as const, grams: Math.round((grams / e.pieces) * 10) / 10 } : { kind: 'portion' as const, grams: e.portion ?? grams });
        return { grams, unit, suggested };
      };
      return { result: r, sized, corrected };
    },
    [data, secrets, inputs.photos, inputs.note, onModel],
  );

  const run = useCallback(
    async (ids: readonly string[], fn: () => Promise<void>): Promise<void> => {
      setPending((p) => new Set([...p, ...ids]));
      try {
        await fn();
      } catch (e) {
        console.warn('Estimating an amount failed:', e);
        toast({ message: t('item.sizeFailed') });
      } finally {
        setPending((p) => new Set([...p].filter((id) => !ids.includes(id))));
      }
    },
    [toast, t],
  );

  // One call at a time: what is added meanwhile waits, and is then judged with the earlier answer in view.
  useEffect(() => {
    if (running.current || pending.size) return;
    const targets = state.items.filter(readyToSize);
    if (!targets.length) return;
    const ids = targets.map((e) => e.item.id);
    const rest = state.items.filter((e) => !e.unsized && e.item.label.trim());
    const set = (e: EditItem) => !!e.amountSet || inputs.fixed.includes(e.item.id) || e.item.servedGrams !== undefined || (e.touched && e.item.via !== 'manual');
    running.current = true;
    void run(ids, async () => {
      let answered: Awaited<ReturnType<typeof estimate>>;
      try {
        answered = await estimate(targets.map((e) => e.item), rest.map((e) => ({ name: e.item.label, grams: amount(e), ...(set(e) ? { set: true } : {}) })));
      } finally {
        // A failure leaves the starting amounts, and is not asked again.
        running.current = false;
        if (!answered) for (const id of ids) dispatch({ type: 'sized', id });
      }
      if (!answered) return;
      const { result, sized, corrected } = answered;
      targets.forEach((e, i) => {
        const food = result.foods[i];
        const replaces = food?.replaces === undefined ? undefined : rest[food.replaces]?.item.id;
        dispatch({ type: 'sized', id: e.item.id, ...sized(e.item, food), ...(replaces ? { replaces } : {}) });
      });
      for (const o of result.others) {
        const e = rest[o.index];
        // The same weight said back is not a new estimate, and must not be corrected twice.
        if (e && Math.round(o.grams) !== Math.round(amount(e))) dispatch({ type: 'resized', id: e.item.id, ...corrected(e.item, o.grams) });
      }
    });
  }, [state, pending, inputs.fixed, estimate, run, dispatch]);

  const ingredient = useCallback(
    async (itemId: string, name: string) => {
      const dish = state.items.find((e) => e.item.id === itemId);
      if (!dish) return undefined;
      const ref = dish.item.ref;
      if (ref?.kind !== 'recipe' || !lookup.recipes.has(ref.recipeId)) return undefined;
      // Judged by its own name, not the dish's: the dish's corrections say nothing about one ingredient.
      const part: MealItem = { id: `${itemId}:ingredient`, label: name, grams: 0, via: 'manual', loggedAt: Date.now() };
      const others = state.items.filter((e) => e.item.id !== itemId && !e.unsized && e.item.label.trim()).map((e) => ({ name: e.item.label, grams: amount(e), set: true }));
      let grams: number | undefined;
      await run([itemId], async () => {
        const answered = await estimate([part], others, { name: dish.item.label, grams: amount(dish) });
        if (answered) grams = answered.sized(part, answered.result.foods[0]).grams;
      });
      return grams;
    },
    [state, lookup, estimate, run],
  );

  return { pending, busy: pending.size > 0, ingredient };
}
