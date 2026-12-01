import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_DAY_PREFS, alternativeDay, dayOf, productName, type Food, type LocalDay, type Lookup, type Meal, type MealSuggestion, type Recipe } from '@scc/core';
import { newId, useData } from '../data';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { PhotoStrip } from '../components/PhotoStrip';
import { PhotoThumb } from '../components/PhotoThumb';
import { RecognitionPanel } from '../components/RecognitionPanel';
import { MealEditor } from '../components/MealEditor';
import { spacing, useTheme } from '../components/theme';
import { currentLocale, formatDay } from '../i18n';
import { isLocalDay, mealTimeForDay } from '../features/days';
import { buildMeal, linkChoicesOf, editorReducer, initialState, referencedRecipes, toEditItem } from '../features/editor';
import { clearPendingPackage, getPendingPackage } from '../features/pending-package';
import { classifyError, isRetryable, type SuggestErrorKind } from '../features/errors';
import { loadLookup, mergeLookup } from '../features/lookup';
import { clearPendingPhoto, getPendingPhoto, type PendingPhoto } from '../features/pending-photo';
import { allOptions, choicesOf } from '../features/products';
import { keepSource } from '../features/photo-cache';
import { newSource } from '../features/rerecognize';
import { useRecognize, useRerecognition } from '../features/use-recognition';
import { EMPTY_LOOKUP } from '../features/totals';
import { useProducts } from '../features/use-products';

type Phase = { name: 'compose' } | { name: 'loading' } | { name: 'error'; kind: SuggestErrorKind } | { name: 'ready'; recognisedNothing: boolean };

/**
 * Logging a meal: photos and words (at least one of them), then the suggestion to edit and save. After editing the words
 * or a recognized name, Recognize again asks the model anew from the same photos. A scanned product skips the model; an
 * unknown barcode asks for photos of the package. Filling in a day that has passed is the same screen with the day given:
 * its items are marked as filled in afterwards (spec: Day completion), whether they came from words or photos.
 */
export default function Review() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>(() => ({ name: getPendingPackage()?.product ? 'loading' : 'compose' }));
  const [note, setNote] = useState('');
  // Handed over from the in-memory store. Leaving without saving drops them; a saved meal keeps them for a short while.
  const [photos, setPhotos] = useState<readonly PendingPhoto[]>(() => {
    const photo = getPendingPhoto();
    return photo ? [photo] : [];
  });
  const [scanned] = useState(getPendingPackage);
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

  const onFoodPicked = (food: Food) =>
    setLookup((l) => ({ foods: new Map(l.foods).set(food.id, food), recipes: l.recipes }));
  const onRecipe = (r: Recipe) => setLookup((l) => ({ foods: l.foods, recipes: new Map(l.recipes).set(r.id, r) }));
  const products = useProducts(dispatch, onFoodPicked);
  const loadProducts = products.load;
  const recognize = useRecognize();
  const rec = useRerecognition(state, dispatch, async (s) => {
    const l = await loadLookup(data, [{ ...base.current!, items: s.items.map((i) => i.item) }], s.recipes, allOptions(choicesOf(s)));
    setLookup((before) => mergeLookup(before, l));
    loadProducts(s);
    if (base.current && s.modelId) base.current = { ...base.current, modelId: s.modelId };
  });
  const begin = rec.begin;

  /** Show a suggestion for editing. */
  const present = useCallback(
    async (suggestion: Pick<MealSuggestion, 'items' | 'recipes'> & { readonly modelId?: string }) => {
      const now = Date.now();
      const prefs = (await data.getSetting('dayPrefs')) ?? DEFAULT_DAY_PREFS;
      const today = dayOf(now, prefs.switchMinutes);
      const mealDay = isLocalDay(dayParam) && dayParam <= today ? dayParam : today;
      setDay(mealDay);
      setLogDay(mealDay);
      setAlt(mealDay === today && !isLocalDay(dayParam) ? alternativeDay(now, prefs.switchMinutes) : undefined);
      // An earlier day being filled in: what is logged now was eaten then, so it counts as filled in afterwards.
      const afterwards = mealDay < today;
      const items = suggestion.items.map((s) => (afterwards && s.item.via === 'photo' ? { ...s, item: { ...s.item, via: 'recall' as const } } : s));
      const meal: Meal = { id: newId(), createdAt: now, updatedAt: now, eatenAt: mealTimeForDay(mealDay, today, now), day: mealDay, items: items.map((s) => s.item), ...(suggestion.modelId ? { modelId: suggestion.modelId } : {}) };
      base.current = meal;
      setLookup(await loadLookup(data, [meal], suggestion.recipes, allOptions(choicesOf(suggestion))));
      loadProducts(suggestion);
      dispatch({ type: 'reset', state: initialState(items.map((s) => toEditItem(s.item, s.kind))) });
      setPhase({ name: 'ready', recognisedNothing: suggestion.items.length === 0 });
    },
    [data, dayParam, loadProducts],
  );

  const analyze = useCallback(async () => {
    const words = note.trim();
    if (!photos[0] && !words) return setPhase({ name: 'compose' });
    setPhase({ name: 'loading' });
    try {
      const source = newSource({ photos, note: words, ...(scanned ? { barcode: scanned.barcode } : {}) });
      const suggestion = await recognize(source);
      begin(source, suggestion.items.map((i) => i.item.label));
      await present(suggestion);
    } catch (e) {
      console.warn('Recognition failed:', e); // the message shown is generic; the dev log tells which
      setPhase({ name: 'error', kind: classifyError(e) });
    }
  }, [recognize, begin, note, photos, scanned, present]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    clearPendingPhoto();
    clearPendingPackage();
    const product = scanned?.product;
    if (!product) return;
    // A product already known needs no model: one package of it, ready to adjust.
    const item = { id: newId(), label: productName(product), grams: product.packageAmount ?? 100, via: 'manual' as const, loggedAt: Date.now(), ref: { kind: 'food' as const, foodId: product.id } };
    const scannedMeal = { items: [{ item, kind: 'primitive' as const, candidates: [], pack: { product: product.name, ...(product.brand ? { brand: product.brand } : {}), count: 1 }, products: [product] }], recipes: [] };
    Promise.resolve(scannedMeal).then(present).catch(() => setPhase({ name: 'error', kind: 'network' }));
  }, [scanned, present]);

  const save = async () => {
    if (!base.current || rec.busy) return;
    setSaving(true);
    setSaveError(false);
    try {
      const meal = buildMeal({ ...base.current, day: day ?? base.current.day }, state, Date.now(), t('item.name'));
      const recipes: Recipe[] = referencedRecipes(state, lookup.recipes);
      await data.saveMeal(meal, recipes, products.toSave(state));
      data.rememberChoices(linkChoicesOf(state), currentLocale()).catch(() => undefined);
      const keep = rec.toKeep();
      if (keep) await keepSource(meal.id, keep).catch(() => undefined);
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
        {isLocalDay(dayParam) ? (
          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{t('recall.forDay', { date: formatDay(dayParam) })}</Text>
            <Text style={{ color: c.muted }}>{t('recall.intro')}</Text>
          </View>
        ) : null}
        {scanned ? <Text style={{ color: c.text, fontSize: 16 }}>{t('compose.unknownBarcode')}</Text> : null}
        <PhotoStrip photos={photos} onChange={setPhotos} />
        <Text style={{ color: c.muted }}>{t('compose.photos.hint')}</Text>
        <Field
          label={t(photos.length ? 'compose.label.photo' : 'compose.label.text')}
          value={note}
          onChangeText={setNote}
          multiline
          placeholder={t('compose.placeholder')}
        />
        <Button title={t('compose.estimate')} disabled={photos.length === 0 && note.trim() === ''} onPress={() => void analyze()} />
      </ScrollView>
    );
  }

  if (phase.name === 'loading') {
    return (
      <View style={[styles.center, { gap: spacing.lg }]}>
        {photos[0] ? <PhotoThumb photo={photos[0]} height={180} /> : null}
        <ActivityIndicator color={c.primary} />
        <Text style={{ color: c.text, fontSize: 16 }}>{t(photos.length ? 'capture.analyzing' : 'recall.analyzing')}</Text>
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
      <RecognitionPanel rec={rec} />
      <View pointerEvents={rec.busy ? 'none' : 'auto'} style={{ opacity: rec.busy ? 0.5 : 1 }}>
      <MealEditor state={state} dispatch={dispatch} lookup={lookup} foods={data.foods} newId={newId} onFoodPicked={onFoodPicked} onRecipe={onRecipe} products={products.tools}>
        {saveError ? <Text style={{ color: c.danger }}>{t('meal.saveFailed')}</Text> : null}
        <Button title={t('meal.save')} busy={saving} disabled={state.items.length === 0} onPress={() => void save()} />
      </MealEditor>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
});
