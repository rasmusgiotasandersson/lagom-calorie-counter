/** Recognizing a meal, the first time and again after the user corrects a text. Shared by the screens that edit one. */

import { useCallback, useEffect, useRef, useState, type Dispatch } from 'react';
import { Keyboard } from 'react-native';
import { suggestFromRecall, suggestMeal, type MealSuggestion } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { newId, useData, useSecrets, type UsageEntry } from '../data';
import { currentLocale } from '../i18n';
import { detailsOf } from './capture';
import type { EditorAction, EditorState } from './editor';
import { loadEarlier } from './earlier';
import { classifyError, NoApiKeyError, type SuggestErrorKind } from './errors';
import { addCorrections, canRecognize, correctionsOf, hasUnseenNames, isOwn, mergeRecognized, noteFor, settledOf, type MealSource } from './rerecognize';
import { productSource } from './use-products';

/** `editing` is the saved meal being recognized again, which its own words must not refer back to. */
export function useRecognize(): (source: MealSource, settled?: readonly string[], editing?: string) => Promise<MealSuggestion> {
  const data = useData();
  const secrets = useSecrets();
  return useCallback(
    async (source, settled = [], editing) => {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const hints = await data.recentItemNames(20);
      const deps = { decomposer: model, linker: model, estimator: model, choices: (l: string) => data.choices(l), foods: data.foods, profile: DEFAULT_MODEL, newId, now: Date.now, products: { own: () => data.products(), source: productSource }, labels: model, ownRecipe: (n: string) => data.ownRecipe(n) };
      const help = { details: detailsOf(source.photos), ...(source.barcode ? { barcode: source.barcode } : {}) };
      const locale = currentLocale();
      const note = noteFor(source, settled);
      // Only words can refer back to an earlier meal; a failing read just leaves them out.
      const earlier = note.trim() ? await loadEarlier(data, Date.now(), editing).catch(() => undefined) : undefined;
      const more = earlier ? { earlier } : {};
      const images = source.photos.map((p) => ({ base64: p.base64, mimeType: p.mimeType }));
      const suggestion =
        images[0] && !source.recall
          ? await suggestMeal({ ...deps, vision: model }, { image: images[0], more: images.slice(1), locale, hints, packages: true, ...(note ? { note } : {}), ...more }, help)
          : await suggestFromRecall({ ...deps, recall: model }, { text: note, images, locale, hints, ...more }, help);
      // Tokens are spent whether or not the meal gets saved, so the ledger is written now.
      const at = Date.now();
      const entries: UsageEntry[] = suggestion.calls.map((call) => ({ ...call, at, mode: 'byok' }));
      data.logUsage(entries).catch(() => undefined);
      // Estimates are kept at once, so the items pointing at them resolve, and remembered by their names, so the same
      // name is the same food next time instead of a new estimate.
      if (suggestion.foods.length) {
        await data.saveFoods(suggestion.foods);
        await data.rememberChoices(suggestion.foods.map((f) => ({ label: f.names[locale] ?? '', foodId: f.id })), locale).catch(() => undefined);
      }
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
  /** After a name was edited. */
  renamed(): void;
  /** After the note was edited. */
  noteEdited(): void;
  rerun(): void;
  /** Start from a first answer or a saved meal. */
  begin(source: MealSource | null, labels: readonly string[]): void;
  /** Whether something typed has not been recognized yet (and recognizing it did not just fail). */
  readonly pending: boolean;
  /** What to keep with the saved meal. */
  toKeep(): MealSource | null;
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
  // What the last failed attempt sent: leaving a field again with nothing new does not pay for the same call twice.
  const failed = useRef<string | null>(null);
  // The editor as it is when the answer arrives, not when the call started.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  const current = (s = state): MealSource | null => source && { ...source, note: draft, corrections: addCorrections(source.corrections, correctionsOf(s, known)) };
  const sent = (s: EditorState) => { const c = current(s); return c ? noteFor(c, settledOf(s)) : ''; };

  const rerun = async (auto: boolean) => {
    const next = current();
    if (!canRecognize(next) || running.current) return;
    if (auto && failed.current === sent(state)) return;
    // A field left focused would take typing that the new answer then overwrites.
    Keyboard.dismiss();
    running.current = true;
    setBusy(true);
    setError(null);
    setFoundNothing(false);
    try {
      const suggestion = await recognize(next, settledOf(state), editing);
      failed.current = null;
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
      failed.current = sent(state);
      setError(classifyError(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const noteChanged = source !== null && draft.trim() !== source.note.trim();
  const unseen = source !== null && (noteChanged || hasUnseenNames(state));
  return {
    source,
    draft,
    setDraft,
    busy,
    error,
    foundNothing,
    renamed: () => hasUnseenNames(state) && void rerun(true),
    noteEdited: () => noteChanged && void rerun(true),
    rerun: () => void rerun(false),
    begin: useCallback((s: MealSource | null, labels: readonly string[]) => {
      setSource(canRecognize(s) ? s : null);
      setDraft(s?.note ?? '');
      setKnown(labels);
      setError(null);
      setFoundNothing(false);
      failed.current = null;
    }, []),
    pending: unseen && error === null && canRecognize(current()),
    toKeep: () => {
      const s = current();
      return s && { ...s, touched: state.items.filter((e) => e.touched).map((e) => e.item.id) };
    },
  };
}
