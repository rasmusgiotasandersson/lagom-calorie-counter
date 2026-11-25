import { useEffect, useReducer, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_DAY_PREFS, addDays, dayOf, type Food, type LocalDay, type Lookup, type Meal, type Recipe } from '@scc/core';
import { newId, useData } from '../../data';
import { Button } from '../../components/Button';
import { MealEditor } from '../../components/MealEditor';
import { spacing, useTheme } from '../../components/theme';
import { buildMeal, editorReducer, initialState, referencedRecipes, toEditItem } from '../../features/editor';
import { formatDay } from '../../i18n';
import { stepDay } from '../../features/days';
import { loadLookup } from '../../features/lookup';
import { EMPTY_LOOKUP } from '../../features/totals';
import { useProducts } from '../../features/use-products';

export default function MealDetail() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [meal, setMeal] = useState<Meal | null | undefined>(undefined);
  const [lookup, setLookup] = useState<Lookup>(EMPTY_LOOKUP);
  const [state, dispatch] = useReducer(editorReducer, undefined, () => initialState());
  const [day, setDay] = useState<LocalDay>('');
  const [today, setToday] = useState<LocalDay>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const onFoodPicked = (food: Food) => setLookup((l) => ({ foods: new Map(l.foods).set(food.id, food), recipes: l.recipes }));
  const onRecipe = (r: Recipe) => setLookup((l) => ({ foods: l.foods, recipes: new Map(l.recipes).set(r.id, r) }));
  const products = useProducts(dispatch, onFoodPicked);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const m = id ? await data.getMeal(id) : undefined;
      if (cancelled) return;
      if (!m || m.deletedAt !== undefined) return setMeal(null);
      const [l, prefs] = await Promise.all([loadLookup(data, [m]), data.getSetting('dayPrefs')]);
      if (cancelled) return;
      setToday(dayOf(Date.now(), (prefs ?? DEFAULT_DAY_PREFS).switchMinutes));
      setDay(m.day);
      setLookup(l);
      dispatch({ type: 'reset', state: initialState(m.items.map((i) => toEditItem(i))) });
      setMeal(m);
    })().catch(() => !cancelled && setMeal(null));
    return () => {
      cancelled = true;
    };
  }, [data, id]);

  if (meal === undefined) return <ActivityIndicator style={{ flex: 1 }} color={c.primary} />;
  if (meal === null) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
        <Text style={{ color: c.muted }}>{t('meal.notFound')}</Text>
      </View>
    );
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(false);
    try {
      await fn();
      router.back();
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  // Saves the edits first and replaces this screen: coming back to it would show, and could save, the items as they
  // were before the leftovers.
  const openLeftovers = async () => {
    setBusy(true);
    setError(false);
    try {
      await data.saveMeal(buildMeal({ ...meal, day }, state, Date.now(), t('item.name')), referencedRecipes(state, lookup.recipes), products.toSave(state));
      router.replace({ pathname: '/leftovers', params: { id: meal.id } });
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  const save = () => run(() => data.saveMeal(buildMeal({ ...meal, day }, state, Date.now(), t('item.name')), referencedRecipes(state, lookup.recipes), products.toSave(state)));
  const remove = () =>
    Alert.alert(t('meal.delete.title'), t('meal.delete.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('meal.delete'), style: 'destructive', onPress: () => void run(() => data.deleteMeal(meal.id)) },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }} keyboardShouldPersistTaps="handled">
      <View style={{ gap: spacing.sm }}>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{t('meal.day', { date: formatDay(day) })}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button title={t('meal.day.earlier')} variant="secondary" style={{ flex: 1 }} onPress={() => setDay(addDays(day, -1))} />
          <Button title={t('meal.day.later')} variant="secondary" style={{ flex: 1 }} disabled={day >= today} onPress={() => setDay(stepDay(day, 1, today))} />
        </View>
        <Button title={t('leftovers.title')} variant="secondary" disabled={busy || state.items.length === 0} onPress={() => void openLeftovers()} />
      </View>
      <MealEditor state={state} dispatch={dispatch} lookup={lookup} foods={data.foods} newId={newId} onFoodPicked={onFoodPicked} onRecipe={onRecipe} products={products.tools}>
        {error ? <Text style={{ color: c.danger }}>{t('meal.saveFailed')}</Text> : null}
        <Button title={t('meal.save')} busy={busy} disabled={state.items.length === 0} onPress={() => void save()} />
        <Button title={t('meal.delete')} variant="danger" disabled={busy} onPress={remove} />
      </MealEditor>
    </ScrollView>
  );
}
