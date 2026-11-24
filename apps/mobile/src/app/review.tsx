import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_DAY_PREFS, alternativeDay, dayOf, suggestMeal, type Food, type LocalDay, type Lookup, type Meal, type Recipe } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { newId, useData, useSecrets, type UsageEntry } from '../data';
import { Button } from '../components/Button';
import { MealEditor } from '../components/MealEditor';
import { radius, spacing, useTheme } from '../components/theme';
import { currentLocale, formatDay } from '../i18n';
import { isLocalDay, mealTimeForDay } from '../features/days';
import { buildMeal, editorReducer, initialState, referencedRecipes, toEditItem } from '../features/editor';
import { classifyError, isRetryable, NoApiKeyError, type SuggestErrorKind } from '../features/errors';
import { loadLookup } from '../features/lookup';
import { clearPendingPhoto, getPendingPhoto, type PendingPhoto } from '../features/pending-photo';
import { EMPTY_LOOKUP } from '../features/totals';

type Phase = { name: 'loading' } | { name: 'error'; kind: SuggestErrorKind } | { name: 'ready'; recognisedNothing: boolean };

export default function Review() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });
  const [thumb, setThumb] = useState<string | null>(null);
  const [state, dispatch] = useReducer(editorReducer, undefined, () => initialState());
  const [lookup, setLookup] = useState<Lookup>(EMPTY_LOOKUP);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const base = useRef<Meal | null>(null);
  // A day passed in (photo for an earlier day) is used as is; otherwise the meal counts toward the day it is logged on,
  // with a one-tap switch near the day boundary.
  const { day: dayParam } = useLocalSearchParams<{ day?: string }>();
  const [day, setDay] = useState<LocalDay | null>(null);
  const [alt, setAlt] = useState<LocalDay | undefined>(undefined);
  const [logDay, setLogDay] = useState<LocalDay | null>(null);
  const started = useRef(false);

  // The photo is handed over from the in-memory store once and held only by this screen (for retries) until the
  // model call returns; leaving the screen drops it with the component.
  const photoRef = useRef<PendingPhoto | null | undefined>(undefined);

  const analyze = useCallback(async () => {
    setPhase({ name: 'loading' });
    if (photoRef.current === undefined) {
      photoRef.current = getPendingPhoto();
      clearPendingPhoto();
    }
    const photo = photoRef.current;
    if (!photo) {
      router.replace('/');
      return;
    }
    setThumb(`data:${photo.mimeType};base64,${photo.base64}`);
    try {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const hints = await data.recentItemNames(20);
      const suggestion = await suggestMeal(
        { vision: model, decomposer: model, foods: data.foods, profile: DEFAULT_MODEL, newId, now: Date.now },
        { image: { base64: photo.base64, mimeType: photo.mimeType }, locale: currentLocale(), hints },
      );
      // The call is done: drop the photo.
      photoRef.current = null;
      setThumb(null);

      // Tokens are spent whether or not the meal gets saved, so the ledger is written now.
      const at = Date.now();
      const entries: UsageEntry[] = suggestion.calls.map((call) => ({ ...call, at, mode: 'byok' }));
      data.logUsage(entries).catch(() => undefined);

      const now = Date.now();
      const prefs = (await data.getSetting('dayPrefs')) ?? DEFAULT_DAY_PREFS;
      const today = dayOf(now, prefs.switchMinutes);
      const mealDay = isLocalDay(dayParam) && dayParam <= today ? dayParam : today;
      setDay(mealDay);
      setLogDay(mealDay);
      setAlt(mealDay === today && !isLocalDay(dayParam) ? alternativeDay(now, prefs.switchMinutes) : undefined);
      const meal: Meal = { id: newId(), createdAt: now, updatedAt: now, eatenAt: mealTimeForDay(mealDay, today, now), day: mealDay, items: suggestion.items.map((s) => s.item), modelId: suggestion.modelId };
      base.current = meal;
      setLookup(await loadLookup(data, [meal], suggestion.recipes));
      dispatch({ type: 'reset', state: initialState(suggestion.items.map((s) => toEditItem(s.item, s.kind))) });
      setPhase({ name: 'ready', recognisedNothing: suggestion.items.length === 0 });
    } catch (e) {
      setPhase({ name: 'error', kind: classifyError(e) });
    }
  }, [data, secrets, dayParam]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void analyze();
  }, [analyze]);

  const onFoodPicked = (food: Food) =>
    setLookup((l) => ({ foods: new Map(l.foods).set(food.id, food), recipes: l.recipes }));

  const save = async () => {
    if (!base.current) return;
    setSaving(true);
    setSaveError(false);
    try {
      const meal = buildMeal({ ...base.current, day: day ?? base.current.day }, state, Date.now(), t('item.name'));
      const recipes: Recipe[] = referencedRecipes(state, lookup.recipes);
      await data.saveMeal(meal, recipes);
      router.replace('/');
    } catch {
      setSaveError(true);
      setSaving(false);
    }
  };

  const pad = { padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl };

  if (phase.name === 'loading') {
    return (
      <View style={[styles.center, { gap: spacing.lg }]}>
        {thumb ? <Image source={{ uri: thumb }} style={styles.thumb} /> : null}
        <ActivityIndicator color={c.primary} />
        <Text style={{ color: c.text, fontSize: 16 }}>{t('capture.analyzing')}</Text>
      </View>
    );
  }

  if (phase.name === 'error') {
    const k = phase.kind;
    const message = t(`error.${k}` as 'error.network');
    const toSettings = k === 'noKey' || k === 'invalidKey';
    return (
      <View style={[styles.center, { gap: spacing.lg }]}>
        <Text style={{ color: c.danger, fontSize: 16, textAlign: 'center' }}>{message}</Text>
        {toSettings ? <Button title={t('settings.open')} onPress={() => router.replace('/settings')} /> : null}
        {isRetryable(k) ? <Button title={t('review.retry')} onPress={() => void analyze()} /> : null}
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={pad} keyboardShouldPersistTaps="handled">
      {phase.recognisedNothing && state.items.length === 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{t('review.noFood.title')}</Text>
          <Text style={{ color: c.muted }}>{t('review.noFood.hint')}</Text>
        </View>
      ) : null}
      {day ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: c.muted }}>{t('meal.day', { date: formatDay(day) })}</Text>
          {alt && logDay ? <Button title={t('review.day.switch', { date: formatDay(day === logDay ? alt : logDay) })} variant="secondary" onPress={() => setDay(day === logDay ? alt : logDay)} /> : null}
        </View>
      ) : null}
      <MealEditor state={state} dispatch={dispatch} lookup={lookup} foods={data.foods} newId={newId} onFoodPicked={onFoodPicked}>
        {saveError ? <Text style={{ color: c.danger }}>{t('meal.saveFailed')}</Text> : null}
        <Button title={t('meal.save')} busy={saving} disabled={state.items.length === 0} onPress={() => void save()} />
      </MealEditor>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  thumb: { width: 160, height: 160, borderRadius: radius },
});
