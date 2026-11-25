import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_DAY_PREFS, alternativeDay, dayOf, suggestFromRecall, suggestMeal, type Food, type LocalDay, type Lookup, type Meal, type Recipe } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { newId, useData, useSecrets, type UsageEntry } from '../data';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { MealEditor } from '../components/MealEditor';
import { radius, spacing, useTheme } from '../components/theme';
import { currentLocale, formatDay } from '../i18n';
import { isLocalDay, mealTimeForDay } from '../features/days';
import { buildMeal, editorReducer, initialState, referencedRecipes, toEditItem } from '../features/editor';
import { classifyError, isRetryable, NoApiKeyError, type SuggestErrorKind } from '../features/errors';
import { loadLookup } from '../features/lookup';
import { clearPendingPhoto, getPendingPhoto, type PendingPhoto } from '../features/pending-photo';
import { allOptions, choicesOf } from '../features/products';
import { EMPTY_LOOKUP } from '../features/totals';
import { productSource, useProducts } from '../features/use-products';

type Phase = { name: 'compose' } | { name: 'loading' } | { name: 'error'; kind: SuggestErrorKind } | { name: 'ready'; recognisedNothing: boolean };

/**
 * Logging a meal: an optional photo and optional words (at least one), then the suggestion to edit and save. The words
 * are asked for before the model call, so one call sees both and the photo can still be dropped when it returns.
 */
export default function Review() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>({ name: 'compose' });
  const [note, setNote] = useState('');
  const [thumb, setThumb] = useState<string | null>(() => {
    const photo = getPendingPhoto();
    return photo ? `data:${photo.mimeType};base64,${photo.base64}` : null;
  });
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

  const onFoodPicked = (food: Food) =>
    setLookup((l) => ({ foods: new Map(l.foods).set(food.id, food), recipes: l.recipes }));
  const products = useProducts(dispatch, onFoodPicked);
  const loadProducts = products.load;

  const analyze = useCallback(async () => {
    const photo = photoRef.current;
    const words = note.trim();
    if (!photo && !words) return setPhase({ name: 'compose' });
    setPhase({ name: 'loading' });
    try {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const hints = await data.recentItemNames(20);
      const deps = { decomposer: model, foods: data.foods, profile: DEFAULT_MODEL, newId, now: Date.now, products: { own: () => data.products(), source: productSource } };
      const locale = currentLocale();
      const suggestion = photo
        ? await suggestMeal({ ...deps, vision: model }, { image: { base64: photo.base64, mimeType: photo.mimeType }, locale, hints, packages: true, ...(words ? { note: words } : {}) })
        : await suggestFromRecall({ ...deps, recall: model }, { text: words, images: [], locale, hints });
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
      setLookup(await loadLookup(data, [meal], suggestion.recipes, allOptions(choicesOf(suggestion))));
      loadProducts(suggestion);
      dispatch({ type: 'reset', state: initialState(suggestion.items.map((s) => toEditItem(s.item, s.kind))) });
      setPhase({ name: 'ready', recognisedNothing: suggestion.items.length === 0 });
    } catch (e) {
      setPhase({ name: 'error', kind: classifyError(e) });
    }
  }, [data, secrets, dayParam, note, loadProducts]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    photoRef.current = getPendingPhoto();
    clearPendingPhoto();
  }, []);

  const save = async () => {
    if (!base.current) return;
    setSaving(true);
    setSaveError(false);
    try {
      const meal = buildMeal({ ...base.current, day: day ?? base.current.day }, state, Date.now(), t('item.name'));
      const recipes: Recipe[] = referencedRecipes(state, lookup.recipes);
      await data.saveMeal(meal, recipes, products.toSave(state));
      router.replace('/');
    } catch {
      setSaveError(true);
      setSaving(false);
    }
  };

  const pad = { padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl };

  if (phase.name === 'compose') {
    return (
      <ScrollView contentContainerStyle={pad} keyboardShouldPersistTaps="handled">
        {thumb ? <Image source={{ uri: thumb }} style={styles.photo} /> : null}
        <Field
          label={t(thumb ? 'compose.label.photo' : 'compose.label.text')}
          value={note}
          onChangeText={setNote}
          multiline
          placeholder={t('compose.placeholder')}
        />
        <Button title={t('compose.estimate')} disabled={!thumb && note.trim() === ''} onPress={() => void analyze()} />
      </ScrollView>
    );
  }

  if (phase.name === 'loading') {
    return (
      <View style={[styles.center, { gap: spacing.lg }]}>
        {thumb ? <Image source={{ uri: thumb }} style={styles.thumb} /> : null}
        <ActivityIndicator color={c.primary} />
        <Text style={{ color: c.text, fontSize: 16 }}>{t(thumb ? 'capture.analyzing' : 'recall.analyzing')}</Text>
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
        <Button title={t('recall.editText')} variant="ghost" onPress={() => setPhase({ name: 'compose' })} />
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
      <MealEditor state={state} dispatch={dispatch} lookup={lookup} foods={data.foods} newId={newId} onFoodPicked={onFoodPicked} products={products.tools}>
        {saveError ? <Text style={{ color: c.danger }}>{t('meal.saveFailed')}</Text> : null}
        <Button title={t('meal.save')} busy={saving} disabled={state.items.length === 0} onPress={() => void save()} />
      </MealEditor>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  photo: { width: '100%', height: 200, borderRadius: radius },
  thumb: { width: 160, height: 160, borderRadius: radius },
});
