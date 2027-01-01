import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch } from 'react';
import { ActivityIndicator, Alert, Keyboard, Modal, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { DEFAULT_DAY_PREFS, addDays, dayOf, productFood, type Food, type LocalDay, type Lookup, type Meal, type Product, type Recipe } from '@scc/core';
import { newId, useData, useSecrets } from '../data';
import { withAllNutrients } from '../features/complete-products';
import { isLocalDay, mealTimeForDay, stepDay } from '../features/days';
import { buildMeal, isBlank, linkChoicesOf, editorReducer, initialState, referencedRecipes, toEditItem, type EditorAction } from '../features/editor';
import { forgetKept, keepMeal } from '../features/kept';
import { loadLookup, mergeLookup } from '../features/lookup';
import { copyOf, matchingMeals } from '../features/past-meals';
import { usePastMeals } from '../features/use-past-meals';
import { keepSource, loadSource } from '../features/photo-cache';
import { allOptions, choicesOf } from '../features/products';
import { withWords, type MealSource } from '../features/rerecognize';
import { loadEntries, nameTaken, type Entry } from '../features/library';
import { afterSaving, changedRecipes, chosenRecipe, type Changed, type Choice } from '../features/variants';
import { useScannedItem } from '../features/scanned-item';
import { readyToSize, useSizing } from '../features/use-sizing';
import { EMPTY_LOOKUP } from '../features/totals';
import { useDiscardGuard } from '../features/use-discard-guard';
import { useProducts } from '../features/use-products';
import { useMealInputs } from '../features/use-recognition';
import { useRenaming } from '../features/use-renaming';
import { useUpdateThenSave } from '../features/use-update-then-save';
import { currentLocale, formatDay } from '../i18n';
import { Button } from './Button';
import { InputsPanel } from './InputsPanel';
import { MealEditor, mealKcal } from './MealEditor';
import { NameDialog } from './NameDialog';
import { UsualDialog } from './UsualDialog';
import { PastMealRows } from './PastMealRows';
import { SaveBar } from './SaveBar';
import { ScanPanel } from './ScanPanel';
import { useToast } from './Toast';
import { spacing, useTheme } from './theme';

interface Props {
  /** The saved meal; absent for a new one. */
  id?: string | undefined;
  /** For a new meal: the day it was opened for, if not today. */
  day?: string | undefined;
  /** For a new meal: open the barcode scanner at once. */
  scan?: boolean;
  /** For a new meal: it is only to be saved to the library, never logged. */
  keepOnly?: boolean;
}

/**
 * A meal, new or saved, with the same three parts always there: what it is estimated from (InputsPanel), its items
 * (MealEditor) and Save. Every part is optional and they can be used in any order. A meal for a day that has passed is
 * marked as filled in afterwards when first saved (spec: Day completion).
 */
export function MealScreen({ id, day: dayParam, scan, keepOnly }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const toast = useToast();
  const [meal, setMeal] = useState<Meal | null | undefined>(undefined);
  const [lookup, setLookup] = useState<Lookup>(EMPTY_LOOKUP);
  const [state, load] = useReducer(editorReducer, undefined, () => initialState());
  // Every change through the editor counts as unsaved; loading the meal does not.
  const [edited, setEdited] = useState(false);
  /** The words an earlier meal was picked for, until anything is changed: what "Undo" goes back to. */
  const [typed, setTyped] = useState<string | null>(null);
  const dispatch: Dispatch<EditorAction> = useCallback((a: EditorAction) => {
    setEdited(true);
    setTyped(null);
    load(a);
  }, []);
  const [day, setDay] = useState<LocalDay>('');
  const [today, setToday] = useState<LocalDay>('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [scanOpen, setScanOpen] = useState(scan ?? false);
  const [adding, setAdding] = useState(false);
  const [unknownBarcode, setUnknownBarcode] = useState(false);

  const onFoodPicked = (food: Food) => setLookup((l) => ({ foods: new Map(l.foods).set(food.id, food), recipes: l.recipes }));
  /** Recipes made by changing ingredients here. */
  const changedIds = useRef(new Set<string>());
  const [naming, setNaming] = useState<{ initial: string; entries: readonly Entry[]; done: (name: string | null) => void } | null>(null);
  const onRecipeEdited = (r: Recipe) => {
    changedIds.current.add(r.id);
    onRecipe(r);
  };
  const onRecipe = (r: Recipe) => setLookup((l) => ({ foods: l.foods, recipes: new Map(l.recipes).set(r.id, r) }));
  const products = useProducts(dispatch, onFoodPicked);
  const loadProducts = products.load;
  const inputs = useMealInputs(
    state,
    dispatch,
    async (s) => {
      if (!meal) return;
      const l = await loadLookup(data, [{ ...meal, items: s.items.map((i) => i.item) }], s.recipes, allOptions(choicesOf(s)));
      setLookup((before) => mergeLookup(before, l));
      loadProducts(s);
      if (s.modelId) setMeal({ ...meal, modelId: s.modelId });
    },
    id,
  );
  const loadInputs = inputs.load;
  const renaming = useRenaming(dispatch, async (s) => {
    if (!meal) return;
    const l = await loadLookup(data, [{ ...meal, items: s.items.map((i) => i.item) }], s.recipes, allOptions(choicesOf(s)));
    setLookup((before) => mergeLookup(before, l));
    // A product the new name was linked to is stored with the meal only when it is known here.
    loadProducts(s);
  });
  // What the person adds by hand is sized by the model, from the meal's photos while they are kept.
  const sizing = useSizing(state, load, lookup, inputs, (modelId) => setMeal((m) => (m && !m.modelId ? { ...m, modelId } : m)));
  const busy = saving || inputs.busy || sizing.busy;
  // A new meal is unsaved from its first photo, word or item.
  const guard = useDiscardGuard(edited || inputs.changed || (!!meal && day !== meal.day) || (!id && (state.items.length > 0 || inputs.photos.length > 0)));

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const prefs = (await data.getSetting('dayPrefs')) ?? DEFAULT_DAY_PREFS;
      const now = Date.now();
      const current = dayOf(now, prefs.switchMinutes);
      setToday(current);
      if (!id) {
        const mealDay = isLocalDay(dayParam) && dayParam <= current ? dayParam : current;
        setDay(mealDay);
        setMeal({ id: newId(), createdAt: now, updatedAt: now, eatenAt: mealTimeForDay(mealDay, current, now), day: mealDay, items: [] });
        loadInputs({ source: null, photos: [] });
        return;
      }
      const m = await data.getMeal(id);
      if (!m || m.deletedAt !== undefined) return setMeal(null);
      const [l, source] = await Promise.all([loadLookup(data, [m]), loadSource(m.id)]);
      setDay(m.day);
      setLookup(l);
      load({ type: 'reset', state: initialState(m.items.map((i) => toEditItem(i, 'primitive', source?.touched.includes(i.id) ?? false)), m) });
      // With the photos gone, what is there stays, and new words or photos add to it.
      loadInputs({
        source,
        ...(m.text ? { text: m.text } : {}),
        labels: m.items.filter((i) => i.via !== 'manual' && !source?.fixed?.includes(i.id)).map((i) => i.label),
        ...(source ? {} : { fixed: m.items.map((i) => i.id) }),
      });
      setMeal(m);
    })().catch(() => setMeal(null));
  }, [data, id, dayParam, loadInputs]);

  const scannedItem = useScannedItem();
  /** A known product is added at once, with no photo or model estimate. */
  const addScanned = async (product: Product) => {
    setScanOpen(false);
    setUnknownBarcode(false);
    setAdding(true);
    try {
      const s = await scannedItem(product);
      for (const p of s.products ?? []) onFoodPicked(productFood(p));
      loadProducts({ items: [s] });
      // With a photo of the meal, how much of the product was eaten is judged from it; else it is one helping.
      dispatch({ type: 'add', item: s.item, unsized: inputs.photos.length > 0 });
    } finally {
      setAdding(false);
    }
  };
  const photographInstead = (barcode: string, unknown: boolean) => {
    setScanOpen(false);
    inputs.setBarcode(barcode);
    setUnknownBarcode(unknown);
  };
  const closeScan = () => {
    setScanOpen(false);
    // Opened only to scan, and nothing came of it.
    if (scan && state.items.length === 0 && inputs.photos.length === 0 && !inputs.note.trim()) router.back();
  };

  // Offered for words alone: with photos the words are hints, and with items there is a meal already.
  const offering = !id && !!meal && state.items.length === 0 && inputs.photos.length === 0 && !unknownBarcode && !inputs.busy;
  const past = usePastMeals(!id);
  const offers = offering ? matchingMeals(past.meals, inputs.note, meal.updatedAt) : [];
  /** An earlier meal logged again, with no model call: its items, and its own words so that nothing reads as unused. */
  const logAgain = (from: Meal) => {
    Keyboard.dismiss();
    const copy = copyOf(from, past.lookup.recipes, newId, Date.now());
    setLookup((l) => mergeLookup(l, mergeLookup(past.lookup, { foods: new Map(), recipes: new Map(copy.recipes.map((r) => [r.id, r])) })));
    load({ type: 'reset', state: initialState(copy.items.map((i) => toEditItem(i)), from) });
    // Words or photos added from here on add to these items rather than replacing them.
    loadInputs({ source: null, ...(from.text ? { text: from.text } : {}), fixed: copy.items.map((i) => i.id) });
    setTyped(inputs.note);
  };
  const undoLogAgain = () => {
    load({ type: 'reset', state: initialState() });
    loadInputs({ source: null });
    inputs.setNote(typed!);
    setTyped(null);
  };

  const built = (source: MealSource | null): Meal => {
    const meal_ = withWords(buildMeal({ ...meal!, day }, state, Date.now(), t('item.name')), source);
    // A new meal logged for a day that had passed: what is logged now was eaten then, so it counts as filled in afterwards.
    return !id && today && day < today ? { ...meal_, items: meal_.items.map((i) => (i.via === 'live' ? { ...i, via: 'recall' as const } : i)) } : meal_;
  };
  /** Whether Save is to log the meal or, for a new one, only to keep what is on it. */
  const keeping = useRef(false);
  /** What to do with each saved recipe that was changed; null when the person backs out. */
  const askChanged = async (): Promise<readonly (readonly [Changed, Choice])[] | null> => {
    const changed = await changedRecipes(data, state.items.map((e) => e.item), lookup.recipes, changedIds.current);
    const out: (readonly [Changed, Choice])[] = [];
    for (const c of changed) {
      const kind = await new Promise<Choice['kind'] | null>((done) => {
        // Android takes three buttons at most; backing out is the system's back or a tap outside.
        const once = { text: t('variant.once'), onPress: () => done('once') };
        const others = [
          { text: t('variant.change'), onPress: () => done('change') },
          { text: t('variant.new'), onPress: () => done('variant') },
        ];
        Alert.alert(t('variant.ask', { name: c.saved.name }), undefined, keeping.current ? others : [once, ...others], { cancelable: true, onDismiss: () => done(null) });
      });
      if (!kind) return null;
      if (kind !== 'variant') {
        out.push([c, { kind }]);
        continue;
      }
      const entries = await loadEntries(data);
      const name = await new Promise<string | null>((done) => setNaming({ initial: c.saved.name, entries, done }));
      setNaming(null);
      if (!name) return null;
      out.push([c, { kind, name }]);
    }
    return out;
  };
  const persist = async (typed: boolean, choices: readonly (readonly [Changed, Choice])[]) => {
    const source = inputs.toKeep(typed);
    const meal_ = built(source);
    const chosen = new Map(lookup.recipes);
    for (const [c, choice] of choices) chosen.set(c.recipe.id, chosenRecipe(c, choice));
    const named = new Map(choices.flatMap(([c, choice]) => (choice.kind === 'variant' ? [[c.itemId, choice.name] as const] : [])));
    const next = { ...meal_, items: meal_.items.map((i) => ({ ...i, label: named.get(i.id) ?? i.label })) };
    const recipes = referencedRecipes(state, chosen);
    const after = await Promise.all(choices.map(([c, choice]) => afterSaving(data, c, choice)));
    const packaged = await withAllNutrients(data, secrets, products.toSave(state, chosen));
    if (keeping.current) await keepMeal(data, next, recipes, packaged);
    else await data.saveMeal(next, recipes, packaged);
    for (const apply of after) await apply();
    data.rememberChoices(linkChoicesOf(state), currentLocale()).catch(() => undefined);
    if (source && !keeping.current) await keepSource(next.id, source).catch(() => undefined);
  };
  const run = async (fn: () => Promise<void>, after: () => void) => {
    setSaving(true);
    setSaveError(false);
    try {
      await fn();
      guard.leave();
      after();
    } catch (e) {
      console.warn('Saving the meal failed:', e);
      setSaveError(true);
      setSaving(false);
    }
  };
  /** Asks first, then saves with `then` after. */
  const saveAsking = (typed: boolean, after: () => void) =>
    void askChanged().then(
      (choices) => (choices ? run(() => persist(typed, choices), after) : undefined),
      () => setSaveError(true),
    );
  const store = (typed: boolean) =>
    saveAsking(
      typed,
      () => {
        if (keeping.current) toast({ message: t('save.kept'), action: { label: t('common.undo'), onPress: () => void forgetKept(data, meal!.id).catch(() => undefined) } });
        if (id) router.back();
        else if (keepOnly) router.back();
        else router.replace('/');
      },
    );
  // Save's prompt for unused words or photos: estimates from them and then saves.
  const updateThenSave = useUpdateThenSave({ ...inputs, busy: inputs.busy || sizing.busy || state.items.some(readyToSize) }, store);
  const save = (keep = !!keepOnly) => {
    if (inputs.busy || renaming.busy || sizing.busy) return;
    keeping.current = keep;
    // Words or photos the meal was not estimated from are never dropped without a word.
    if (inputs.pending) {
      return Alert.alert(t('save.pending.title'), t('save.pending.body'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('save.pending.without'), onPress: () => store(false) },
        { text: t(inputs.estimated ? 'rerecognize.button' : 'compose.estimate'), onPress: updateThenSave },
      ]);
    }
    store(true);
  };
  // Saves the edits first and replaces this screen: coming back to it would show, and could save, the items as they
  // were before the leftovers.
  const openLeftovers = () => {
    if (inputs.busy || sizing.busy) return;
    keeping.current = false;
    saveAsking(true, () => router.replace({ pathname: '/leftovers', params: { id: id! } }));
  };
  // Deleted at once, with Undo: deleting only marks the meal, and its photos are kept until they expire anyway.
  const remove = () =>
    void run(
      async () => {
        await data.deleteMeal(id!);
        toast({ message: t('meal.deleted'), action: { label: t('common.undo'), onPress: () => void data.restoreMeal(id!).catch(() => undefined) } });
      },
      () => router.back(),
    );

  if (meal === undefined) return <ActivityIndicator style={{ flex: 1 }} color={c.primary} />;
  if (meal === null) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
        <Text style={{ color: c.muted }}>{t('meal.notFound')}</Text>
      </View>
    );
  }

  // Until there is a meal there is only what to make it from: no day to move, nothing to save.
  const logged = !!id || state.items.length > 0;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl }} keyboardShouldPersistTaps="handled">
        {keepOnly ? null : logged ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Button title="‹" accessibilityLabel={t('meal.day.earlier')} variant="ghost" onPress={() => setDay(addDays(day, -1))} />
            <Text style={{ flex: 1, textAlign: 'center', color: c.text, fontWeight: '600' }}>{t('meal.day', { date: formatDay(day) })}</Text>
            <Button title="›" accessibilityLabel={t('meal.day.later')} variant="ghost" disabled={day >= today} onPress={() => setDay(stepDay(day, 1, today))} />
          </View>
        ) : day !== today ? (
          <Text style={{ color: c.text, fontWeight: '600' }}>{t('meal.day', { date: formatDay(day) })}</Text>
        ) : null}
        {id ? <Button title={t('leftovers.title')} variant="secondary" disabled={busy || state.items.length === 0} onPress={openLeftovers} /> : null}
        <InputsPanel inputs={inputs} onScan={() => setScanOpen(true)} scanning={adding} unknownBarcode={unknownBarcode} hasItems={state.items.length > 0} />
        {offers.length ? <PastMealRows meals={offers} past={past} onPick={logAgain} /> : null}
        {typed !== null && !inputs.changed ? <Button title={t('common.undo')} variant="ghost" onPress={undoLogAgain} /> : null}
        {inputs.foundNothing && !inputs.busy && state.items.length === 0 ? (
          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{t('review.noFood.title')}</Text>
            <Text style={{ color: c.muted }}>{t('review.noFood.hint')}</Text>
          </View>
        ) : null}
        {logged || inputs.error || inputs.foundNothing ? (
          <View pointerEvents={inputs.busy ? 'none' : 'auto'} style={{ opacity: inputs.busy ? 0.5 : 1 }}>
            <MealEditor state={state} dispatch={dispatch} lookup={lookup} foods={data.foods} newId={newId} onFoodPicked={onFoodPicked} onRecipe={onRecipeEdited} products={products.tools} onRename={renaming.rename} relinking={renaming.pending} sizing={sizing.pending} onSizeIngredient={sizing.ingredient}>
              {id ? <Button title={t('meal.delete')} variant="danger" disabled={busy} onPress={remove} /> : null}
            </MealEditor>
          </View>
        ) : null}
      </ScrollView>
      {logged ? <SaveBar kcal={mealKcal(state, lookup)} title={t(keepOnly ? 'common.save' : 'meal.save')} busy={saving} disabled={state.items.every(isBlank) || inputs.busy || sizing.busy} onPress={() => save()} error={saveError ? t('meal.saveFailed') : undefined} other={id || keepOnly ? undefined : { title: t('save.keep'), onPress: () => save(true) }} /> : null}
      {inputs.question ? <UsualDialog usual={inputs.question.usual} read={inputs.question.read} onAnswer={inputs.question.answer} /> : null}
      {naming ? <NameDialog initial={naming.initial} taken={(n) => nameTaken(naming.entries, n)} onDone={naming.done} /> : null}
      <Modal visible={scanOpen} animationType="slide" onRequestClose={closeScan}>
        {scanOpen ? <ScanPanel onFound={(p) => void addScanned(p)} onPhoto={photographInstead} onClose={closeScan} /> : null}
      </Modal>
    </View>
  );
}
