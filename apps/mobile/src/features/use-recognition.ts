/** Recognizing a meal, the first time and again after the user corrects a text. Shared by the screens that edit one. */

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch } from 'react';
import { Keyboard } from 'react-native';
import { addDays, dayOf, pastAmounts, suggestFromRecall, suggestFromRecipe, suggestMeal, suggestNamed, type BreadKind, type Locale, type MealSuggestion, type UsualQuestion } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { newId, useData, useSecrets, type UsageEntry } from '../data';
import { currentLocale } from '../i18n';
import { detailsOf } from './capture';
import { answered, type EditItem, type EditorAction, type EditorState } from './editor';
import { loadEarlier } from './earlier';
import type { PendingPhoto } from './pending-photo';
import { useReadRecipe } from './use-recipe';
import type { RecipeInput } from './recipe-request';
import { classifyError, NoApiKeyError, type SuggestErrorKind } from './errors';
import { addCorrections, canRecognize, correctionsOf, isOwn, mergeRecognized, noteFor, settledOf, splitLink, type MealSource } from './rerecognize';
import { productSource } from './use-products';
import { currentRecipe, loadChanges } from './replaced';

/** How far back corrections teach amounts: a season of meals, a few thousand items at most. */
const AMOUNT_DAYS = 90;
const loadPastAmounts = async (data: ReturnType<typeof useData>) => {
  const today = dayOf(Date.now(), 0);
  return pastAmounts(await data.mealsInDays(addDays(today, -AMOUNT_DAYS), addDays(today, 1)));
};

type AppData = ReturnType<typeof useData>;

/** The kind of bread a product or saved dish is, asked of the model the first time and remembered. */
async function breadKindOf(data: AppData, model: OpenRouterModel, name: string): Promise<BreadKind> {
  const key = name.trim().toLowerCase();
  const known = (await data.getSetting('breadKinds')) ?? {};
  if (known[key]) return known[key];
  const { bread } = await model.classifyBread({ name });
  await data.setSetting('breadKinds', { ...(await data.getSetting('breadKinds')), [key]: bread });
  return bread;
}

/** What resolving names needs, around one model; the same for a whole meal and for one renamed item. */
const resolveDeps = (data: AppData, model: OpenRouterModel) => ({ decomposer: model, linker: model, matcher: model, judge: model, breadKindOf: (name: string) => breadKindOf(data, model, name), estimator: model, choices: (l: string) => data.choices(l), foods: data.foods, profile: DEFAULT_MODEL, newId, now: Date.now, products: { own: () => data.products(), source: productSource }, labels: model, searcher: model, ownRecipe: async (n: string) => {
  const r = await data.ownRecipe(n);
  return r && currentRecipe(r, await loadChanges(data));
}, pastAmounts: () => loadPastAmounts(data) });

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
export function useRecognize(): (source: MealSource, confirmUsual: (q: UsualQuestion) => Promise<boolean>, settled?: readonly string[], editing?: string, findRecipe?: boolean) => Promise<MealSuggestion> {
  const data = useData();
  const secrets = useSecrets();
  return useCallback(
    async (source, confirmUsual, settled = [], editing, findRecipe = false) => {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const deps = { ...resolveDeps(data, model), confirmUsual };
      const help = { details: detailsOf(source.photos.filter((p) => !p.recipeShot)), ...(source.barcode ? { barcode: source.barcode } : {}) };
      const locale = currentLocale();
      const note = noteFor(source, settled);
      // What the person has had helps with words and photos alike. A failing read just leaves it out.
      const earlier = await loadEarlier(data, Date.now(), editing).catch(() => undefined);
      const more = { ...(earlier && (earlier.meals.length || earlier.usual?.length || earlier.saved?.length) ? { earlier } : {}), ...(findRecipe ? { findRecipe } : {}) };
      // What they usually have supersedes the bare names they used to be hinted with.
      const hints: readonly string[] = [];
      const images = source.photos.filter((p) => !p.recipeShot).map((p) => ({ base64: p.base64, mimeType: p.mimeType }));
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

/** What a meal's items were estimated from, as the screen opens. */
export interface Loaded {
  readonly source: MealSource | null;
  /** The meal's own words, for when its source is gone. */
  readonly text?: string;
  readonly labels?: readonly string[];
  /** Items the inputs no longer account for. */
  readonly fixed?: readonly string[];
  /** Photos handed over to a new meal, not yet estimated from. */
  readonly photos?: readonly PendingPhoto[];
}

export interface MealInputs {
  /** The photos and words as they are now; both may be changed at any time. */
  readonly photos: readonly PendingPhoto[];
  readonly note: string;
  setPhotos(photos: readonly PendingPhoto[]): void;
  setNote(text: string): void;
  /** A barcode no database knows, to go with the photos of its package. */
  setBarcode(barcode: string): void;
  /** What the items were estimated from holds something, so estimating again is an update and can be undone. */
  readonly estimated: boolean;
  /** Items the inputs no longer account for. */
  readonly fixed: readonly string[];
  /** The photos or words differ from what the items were estimated from. */
  readonly changed: boolean;
  readonly busy: boolean;
  readonly reading: boolean;
  /** A food that may be one they had before, waiting for their word; estimating goes on with the answer. */
  readonly question: (UsualQuestion & { readonly answer: (yes: boolean) => void }) | null;
  readonly error: SuggestErrorKind | null;
  /** The last answer found no food, so the meal was left as it was. */
  readonly foundNothing: boolean;
  /** The recipe in the words could not be read, so nothing was estimated. */
  readonly recipeProblem: 'link' | 'shots' | null;
  /** Estimate from what is there: only on the user's tap, since each run is a paid call. */
  rerun(): void;
  /** Put the photos and words back as they were last estimated from. */
  revert(): void;
  load(loaded: Loaded): void;
  /** Changed, not estimated from yet, and estimating did not just fail. Names are not: renaming an item changes only that item. */
  readonly pending: boolean;
  /** What to keep with the saved meal; `typed` false keeps the inputs as they were last estimated from. */
  toKeep(typed?: boolean): MealSource | null;
}

interface Used {
  readonly photos: readonly PendingPhoto[];
  readonly note: string;
}

const NOTHING: Used = { photos: [], note: '' };
const same = (a: Used, b: Used) => a.note.trim() === b.note.trim() && a.photos.length === b.photos.length && a.photos.every((p, i) => p.base64 === b.photos[i]!.base64);

/** `apply` makes the foods and recipes of a new answer available, before its items are shown. */
export function useMealInputs(state: EditorState, dispatch: Dispatch<EditorAction>, apply: (suggestion: MealSuggestion) => Promise<void>, editing?: string): MealInputs {
  const recognize = useRecognize();
  const readRecipe = useReadRecipe();
  const [photos, setPhotos] = useState<readonly PendingPhoto[]>([]);
  const [note, setNote] = useState('');
  /** What the items reflect. */
  const [used, setUsed] = useState<Used>(NOTHING);
  /** Everything but the photos and words: the recipe read, the barcode, the corrections, what is left alone. */
  const [rest, setRest] = useState<Omit<MealSource, 'photos' | 'note' | 'touched'>>({ corrections: [] });
  const [known, setKnown] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<SuggestErrorKind | null>(null);
  const [foundNothing, setFoundNothing] = useState(false);
  const [recipeProblem, setRecipeProblem] = useState<'link' | 'shots' | null>(null);
  const running = useRef(false);
  const [question, setQuestion] = useState<MealInputs['question']>(null);
  /** What they answered for this meal, so that estimating it again asks nothing twice. */
  const answers = useRef(new Map<string, boolean>());
  const confirmUsual = (q: UsualQuestion): Promise<boolean> => {
    const asked = `${q.usual}\n${q.read}`.toLocaleLowerCase();
    const before = answers.current.get(asked);
    if (before !== undefined) return Promise.resolve(before);
    return new Promise((resolve) =>
      setQuestion({
        ...q,
        answer: (yes) => {
          answers.current.set(asked, yes);
          setQuestion(null);
          resolve(yes);
        },
      }),
    );
  };
  // The editor as it is when the answer arrives, not when the call started.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  const fixed = useMemo(() => rest.fixed ?? [], [rest.fixed]);
  const inputs: Used = { photos, note };
  const changed = !same(inputs, used);
  const corrections = () => addCorrections(rest.corrections, correctionsOf(state, known, fixed));
  const runnable = canRecognize({ ...rest, photos, note, touched: [] });

  const rerun = async () => {
    if (!runnable || running.current) return;
    // A field left focused would take typing that the new answer then overwrites.
    Keyboard.dismiss();
    running.current = true;
    setBusy(true);
    setError(null);
    setFoundNothing(false);
    setRecipeProblem(null);
    try {
      const { url } = splitLink(note);
      const from = url ?? [note, ...photos.map((p) => p.base64.length)].join('|');
      let { recipe, recipeFrom, recipeWords } = rest;
      let shown = photos;
      if (!recipe || recipeFrom !== from) {
        recipe = recipeFrom = recipeWords = undefined;
        shown = photos.map(({ recipeShot: _, ...p }) => p);
      }
      const { recipe: _, recipeFrom: __, recipeWords: ___, ...others } = rest;
      const base = { ...others, corrections: corrections() };
      const source = (): MealSource => ({ ...base, ...(recipe ? { recipe, recipeFrom: recipeFrom! } : {}), ...(recipeWords !== undefined ? { recipeWords } : {}), photos: shown, note, touched: [] });
      /** Read a recipe from a link or from the given pictures and words; the pictures that show it are not the meal's. */
      const read = async (input: RecipeInput) => {
        setReading(true);
        const found = await readRecipe(input);
        setReading(false);
        if (!found) return false;
        recipe = found.recipe;
        recipeFrom = from;
        const shots = new Set(found.shots.map((i) => input.shots[i]));
        shown = shown.map((p) => (shots.has(p) ? { ...p, recipeShot: true } : p));
        // Kept at once, so that a failure after this does not read it again.
        setRest({ ...base, recipe, recipeFrom });
        setPhotos(shown);
        return true;
      };
      const ask = (findRecipe = false) => recognize(source(), confirmUsual, settledOf(state, fixed), editing, findRecipe);
      // Nothing is estimated from a linked recipe that could not be read; screenshots are offered instead.
      if (url && !recipe && !(await read({ url, shots: shown }))) return setRecipeProblem(photos.length ? 'shots' : 'link');
      // Without a link, the call that reads the meal also says whether there is a recipe among what was given.
      let suggestion = await ask(!recipe);
      const found = suggestion.recipeFound;
      if (found) {
        const shots = found.pictures.flatMap((i) => (shown[i] ? [shown[i]] : []));
        if (await read({ shots, ...(found.inText ? { text: note } : {}) })) {
          // All of them show the recipe, whichever the reader names.
          shown = shown.map((p, i) => (found.pictures.includes(i) ? { ...p, recipeShot: true } : p));
          if (found.inText) recipeWords = found.words;
        }
        suggestion = await ask();
      }
      // Kept, so that estimating again from the same does not read the recipe again.
      const { photos: ____, note: _____, touched: ______, ...next } = source();
      setRest(next);
      setPhotos(shown);
      setUsed({ photos: shown, note });
      // What they added or scanned is judged again with everything else in view, unless they set its amount.
      const again = (entries: readonly EditItem[]) => entries.filter((e) => e.item.via === 'manual' && !e.amountSet && !fixed.includes(e.item.id)).map((e) => e.item.id);
      if (suggestion.items.length === 0) {
        const ids = again(latest.current.items);
        if (ids.length) return dispatch({ type: 'resize', ids });
        // An empty answer would silently remove everything; the meal stays as it was.
        setFoundNothing(true);
        return;
      }
      await apply(suggestion);
      const items = mergeRecognized(latest.current, suggestion.items, fixed);
      dispatch({ type: 'reset', state: answered(latest.current, items, suggestion.title) });
      dispatch({ type: 'resize', ids: again(items) });
      setKnown(items.filter((e) => !isOwn(e, fixed)).map((e) => e.item.label));
    } catch (e) {
      console.warn('Recognition failed:', e); // the message shown is generic; the dev log tells which
      setError(classifyError(e));
    } finally {
      running.current = false;
      setBusy(false);
      setReading(false);
    }
  };

  const touchedProblem = () => {
    setError(null);
    setRecipeProblem(null);
  };
  return {
    photos,
    note,
    setPhotos: (p) => {
      touchedProblem();
      setPhotos(p);
    },
    setNote: (text) => {
      touchedProblem();
      setNote(text);
    },
    setBarcode: useCallback((barcode: string) => setRest((r) => ({ ...r, barcode })), []),
    estimated: !same(used, NOTHING),
    fixed,
    changed,
    busy,
    reading,
    question,
    error,
    foundNothing,
    recipeProblem,
    rerun: () => void rerun(),
    revert: () => {
      touchedProblem();
      setPhotos(used.photos);
      setNote(used.note);
    },
    load: useCallback(({ source, text = '', labels = [], fixed, photos = [] }: Loaded) => {
      const from = source ? { photos: source.photos, note: source.note } : { photos: [], note: text };
      setUsed(from);
      setPhotos(source ? source.photos : photos);
      setNote(from.note);
      if (source) {
        const { photos: _, note: __, touched: ___, ...others } = source;
        setRest(others);
      } else setRest({ corrections: [], ...(fixed ? { fixed } : {}) });
      setKnown(labels);
    }, []),
    pending: changed && runnable && error === null,
    toKeep: (typed = true) => {
      const kept = typed ? inputs : used;
      const source: MealSource = { ...rest, ...kept, corrections: corrections(), touched: state.items.filter((e) => e.touched).map((e) => e.item.id) };
      // Never anything to keep: a meal of scans and hand-added items.
      return same(kept, NOTHING) && same(used, NOTHING) ? null : source;
    },
  };
}
