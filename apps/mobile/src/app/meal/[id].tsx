import { useCallback, useEffect, useReducer, useState, type Dispatch } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { DEFAULT_DAY_PREFS, addDays, dayOf, type Food, type LocalDay, type Lookup, type Meal, type Recipe } from '@scc/core';
import { newId, useData } from '../../data';
import { Button } from '../../components/Button';
import { RecognitionPanel } from '../../components/RecognitionPanel';
import { MealEditor, mealKcal } from '../../components/MealEditor';
import { SaveBar } from '../../components/SaveBar';
import { useToast } from '../../components/Toast';
import { spacing, useTheme } from '../../components/theme';
import { buildMeal, linkChoicesOf, editorReducer, initialState, referencedRecipes, toEditItem, type EditorAction } from '../../features/editor';
import { useDiscardGuard } from '../../features/use-discard-guard';
import { useRenaming } from '../../features/use-renaming';
import { useUpdateThenSave } from '../../features/use-update-then-save';
import { currentLocale, formatDay } from '../../i18n';
import { stepDay } from '../../features/days';
import { loadLookup, mergeLookup } from '../../features/lookup';
import { keepSource, loadSource } from '../../features/photo-cache';
import { allOptions, choicesOf } from '../../features/products';
import { withWords } from '../../features/rerecognize';
import { useRerecognition } from '../../features/use-recognition';
import { EMPTY_LOOKUP } from '../../features/totals';
import { useProducts } from '../../features/use-products';

export default function MealDetail() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [meal, setMeal] = useState<Meal | null | undefined>(undefined);
  const [lookup, setLookup] = useState<Lookup>(EMPTY_LOOKUP);
  const [state, load] = useReducer(editorReducer, undefined, () => initialState());
  // Every change through the editor counts as unsaved; loading the meal does not.
  const [dirty, setDirty] = useState(false);
  const dispatch: Dispatch<EditorAction> = useCallback((a: EditorAction) => {
    setDirty(true);
    load(a);
  }, []);
  const toast = useToast();
  const [day, setDay] = useState<LocalDay>('');
  const [today, setToday] = useState<LocalDay>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const onFoodPicked = (food: Food) => setLookup((l) => ({ foods: new Map(l.foods).set(food.id, food), recipes: l.recipes }));
  const onRecipe = (r: Recipe) => setLookup((l) => ({ foods: l.foods, recipes: new Map(l.recipes).set(r.id, r) }));
  const products = useProducts(dispatch, onFoodPicked);
  const rec = useRerecognition(state, dispatch, async (s) => {
    if (!meal) return;
    const l = await loadLookup(data, [{ ...meal, items: s.items.map((i) => i.item) }], s.recipes, allOptions(choicesOf(s)));
    setLookup((before) => mergeLookup(before, l));
    products.load(s);
    if (s.modelId) setMeal({ ...meal, modelId: s.modelId });
  }, id);
  const begin = rec.begin;
  const renaming = useRenaming(dispatch, (s) => meal && loadLookup(data, [{ ...meal, items: s.items.map((i) => i.item) }], s.recipes).then((l) => setLookup((before) => mergeLookup(before, l))));
  const guard = useDiscardGuard(dirty || rec.pending || (meal != null && day !== meal.day));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const m = id ? await data.getMeal(id) : undefined;
      if (cancelled) return;
      if (!m || m.deletedAt !== undefined) return setMeal(null);
      const [l, prefs, source] = await Promise.all([loadLookup(data, [m]), data.getSetting('dayPrefs'), loadSource(m.id)]);
      if (cancelled) return;
      setToday(dayOf(Date.now(), (prefs ?? DEFAULT_DAY_PREFS).switchMinutes));
      setDay(m.day);
      setLookup(l);
      load({ type: 'reset', state: initialState(m.items.map((i) => toEditItem(i, 'primitive', source?.touched.includes(i.id) ?? false))) });
      begin(source, m.items.filter((i) => i.via !== 'manual' || i.suggested).map((i) => i.label));
      setMeal(m);
    })().catch(() => !cancelled && setMeal(null));
    return () => {
      cancelled = true;
    };
  }, [data, id, begin]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(false);
    try {
      await fn();
      guard.leave();
      router.back();
    } catch (e) {
      console.warn("Saving the meal failed:", e);
      setError(true);
      setBusy(false);
    }
  };

  const keep = async () => {
    if (!meal) return;
    const source = rec.toKeep();
    if (source) await keepSource(meal.id, source).catch(() => undefined);
  };

  // Saves the edits first and replaces this screen: coming back to it would show, and could save, the items as they
  // were before the leftovers.
  const openLeftovers = async () => {
    if (rec.busy || !meal) return;
    setBusy(true);
    setError(false);
    try {
      await data.saveMeal(withWords(buildMeal({ ...meal, day }, state, Date.now(), t('item.name')), rec.toKeep()), referencedRecipes(state, lookup.recipes), products.toSave(state, lookup.recipes));
      data.rememberChoices(linkChoicesOf(state), currentLocale()).catch(() => undefined);
      await keep();
      guard.leave();
      router.replace({ pathname: '/leftovers', params: { id: meal.id } });
    } catch (e) {
      console.warn("Saving the meal failed:", e);
      setError(true);
      setBusy(false);
    }
  };

  const store = (typed: boolean) =>
    meal &&
    void run(async () => {
      const source = rec.toKeep(typed);
      await data.saveMeal(withWords(buildMeal({ ...meal, day }, state, Date.now(), t('item.name')), source), referencedRecipes(state, lookup.recipes), products.toSave(state, lookup.recipes));
      data.rememberChoices(linkChoicesOf(state), currentLocale()).catch(() => undefined);
      if (source) await keepSource(meal.id, source).catch(() => undefined);
    });
  // Save's prompt for a changed text: Update recognizes the meal again and then saves it.
  const updateThenSave = useUpdateThenSave(rec, store);
  const save = () => {
    if (rec.busy || renaming.busy) return;
    // A changed text the meal was not updated from is never dropped without a word.
    if (rec.pending) {
      return Alert.alert(t('save.pending.title'), t('save.pending.body'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('save.pending.without'), onPress: () => store(false) },
        { text: t('rerecognize.button'), onPress: updateThenSave },
      ]);
    }
    store(true);
  };
  // Deleted at once, with Undo: deleting only marks the meal, and its photos are kept until they expire anyway.
  const remove = () =>
    meal &&
    void run(async () => {
      await data.deleteMeal(meal.id);
      toast({ message: t('meal.deleted'), action: { label: t('common.undo'), onPress: () => void data.restoreMeal(meal.id).catch(() => undefined) } });
    });

  if (meal === undefined) return <ActivityIndicator style={{ flex: 1 }} color={c.primary} />;
  if (meal === null) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
        <Text style={{ color: c.muted }}>{t('meal.notFound')}</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl }} keyboardShouldPersistTaps="handled">
      <View style={{ gap: spacing.sm }}>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{t('meal.day', { date: formatDay(day) })}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button title={t('meal.day.earlier')} variant="secondary" style={{ flex: 1 }} onPress={() => setDay(addDays(day, -1))} />
          <Button title={t('meal.day.later')} variant="secondary" style={{ flex: 1 }} disabled={day >= today} onPress={() => setDay(stepDay(day, 1, today))} />
        </View>
        <Button title={t('leftovers.title')} variant="secondary" disabled={busy || state.items.length === 0} onPress={() => void openLeftovers()} />
      </View>
      <RecognitionPanel rec={rec} />
      <View pointerEvents={rec.busy ? 'none' : 'auto'} style={{ opacity: rec.busy ? 0.5 : 1 }}>
      <MealEditor state={state} dispatch={dispatch} lookup={lookup} foods={data.foods} newId={newId} onFoodPicked={onFoodPicked} onRecipe={onRecipe} products={products.tools} onRename={renaming.rename} relinking={renaming.pending}>
        <Button title={t('meal.delete')} variant="danger" disabled={busy} onPress={remove} />
      </MealEditor>
      </View>
    </ScrollView>
    <SaveBar kcal={mealKcal(state, lookup)} title={t('meal.save')} busy={busy} disabled={state.items.length === 0 || rec.busy} onPress={save} error={error ? t('meal.saveFailed') : undefined} />
    </View>
  );
}
