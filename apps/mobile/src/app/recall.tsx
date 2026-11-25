import { useReducer, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_DAY_PREFS, dayOf, suggestFromRecall, type Food, type Lookup, type Meal, type Recipe } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { newId, useData, useSecrets, type UsageEntry } from '../data';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { MealEditor } from '../components/MealEditor';
import { radius, spacing, useTheme } from '../components/theme';
import { currentLocale, formatDay } from '../i18n';
import { captureImages } from '../features/capture';
import { isLocalDay, mealTimeForDay } from '../features/days';
import { buildMeal, editorReducer, initialState, referencedRecipes, toEditItem } from '../features/editor';
import { classifyError, isRetryable, NoApiKeyError, type SuggestErrorKind } from '../features/errors';
import { loadLookup } from '../features/lookup';
import type { PendingPhoto } from '../features/pending-photo';
import { allOptions, choicesOf } from '../features/products';
import { EMPTY_LOOKUP } from '../features/totals';
import { productSource, useProducts } from '../features/use-products';

const MAX_IMAGES = 4;

/** Filling gaps: what the user remembers eating, in words and optional photos, becomes an editable suggestion. */
export default function Recall() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const insets = useSafeAreaInsets();
  const { day: dayParam } = useLocalSearchParams<{ day?: string }>();
  const [text, setText] = useState('');
  // Photos stay in memory only, and only until a model call succeeds; after a failure they are kept for the retry.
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
  const products = useProducts(dispatch, onFoodPicked);

  const suggest = async () => {
    setPhase('loading');
    setError(null);
    try {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const now = Date.now();
      const prefs = (await data.getSetting('dayPrefs')) ?? DEFAULT_DAY_PREFS;
      const today = dayOf(now, prefs.switchMinutes);
      const mealDay = isLocalDay(dayParam) && dayParam <= today ? dayParam : today;
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const hints = await data.recentItemNames(20);
      const suggestion = await suggestFromRecall(
        { recall: model, decomposer: model, foods: data.foods, profile: DEFAULT_MODEL, newId, now: Date.now, products: { own: () => data.products(), source: productSource } },
        { text: text.trim(), images: images.map((i) => ({ base64: i.base64, mimeType: i.mimeType })), locale: currentLocale(), hints },
      );
      setImages([]); // the call is done: drop the photos
      const at = Date.now();
      const entries: UsageEntry[] = suggestion.calls.map((call) => ({ ...call, at, mode: 'byok' }));
      data.logUsage(entries).catch(() => undefined);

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

  const addImages = async (source: 'camera' | 'library') => {
    const r = await captureImages(source, true, MAX_IMAGES - images.length);
    if (r.status === 'ok') setImages((prev) => [...prev, ...r.images].slice(0, MAX_IMAGES));
    else if (r.status === 'denied') Alert.alert(t('capture.permissionDenied'), undefined, [{ text: t('common.cancel') }, { text: t('settings.open'), onPress: () => void Linking.openSettings() }]);
    else if (r.status === 'failed') Alert.alert(t('capture.failed'));
  };

  const save = async () => {
    if (!base.current) return;
    setSaving(true);
    setSaveError(false);
    try {
      const meal = buildMeal(base.current, state, Date.now(), t('item.name'));
      const recipes: Recipe[] = referencedRecipes(state, lookup.recipes);
      await data.saveMeal(meal, recipes, products.toSave(state));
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
        <MealEditor state={state} dispatch={dispatch} lookup={lookup} foods={data.foods} newId={newId} onFoodPicked={onFoodPicked} products={products.tools}>
          {saveError ? <Text style={{ color: c.danger }}>{t('meal.saveFailed')}</Text> : null}
          <Button title={t('meal.save')} busy={saving} disabled={state.items.length === 0} onPress={() => void save()} />
          <Button title={t('recall.editText')} variant="ghost" disabled={saving} onPress={() => setPhase('input')} />
        </MealEditor>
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
        {images.length > 0 ? (
          <View style={styles.thumbs}>
            {images.map((img, i) => (
              <View key={i}>
                <Image source={{ uri: `data:${img.mimeType};base64,${img.base64}` }} style={styles.thumb} />
                <Pressable accessibilityRole="button" accessibilityLabel={t('recall.removePhoto')} onPress={() => setImages((prev) => prev.filter((_, k) => k !== i))} style={[styles.remove, { backgroundColor: c.card, borderColor: c.border }]}>
                  <Text style={{ color: c.danger, fontSize: 18 }}>×</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button title={t('capture.button')} variant="secondary" style={{ flex: 1 }} disabled={images.length >= MAX_IMAGES} onPress={() => void addImages('camera')} />
          <Button title={t('capture.choose')} variant="secondary" style={{ flex: 1 }} disabled={images.length >= MAX_IMAGES} onPress={() => void addImages('library')} />
        </View>
      </View>

      {error ? <Text style={{ color: c.danger }}>{t(`error.${error}` as 'error.network')}</Text> : null}
      {error && toSettings ? <Button title={t('settings.open')} variant="secondary" onPress={() => router.push('/settings')} /> : null}
      <Button title={error && isRetryable(error) ? t('review.retry') : t('recall.suggest')} disabled={text.trim() === '' && images.length === 0} onPress={() => void suggest()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumb: { width: 84, height: 84, borderRadius: radius },
  remove: { position: 'absolute', top: -6, right: -6, width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
