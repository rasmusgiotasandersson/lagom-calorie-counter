/**
 * The model's amount for what the person adds to a meal by hand: every amount is its estimate, from the meal's photos
 * while they are kept, else from the words and a usual helping. Without a key, the starting amount stays.
 */

import { useCallback, useEffect, useRef, useState, type Dispatch } from 'react';
import { useTranslation } from 'react-i18next';
import { addDays, correctedAmount, dayOf, pastAmounts, type Lookup, type MealItem } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { useData, useSecrets } from '../data';
import { useToast } from '../components/Toast';
import { currentLocale } from '../i18n';
import { needsRematch, type EditItem, type EditorAction, type EditorState } from './editor';
import type { PendingPhoto } from './pending-photo';

interface Sized {
  readonly grams: number;
  readonly suggested: NonNullable<MealItem['suggested']>;
  readonly unit: NonNullable<MealItem['unit']>;
}

export interface Sizing {
  /** Items the model is being asked about. */
  readonly pending: ReadonlySet<string>;
  readonly busy: boolean;
  /** The amount of an ingredient added to the dish `itemId`. */
  ingredient(itemId: string, name: string): Promise<number | undefined>;
}

/** An added item is ready to be sized once it has a name that has been looked up. */
const ready = (e: EditItem) => !!e.unsized && e.item.label.trim() !== '' && !needsRematch(e);

export function useSizing(state: EditorState, dispatch: Dispatch<EditorAction>, lookup: Lookup, inputs: { readonly photos: readonly PendingPhoto[]; readonly note: string }, onModel: (modelId: string) => void): Sizing {
  const { t } = useTranslation();
  const data = useData();
  const secrets = useSecrets();
  const toast = useToast();
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const asked = useRef(new Set<string>());

  /** Undefined without a key; throws when the estimate fails. */
  const estimate = useCallback(
    async (item: MealItem, name: string, dish?: EditItem): Promise<Sized | undefined> => {
      const apiKey = await secrets.getApiKey().catch(() => null);
      if (!apiKey) return undefined;
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const images = inputs.photos.filter((p) => !p.recipeShot).map((p) => ({ base64: p.base64, mimeType: p.mimeType }));
      const amount = (e: EditItem) => e.item.servedGrams ?? e.item.grams;
      const others = state.items.filter((e) => e.item.id !== item.id && e.item.id !== dish?.item.id && !e.unsized && e.item.label.trim()).map((e) => ({ name: e.item.label, grams: amount(e) }));
      const ref = item.ref;
      const known = ref?.kind === 'food' && ref.foodId.startsWith('product:') && item.grams > 0 && item.grams !== 100 ? item.grams : undefined;
      const r = await model.estimateAmount({ name, ...(known ? { known } : {}), images, note: inputs.note, others, ...(dish ? { dish: { name: dish.item.label, grams: amount(dish) } } : {}), locale: currentLocale() });
      data.logUsage([{ purpose: 'amount', modelId: r.modelId, usage: r.usage, at: Date.now(), mode: 'byok' }]).catch(() => undefined);
      if (r.grams === undefined) throw new Error('No amount in the answer');
      const from = r.stated ? 'stated' : images.length ? 'photo' : 'words';
      const today = dayOf(Date.now(), 0);
      const past = await data.mealsInDays(addDays(today, -90), addDays(today, 1)).then(pastAmounts).catch(() => []);
      onModel(r.modelId);
      const grams = correctedAmount(r.grams, item, past, DEFAULT_MODEL, from);
      // A product's own unit stands; else pieces where one is a clear thing, else the usual helping.
      const unit = item.unit ?? (r.pieces ? { kind: 'piece' as const, grams: Math.round((grams / r.pieces) * 10) / 10 } : { kind: 'portion' as const, grams: r.portion ?? grams });
      return { grams, unit, suggested: { label: name, grams: r.grams, confidence: 1, from } };
    },
    [data, secrets, state, inputs.photos, inputs.note, onModel],
  );

  const run = useCallback(
    async (id: string, fn: () => Promise<Sized | undefined>): Promise<Sized | undefined> => {
      setPending((p) => new Set(p).add(id));
      try {
        return await fn();
      } catch (e) {
        console.warn('Estimating an amount failed:', e);
        toast({ message: t('item.sizeFailed') });
        return undefined;
      } finally {
        setPending((p) => {
          const next = new Set(p);
          next.delete(id);
          return next;
        });
      }
    },
    [toast, t],
  );

  useEffect(() => {
    for (const e of state.items) {
      const id = e.item.id;
      if (!ready(e) || asked.current.has(id)) continue;
      asked.current.add(id);
      void run(id, () => estimate(e.item, e.item.label.trim())).then((s) => dispatch({ type: 'sized', id, ...s }));
    }
  }, [state, estimate, run, dispatch]);

  const ingredient = useCallback(
    async (itemId: string, name: string) => {
      const dish = state.items.find((e) => e.item.id === itemId);
      if (!dish) return undefined;
      const ref = dish.item.ref;
      if (ref?.kind !== 'recipe' || !lookup.recipes.has(ref.recipeId)) return undefined;
      // Judged by its own name, not the dish's: the dish's corrections say nothing about one ingredient.
      const part: MealItem = { id: `${itemId}:ingredient`, label: name, grams: 0, via: 'manual', loggedAt: Date.now() };
      return (await run(itemId, () => estimate(part, name, dish)))?.grams;
    },
    [state, lookup, estimate, run],
  );

  return { pending, busy: pending.size > 0, ingredient };
}
