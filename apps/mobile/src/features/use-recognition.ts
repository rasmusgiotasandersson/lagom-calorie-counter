/** Recognizing a meal, the first time and again after the user corrects a text. Shared by the screens that edit one. */

import { useCallback, useEffect, useRef, useState, type Dispatch } from 'react';
import { Keyboard } from 'react-native';
import { addDays, dayOf, pastAmounts, suggestFromRecall, suggestFromRecipe, suggestMeal, suggestNamed, type Locale, type MealSuggestion } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { newId, useData, useSecrets, type UsageEntry } from '../data';
import { currentLocale } from '../i18n';
import { detailsOf } from './capture';
import type { EditorAction, EditorState } from './editor';
import { loadEarlier } from './earlier';
import { classifyError, NoApiKeyError, type SuggestErrorKind } from './errors';
import { addCorrections, canRecognize, correctionsOf, isOwn, mergeRecognized, noteFor, settledOf, type MealSource } from './rerecognize';
import { productSource } from './use-products';

/** How far back corrections teach amounts: a season of meals, a few thousand items at most. */
const AMOUNT_DAYS = 90;
const loadPastAmounts = async (data: ReturnType<typeof useData>) => {
  const today = dayOf(Date.now(), 0);
  return pastAmounts(await data.mealsInDays(addDays(today, -AMOUNT_DAYS), addDays(today, 1)));
};

type AppData = ReturnType<typeof useData>;

/** What resolving names needs, around one model; the same for a whole meal and for one renamed item. */
const resolveDeps = (data: AppData, model: OpenRouterModel) => ({ decomposer: model, linker: model, estimator: model, choices: (l: string) => data.choices(l), foods: data.foods, profile: DEFAULT_MODEL, newId, now: Date.now, products: { own: () => data.products(), source: productSource }, labels: model, ownRecipe: (n: string) => data.ownRecipe(n), pastAmounts: () => loadPastAmounts(data) });

/** Spent tokens go to the ledger, and estimates are kept and remembered by their names, so the same name is the same food next time. */
async function keepResult(data: AppData, suggestion: MealSuggestion, locale: Locale): Promise<void> {
  const at = Date.now();
  const entries: UsageEntry[] = suggestion.calls.map((call) => ({ ...call, at, mode: 'byok' }));
  data.logUsage(entries).catch(() => undefined);
  if (suggestion.foods.length) {
    await data.saveFoods(suggestion.foods);
    await data.rememberChoices(suggestion.foods.map((f) => ({ label: f.names[locale] ?? '', foodId: f.id })), locale).catch(() => undefined);
  }
}

/**
 * One renamed item resolved alone: renaming changes only that item. Without a key the matcher alone links it, as linking
 * never depends on the network.
 */
export function useRelink(): (item: { readonly name: string; readonly grams: number; readonly kind: 'primitive' | 'composite' }) => Promise<MealSuggestion> {
  const data = useData();
  const secrets = useSecrets();
  return useCallback(
    async (item) => {
      const apiKey = await secrets.getApiKey().catch(() => null);
      const locale = currentLocale();
      const deps = apiKey
        ? resolveDeps(data, new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId }))
        : { foods: data.foods, profile: DEFAULT_MODEL, newId, now: Date.now, choices: (l: string) => data.choices(l), decomposer: { decompose: () => Promise.reject(new NoApiKeyError()) } };
      const suggestion = await suggestNamed(deps, item, locale);
      await keepResult(data, suggestion, locale);
      return suggestion;
    },
    [data, secrets],
  );
}

/** `editing` is the saved meal being recognized again, which its own words must not refer back to. */
export function useRecognize(): (source: MealSource, settled?: readonly string[], editing?: string) => Promise<MealSuggestion> {
  const data = useData();
  const secrets = useSecrets();
  return useCallback(
    async (source, settled = [], editing) => {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const deps = resolveDeps(data, model);
      const help = { details: detailsOf(source.photos), ...(source.barcode ? { barcode: source.barcode } : {}) };
      const locale = currentLocale();
      const note = noteFor(source, settled);
      // What the person usually has helps with words and photos alike; only words can refer back to an earlier meal. A
      // failing read just leaves them out.
      const loaded = await loadEarlier(data, Date.now(), editing).catch(() => undefined);
      const earlier = loaded && (note.trim() ? loaded : { ...loaded, meals: [] });
      const more = earlier && (earlier.meals.length || earlier.usual?.length || earlier.saved?.length) ? { earlier } : {};
      // What they usually have supersedes the bare names they used to be hinted with.
      const hints: readonly string[] = [];
      const images = source.photos.map((p) => ({ base64: p.base64, mimeType: p.mimeType }));
      const { recipe } = source;
      // A recipe alone (no photo, no words) is one serving of it.
      const suggestion =
        images[0]
          ? await suggestMeal({ ...deps, vision: model }, { image: images[0], more: images.slice(1), locale, hints, packages: true, ...(note ? { note } : {}), ...more }, help, recipe)
          : recipe && !note.trim()
            ? await suggestFromRecipe(deps, recipe, locale)
            : await suggestFromRecall({ ...deps, recall: model }, { text: note, images, locale, hints, ...more }, help, recipe);
      // Tokens are spent whether or not the meal gets saved, and the items already point at the estimates: both kept now.
      await keepResult(data, suggestion, locale);
      return suggestion;
    },
    [data, secrets],
  );
}

export interface Rerecognition {
  readonly source: MealSource | null;
  /** The note as being typed. */
  readonly draft: string;
  setDraft(text: string): void;
  readonly busy: boolean;
  readonly error: SuggestErrorKind | null;
  /** The last answer found no food, so the meal was left as it was. */
  readonly foundNothing: boolean;
  /** Recognize again with what was typed: only on the user's tap, never on leaving a field, since each run is a paid call. */
  rerun(): void;
  /** Put the text back as it was recognized, dropping what was typed since. */
  revert(): void;
  /** Start from a first answer or a saved meal. */
  begin(source: MealSource | null, labels: readonly string[]): void;
  /** Whether the text was changed and not recognized yet (and recognizing it did not just fail). Names are not: renaming an item changes only that item. */
  readonly pending: boolean;
  /** What to keep with the saved meal; `typed` false keeps the text as it was last recognized. */
  toKeep(typed?: boolean): MealSource | null;
}

/** `apply` makes the foods and recipes of a new answer available, before its items are shown. */
export function useRerecognition(state: EditorState, dispatch: Dispatch<EditorAction>, apply: (suggestion: MealSuggestion) => Promise<void>, editing?: string): Rerecognition {
  const recognize = useRecognize();
  const [source, setSource] = useState<MealSource | null>(null);
  const [known, setKnown] = useState<readonly string[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SuggestErrorKind | null>(null);
  const [foundNothing, setFoundNothing] = useState(false);
  const running = useRef(false);
  // The editor as it is when the answer arrives, not when the call started.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  const current = (s = state): MealSource | null => source && { ...source, note: draft, corrections: addCorrections(source.corrections, correctionsOf(s, known)) };

  const rerun = async () => {
    const next = current();
    if (!canRecognize(next) || running.current) return;
    // A field left focused would take typing that the new answer then overwrites.
    Keyboard.dismiss();
    running.current = true;
    setBusy(true);
    setError(null);
    setFoundNothing(false);
    try {
      const suggestion = await recognize(next, settledOf(state), editing);
      if (suggestion.items.length === 0) {
        // An empty answer would silently remove everything; the meal stays as it was.
        setFoundNothing(true);
        setSource(next);
        return;
      }
      await apply(suggestion);
      const items = mergeRecognized(latest.current, suggestion.items);
      dispatch({ type: 'reset', state: { items } });
      setSource(next);
      setKnown(items.filter((e) => !isOwn(e)).map((e) => e.item.label));
    } catch (e) {
      console.warn('Recognition failed:', e); // the message shown is generic; the dev log tells which
      setError(classifyError(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const noteChanged = source !== null && draft.trim() !== source.note.trim();
  return {
    source,
    draft,
    setDraft,
    busy,
    error,
    foundNothing,
    rerun: () => void rerun(),
    begin: useCallback((s: MealSource | null, labels: readonly string[]) => {
      setSource(canRecognize(s) ? s : null);
      setDraft(s?.note ?? '');
      setKnown(labels);
      setError(null);
      setFoundNothing(false);
    }, []),
    pending: noteChanged && error === null && canRecognize(current()),
    revert: () => setDraft(source?.note ?? ''),
    toKeep: (typed = true) => {
      const s = typed ? current() : source && { ...source, corrections: addCorrections(source.corrections, correctionsOf(state, known)) };
      return s && { ...s, touched: state.items.filter((e) => e.touched).map((e) => e.item.id) };
    },
  };
}
