import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_DAY_PREFS, addDays, dayOf, defaultPortion, productName, withEstimatedServing, type Food, type LocalDay, type Lookup, type Meal, type MealSuggestion, type Recipe, type RecipeReading } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { newId, useData, useSecrets } from '../data';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { PhotoStrip } from '../components/PhotoStrip';
import { PhotoThumb } from '../components/PhotoThumb';
import { RecognitionPanel } from '../components/RecognitionPanel';
import { MealEditor, mealKcal } from '../components/MealEditor';
import { SaveBar } from '../components/SaveBar';
import { spacing, useTheme } from '../components/theme';
import { currentLocale, formatDay } from '../i18n';
import { isLocalDay, mealTimeForDay, stepDay } from '../features/days';
import { useDiscardGuard } from '../features/use-discard-guard';
import { useRenaming } from '../features/use-renaming';
import { useUpdateThenSave } from '../features/use-update-then-save';
import { buildMeal, linkChoicesOf, editorReducer, initialState, referencedRecipes, toEditItem } from '../features/editor';
import { clearPendingPackage, getPendingPackage } from '../features/pending-package';
import { classifyError, isRetryable, type SuggestErrorKind } from '../features/errors';
import { loadLookup, mergeLookup } from '../features/lookup';
import { clearPendingPhoto, getPendingPhoto, type PendingPhoto } from '../features/pending-photo';
import { allOptions, choicesOf } from '../features/products';
import { keepSource } from '../features/photo-cache';
import { newSource, withWords } from '../features/rerecognize';
import { withAllNutrients } from '../features/complete-products';
import { useRecognize, useRerecognition } from '../features/use-recognition';
import { useReadRecipe } from '../features/use-recipe';
import { EMPTY_LOOKUP } from '../features/totals';
import { useProducts } from '../features/use-products';

/** Screenshots of one recipe: a long page takes several. */
const MAX_RECIPE_SHOTS = 6;

type Phase = { name: 'compose' } | { name: 'loading'; reading?: true } | { name: 'error'; kind: SuggestErrorKind } | { name: 'ready'; recognisedNothing: boolean };

/**
 * Logging a meal: photos and words (at least one of them), then the suggestion to edit and save, laid out as a saved
 * meal is. A link to the recipe (or screenshots of it, when the page cannot be read) makes the dish come from that
 * recipe; it is read on Estimate only, being a paid call. Photos and words are composed first and sent with Estimate. A changed text offers Update, which asks the model anew from the same photos; a renamed item is resolved
 * alone. A scanned product skips the model; an unknown barcode asks for photos of the package. A meal for a day that
 * has passed is marked as filled in afterwards when saved (spec: Day completion), whether it came from words or photos.
 */
export default function Review() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const insets = useSafeAreaInsets();
  // A photo stops on the compose screen, so that words can be written before the model sees it; Estimate sends it.
  const [phase, setPhase] = useState<Phase>(() => ({ name: getPendingPackage()?.product ? 'loading' : 'compose' }));
  const [note, setNote] = useState('');
  // Handed over from the in-memory store. Leaving without saving drops them; a saved meal keeps them for a short while.
  const [photos, setPhotos] = useState<readonly PendingPhoto[]>(() => {
    const photo = getPendingPhoto();
    return photo ? [photo] : [];
  });
  const [scanned] = useState(getPendingPackage);
  // The recipe's link and screenshots, and the reading made from exactly them; changing either drops the reading.
  const [recipeUrl, setRecipeUrlState] = useState('');
  const [recipeShots, setRecipeShotsState] = useState<readonly PendingPhoto[]>([]);
  const [recipe, setRecipe] = useState<RecipeReading | null>(null);
  const [recipeProblem, setRecipeProblem] = useState(false);
  const setRecipeUrl = (url: string) => {
    setRecipeUrlState(url);
    setRecipe(null);
    setRecipeProblem(false);
  };
  const setRecipeShots = (shots: readonly PendingPhoto[]) => {
    setRecipeShotsState(shots);
    setRecipe(null);
  };
  const [state, dispatch] = useReducer(editorReducer, undefined, () => initialState());
  const [lookup, setLookup] = useState<Lookup>(EMPTY_LOOKUP);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const base = useRef<Meal | null>(null);
  // A day passed in (logging on an earlier day shown on Today) is used as is; otherwise the meal counts toward the day
  // it is logged on. Either can be moved a day, as on a saved meal.
  const { day: dayParam } = useLocalSearchParams<{ day?: string }>();
  const [day, setDay] = useState<LocalDay | null>(null);
  const [today, setToday] = useState<LocalDay | null>(null);
  const started = useRef(false);

  const onFoodPicked = (food: Food) =>
    setLookup((l) => ({ foods: new Map(l.foods).set(food.id, food), recipes: l.recipes }));
  const onRecipe = (r: Recipe) => setLookup((l) => ({ foods: l.foods, recipes: new Map(l.recipes).set(r.id, r) }));
  const products = useProducts(dispatch, onFoodPicked);
  const loadProducts = products.load;
  const recognize = useRecognize();
  const readRecipe = useReadRecipe();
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
      setToday(today);
      const items = suggestion.items;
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
    const link = recipeUrl.trim();
    const hasRecipe = link !== '' || recipeShots.length > 0;
    if (!photos[0] && !words && !hasRecipe) return setPhase({ name: 'compose' });
    setPhase({ name: 'loading' });
    try {
      let read = recipe;
      if (!read && hasRecipe) {
        setPhase({ name: 'loading', reading: true });
        read = await readRecipe({ url: link, shots: recipeShots });
        if (!read) {
          // Nothing is estimated from a recipe that could not be read; screenshots are offered instead.
          setRecipeProblem(true);
          return setPhase({ name: 'compose' });
        }
        setRecipe(read);
        setRecipeProblem(false);
        setPhase({ name: 'loading' });
      }
      const source = newSource({ photos, note: words, ...(scanned ? { barcode: scanned.barcode } : {}), ...(read ? { recipe: read } : {}) });
      const suggestion = await recognize(source);
      begin(source, suggestion.items.map((i) => i.item.label));
      await present(suggestion);
    } catch (e) {
      console.warn('Recognition failed:', e); // the message shown is generic; the dev log tells which
      setPhase({ name: 'error', kind: classifyError(e) });
    }
  }, [recognize, readRecipe, begin, note, photos, scanned, present, recipeUrl, recipeShots, recipe]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    clearPendingPhoto();
    clearPendingPackage();
    const product = scanned?.product;
    if (!product) return;
    // A product already known is logged as one helping (its serving, else a piece), ready to adjust. When the package
    // states none, the model is asked once what a helping of this food is, since only it knows a sauce is a spoonful;
    // without a key or a connection the plain calorie rule stands in.
    const build = async () => {
      let sized = product;
      try {
        const apiKey = await secrets.getApiKey();
        if (apiKey) {
          const r = await withEstimatedServing(product, new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId }), currentLocale());
          sized = r.product;
          if (r.modelId && r.usage) data.logUsage([{ purpose: 'estimate', modelId: r.modelId, usage: r.usage, at: Date.now(), mode: 'byok' }]).catch(() => undefined);
        }
      } catch {
        /* the rule below */
      }
      const item = { id: newId(), label: productName(sized), grams: defaultPortion(sized), via: 'manual' as const, loggedAt: Date.now(), ref: { kind: 'food' as const, foodId: sized.id } };
      return { items: [{ item, kind: 'primitive' as const, candidates: [], pack: { product: sized.name, ...(sized.brand ? { brand: sized.brand } : {}), count: 1 }, products: [sized] }], recipes: [] };
    };
    build().then(present).catch(() => setPhase({ name: 'error', kind: 'network' }));
  }, [scanned, present]);

  const renaming = useRenaming(dispatch, (s) => base.current && loadLookup(data, [{ ...base.current, items: s.items.map((i) => i.item) }], s.recipes).then((l) => setLookup((before) => mergeLookup(before, l))));
  // A new meal is unsaved from the first photo, word, link or screenshot.
  const guard = useDiscardGuard(phase.name !== 'compose' || photos.length > 0 || note.trim() !== '' || recipeUrl.trim() !== '' || recipeShots.length > 0);

  const store = async (typed: boolean) => {
    if (!base.current) return;
    setSaving(true);
    setSaveError(false);
    try {
      const mealDay = day ?? base.current.day;
      const keep = rec.toKeep(typed);
      const built = withWords(buildMeal({ ...base.current, day: mealDay }, state, Date.now(), t('item.name')), keep);
      // Logged for a day that had passed: what is logged now was eaten then, so it counts as filled in afterwards.
      const meal = today && mealDay < today ? { ...built, items: built.items.map((i) => (i.via === 'live' ? { ...i, via: 'recall' as const } : i)) } : built;
      const recipes: Recipe[] = referencedRecipes(state, lookup.recipes);
      await data.saveMeal(meal, recipes, await withAllNutrients(data, secrets, products.toSave(state, lookup.recipes)));
      data.rememberChoices(linkChoicesOf(state), currentLocale()).catch(() => undefined);
      if (keep) await keepSource(meal.id, keep).catch(() => undefined);
      guard.leave();
      router.replace('/');
    } catch (e) {
      console.warn("Saving the meal failed:", e);
      setSaveError(true);
      setSaving(false);
    }
  };
  // Save's prompt for a changed text: Update recognizes the meal again and then saves it.
  const updateThenSave = useUpdateThenSave(rec, (typed) => void store(typed));
  const save = () => {
    if (rec.busy || renaming.busy) return;
    // A changed text the meal was not updated from is never dropped without a word.
    if (rec.pending) {
      return Alert.alert(t('save.pending.title'), t('save.pending.body'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('save.pending.without'), onPress: () => void store(false) },
        { text: t('rerecognize.button'), onPress: updateThenSave },
      ]);
    }
    void store(true);
  };

  const pad = { padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl };

  if (phase.name === 'compose') {
    return (
      <ScrollView contentContainerStyle={pad} keyboardShouldPersistTaps="handled">
        {isLocalDay(dayParam) ? (
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{t('recall.forDay', { date: formatDay(dayParam) })}</Text>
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
        <Field
          label={t('compose.recipe.label')}
          value={recipeUrl}
          onChangeText={setRecipeUrl}
          placeholder={t('compose.recipe.placeholder')}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        {recipeProblem ? <Text style={{ color: c.danger }}>{t(recipeUrl.trim() ? 'compose.recipe.problem.link' : 'compose.recipe.problem.shots')}</Text> : null}
        {recipeProblem || recipeShots.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            {recipeProblem ? <Text style={{ color: c.muted }}>{t('compose.recipe.shots.hint')}</Text> : null}
            <PhotoStrip photos={recipeShots} onChange={setRecipeShots} max={MAX_RECIPE_SHOTS} sources={['library']} />
          </View>
        ) : null}
        <Button title={t('compose.estimate')} disabled={photos.length === 0 && note.trim() === '' && recipeUrl.trim() === '' && recipeShots.length === 0} onPress={() => void analyze()} />
      </ScrollView>
    );
  }

  if (phase.name === 'loading') {
    return (
      <View style={[styles.center, { gap: spacing.lg }]}>
        {photos[0] ? <PhotoThumb photo={photos[0]} height={180} /> : null}
        <ActivityIndicator color={c.primary} />
        <Text style={{ color: c.text, fontSize: 16 }}>{t(phase.reading ? 'compose.recipe.reading' : photos.length ? 'capture.analyzing' : 'recall.analyzing')}</Text>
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
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ ...pad, paddingBottom: spacing.xl }} keyboardShouldPersistTaps="handled">
      {phase.recognisedNothing && state.items.length === 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{t('review.noFood.title')}</Text>
          <Text style={{ color: c.muted }}>{t('review.noFood.hint')}</Text>
        </View>
      ) : null}
      {day && today ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{t('meal.day', { date: formatDay(day) })}</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button title={t('meal.day.earlier')} variant="secondary" style={{ flex: 1 }} onPress={() => setDay(addDays(day, -1))} />
            <Button title={t('meal.day.later')} variant="secondary" style={{ flex: 1 }} disabled={day >= today} onPress={() => setDay(stepDay(day, 1, today))} />
          </View>
        </View>
      ) : null}
      <RecognitionPanel rec={rec} />
      <View pointerEvents={rec.busy ? 'none' : 'auto'} style={{ opacity: rec.busy ? 0.5 : 1 }}>
      <MealEditor state={state} dispatch={dispatch} lookup={lookup} foods={data.foods} newId={newId} onFoodPicked={onFoodPicked} onRecipe={onRecipe} products={products.tools} onRename={renaming.rename} relinking={renaming.pending} />
      </View>
    </ScrollView>
    <SaveBar kcal={mealKcal(state, lookup)} title={t('meal.save')} busy={saving} disabled={state.items.length === 0 || rec.busy} onPress={save} error={saveError ? t('meal.saveFailed') : undefined} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
});
