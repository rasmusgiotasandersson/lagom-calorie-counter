import { useReducer, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_DAY_PREFS, dayOf, type Food, type Lookup, type Meal, type Recipe } from '@scc/core';
import { newId, useData } from '../data';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { RecognitionPanel } from '../components/RecognitionPanel';
import { MealEditor } from '../components/MealEditor';
import { PhotoStrip } from '../components/PhotoStrip';
import { spacing, useTheme } from '../components/theme';
import { currentLocale, formatDay } from '../i18n';
import { isLocalDay, mealTimeForDay } from '../features/days';
import { buildMeal, linkChoicesOf, editorReducer, initialState, referencedRecipes, toEditItem } from '../features/editor';
import { classifyError, isRetryable, type SuggestErrorKind } from '../features/errors';
import { loadLookup, mergeLookup } from '../features/lookup';
import type { PendingPhoto } from '../features/pending-photo';
import { allOptions, choicesOf } from '../features/products';
import { keepSource } from '../features/photo-cache';
import { newSource } from '../features/rerecognize';
import { useRecognize, useRerecognition } from '../features/use-recognition';
import { EMPTY_LOOKUP } from '../features/totals';
import { useProducts } from '../features/use-products';

/** Filling gaps: what the user remembers eating, in words and optional photos, becomes an editable suggestion. */
export default function Recall() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const insets = useSafeAreaInsets();
  const { day: dayParam } = useLocalSearchParams<{ day?: string }>();
  const [text, setText] = useState('');
  // Leaving without saving drops them; a saved meal keeps them for a short while.
  const [images, setImages] = useState<PendingPhoto[]>([]);
  const [phase, setPhase] = useState<'input' | 'loading' | 'ready'>('input');
  const [error, setError] = useState<SuggestErrorKind | null>(null);
  const [recognisedNothing, setRecognisedNothing] = useState(false);
  const [state, dispatch] = useReducer(editorReducer, undefined, () => initialState());
  const [lookup, setLookup] = useState<Lookup>(EMPTY_LOOKUP);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const base = useRef<Meal | null>(null);
  const [day, setDay] = useState(() => (isLocalDay(dayParam) ? dayParam : ''));

  const onFoodPicked = (food: Food) => setLookup((l) => ({ foods: new Map(l.foods).set(food.id, food), recipes: l.recipes }));
  const onRecipe = (r: Recipe) => setLookup((l) => ({ foods: l.foods, recipes: new Map(l.recipes).set(r.id, r) }));
  const products = useProducts(dispatch, onFoodPicked);
  const recognize = useRecognize();
  const rec = useRerecognition(state, dispatch, async (s) => {
    const l = await loadLookup(data, [{ ...base.current!, items: s.items.map((i) => i.item) }], s.recipes, allOptions(choicesOf(s)));
    setLookup((before) => mergeLookup(before, l));
    products.load(s);
    if (base.current && s.modelId) base.current = { ...base.current, modelId: s.modelId };
  });

  const suggest = async () => {
    setPhase('loading');
    setError(null);
    try {
      const now = Date.now();
      const prefs = (await data.getSetting('dayPrefs')) ?? DEFAULT_DAY_PREFS;
      const today = dayOf(now, prefs.switchMinutes);
      const mealDay = isLocalDay(dayParam) && dayParam <= today ? dayParam : today;
      const source = newSource({ photos: images, note: text.trim(), recall: true });
      const suggestion = await recognize(source);
      rec.begin(source, suggestion.items.map((i) => i.item.label));
      const at = Date.now();

      const meal: Meal = { id: newId(), createdAt: at, updatedAt: at, eatenAt: mealTimeForDay(mealDay, today, at), day: mealDay, items: suggestion.items.map((s) => s.item), modelId: suggestion.modelId };
      base.current = meal;
      setDay(mealDay);
      setLookup(await loadLookup(data, [meal], suggestion.recipes, allOptions(choicesOf(suggestion))));
      products.load(suggestion);
      dispatch({ type: 'reset', state: initialState(suggestion.items.map((s) => toEditItem(s.item, s.kind))) });
      setRecognisedNothing(suggestion.items.length === 0);
      setPhase('ready');
    } catch (e) {
      setError(classifyError(e));
      setPhase('input');
    }
  };

  const save = async () => {
    if (!base.current || rec.busy) return;
    if (rec.pending) return rec.rerun();
    setSaving(true);
    setSaveError(false);
    try {
      const meal = buildMeal(base.current, state, Date.now(), t('item.name'));
      const recipes: Recipe[] = referencedRecipes(state, lookup.recipes);
      await data.saveMeal(meal, recipes, products.toSave(state));
      data.rememberChoices(linkChoicesOf(state), currentLocale()).catch(() => undefined);
      const keep = rec.toKeep();
      if (keep) await keepSource(meal.id, keep).catch(() => undefined);
      router.back();
    } catch {
      setSaveError(true);
      setSaving(false);
    }
  };

  const pad = { padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl };

  if (phase === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={c.primary} />
        <Text style={{ color: c.text, fontSize: 16 }}>{t('recall.analyzing')}</Text>
      </View>
    );
  }

  if (phase === 'ready') {
    return (
      <ScrollView contentContainerStyle={pad} keyboardShouldPersistTaps="handled">
        {recognisedNothing && state.items.length === 0 ? (
          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{t('review.noFood.title')}</Text>
            <Text style={{ color: c.muted }}>{t('review.noFood.hint')}</Text>
          </View>
        ) : null}
        {day ? <Text style={{ color: c.muted }}>{t('meal.day', { date: formatDay(day) })}</Text> : null}
        <RecognitionPanel rec={rec} />
        <View pointerEvents={rec.busy ? 'none' : 'auto'} style={{ opacity: rec.busy ? 0.5 : 1 }}>
        <MealEditor state={state} dispatch={dispatch} lookup={lookup} foods={data.foods} newId={newId} onFoodPicked={onFoodPicked} onRecipe={onRecipe} products={products.tools} onRenamed={rec.source && !rec.error ? rec.renamed : undefined}>
          {saveError ? <Text style={{ color: c.danger }}>{t('meal.saveFailed')}</Text> : null}
          <Button title={t('meal.save')} busy={saving} disabled={state.items.length === 0} onPress={() => void save()} />
        </MealEditor>
        </View>
      </ScrollView>
    );
  }

  const toSettings = error === 'noKey' || error === 'invalidKey';
  return (
    <ScrollView contentContainerStyle={pad} keyboardShouldPersistTaps="handled">
      {isLocalDay(dayParam) ? <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{t('recall.forDay', { date: formatDay(dayParam) })}</Text> : null}
      <Text style={{ color: c.muted }}>{t('recall.intro')}</Text>
      <Field label={t('recall.title')} value={text} onChangeText={setText} multiline placeholder={t('recall.placeholder')} />

      <View style={{ gap: spacing.sm }}>
        <Text style={{ color: c.muted }}>{t('recall.photos')}</Text>
        <PhotoStrip photos={images} onChange={setImages} />
      </View>

      {error ? <Text style={{ color: c.danger }}>{t(`error.${error}` as 'error.network')}</Text> : null}
      {error && toSettings ? <Button title={t('settings.open')} variant="secondary" onPress={() => router.push('/settings')} /> : null}
      <Button title={error && isRetryable(error) ? t('review.retry') : t('recall.suggest')} disabled={text.trim() === '' && images.length === 0} onPress={() => void suggest()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
});
