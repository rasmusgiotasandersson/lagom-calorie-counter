import { useEffect, useReducer, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Food, Lookup, Meal } from '@scc/core';
import { newId, useData } from '../../data';
import { Button } from '../../components/Button';
import { MealEditor } from '../../components/MealEditor';
import { spacing, useTheme } from '../../components/theme';
import { buildMeal, editorReducer, initialState, toEditItem } from '../../features/editor';
import { loadLookup } from '../../features/lookup';
import { EMPTY_LOOKUP } from '../../features/totals';

export default function MealDetail() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [meal, setMeal] = useState<Meal | null | undefined>(undefined);
  const [lookup, setLookup] = useState<Lookup>(EMPTY_LOOKUP);
  const [state, dispatch] = useReducer(editorReducer, undefined, () => initialState());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const m = id ? await data.getMeal(id) : undefined;
      if (cancelled) return;
      if (!m || m.deletedAt !== undefined) return setMeal(null);
      const l = await loadLookup(data, [m]);
      if (cancelled) return;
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

  const onFoodPicked = (food: Food) => setLookup((l) => ({ foods: new Map(l.foods).set(food.id, food), recipes: l.recipes }));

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

  const save = () => run(() => data.saveMeal(buildMeal(meal, state, Date.now(), t('item.name')), []));
  const remove = () =>
    Alert.alert(t('meal.delete.title'), t('meal.delete.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('meal.delete'), style: 'destructive', onPress: () => void run(() => data.deleteMeal(meal.id)) },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }} keyboardShouldPersistTaps="handled">
      <MealEditor state={state} dispatch={dispatch} lookup={lookup} foods={data.foods} newId={newId} onFoodPicked={onFoodPicked}>
        {error ? <Text style={{ color: c.danger }}>{t('meal.saveFailed')}</Text> : null}
        <Button title={t('meal.save')} busy={busy} disabled={state.items.length === 0} onPress={() => void save()} />
        <Button title={t('meal.delete')} variant="danger" disabled={busy} onPress={remove} />
      </MealEditor>
    </ScrollView>
  );
}
