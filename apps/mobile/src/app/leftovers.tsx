import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { remainingShares, servedGrams, type Meal } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { useData, useSecrets, type UsageEntry } from '../data';
import { Button } from '../components/Button';
import { RecentPhotos } from '../components/RecentPhotos';
import { SaveBar } from '../components/SaveBar';
import { useDiscardGuard } from '../features/use-discard-guard';
import { Card } from '../components/Card';
import { formatShareGrams, ShareControl } from '../components/ShareControl';
import { spacing, useTheme } from '../components/theme';
import { currentLocale } from '../i18n';
import { captureImages } from '../features/capture';
import { classifyError, isRetryable, NoApiKeyError, type SuggestErrorKind } from '../features/errors';
import { applyShares, initialShares, sharesFromRemaining } from '../features/leftovers';
import type { PendingPhoto } from '../features/pending-photo';

/** Leftovers: per-item eaten share, by hand or filled in from a photo of what is left. */
export default function Leftovers() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [meal, setMeal] = useState<Meal | null | undefined>(undefined);
  const [shares, setShares] = useState<Record<string, number>>({});
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<SuggestErrorKind | null>(null);
  const [filled, setFilled] = useState(false);
  const [canRetry, setCanRetry] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  // Kept only until the model call succeeds (for a retry), never stored.
  const photo = useRef<PendingPhoto | null>(null);
  const [dirty, setDirty] = useState(false);
  const guard = useDiscardGuard(dirty);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const m = id ? await data.getMeal(id) : undefined;
      if (cancelled) return;
      if (!m || m.deletedAt !== undefined) return setMeal(null);
      setShares(initialShares(m.items));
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

  const estimate = async () => {
    const image = photo.current;
    if (!image) return;
    setAnalyzing(true);
    setError(null);
    setFilled(false);
    try {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const result = await model.estimateLeftovers({
        image: { base64: image.base64, mimeType: image.mimeType },
        locale: currentLocale(),
        names: meal.items.map((i) => i.label),
      });
      photo.current = null; // the call is done: drop the photo
      setCanRetry(false);
      const entry: UsageEntry = { purpose: 'leftovers', modelId: result.modelId, usage: result.usage, at: Date.now(), mode: 'byok' };
      data.logUsage([entry]).catch(() => undefined);
      setDirty(true);
      setShares(sharesFromRemaining(meal.items, remainingShares(meal.items, result.grams, DEFAULT_MODEL)));
      setFilled(true);
    } catch (e) {
      setError(classifyError(e));
      setCanRetry(true);
    } finally {
      setAnalyzing(false);
    }
  };

  const takePhoto = async (source: 'camera' | 'library') => {
    const r = await captureImages(source);
    if (r.status === 'ok') {
      photo.current = r.images[0]!;
      await estimate();
    } else if (r.status === 'denied') Alert.alert(t('capture.permissionDenied'), undefined, [{ text: t('common.cancel') }, { text: t('settings.open'), onPress: () => void Linking.openSettings() }]);
    else if (r.status === 'failed') Alert.alert(t('capture.failed'));
  };

  const save = async () => {
    setSaving(true);
    setSaveError(false);
    try {
      await data.saveMeal({ ...meal, updatedAt: Date.now(), items: applyShares(meal.items, shares) }, []);
      guard.leave();
      router.back();
    } catch (e) {
      console.warn("Saving leftovers failed:", e);
      setSaveError(true);
      setSaving(false);
    }
  };

  const toSettings = error === 'noKey' || error === 'invalidKey';
  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: c.muted }}>{t('leftovers.intro')}</Text>

      <View style={{ gap: spacing.sm }}>
        {analyzing ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <ActivityIndicator color={c.primary} />
            <Text style={{ color: c.text }}>{t('leftovers.analyzing')}</Text>
          </View>
        ) : (
          <>
            <Button title={t('leftovers.photo')} onPress={() => void takePhoto('camera')} />
            <Button title={t('capture.choose')} variant="secondary" onPress={() => void takePhoto('library')} />
            <RecentPhotos onPick={(p) => { photo.current = p; void estimate(); }} />
          </>
        )}
        {error ? <Text style={{ color: c.danger }}>{t(`error.${error}` as 'error.network')}</Text> : null}
        {error && toSettings ? <Button title={t('settings.open')} variant="secondary" onPress={() => router.push('/settings')} /> : null}
        {error && isRetryable(error) && canRetry ? <Button title={t('review.retry')} variant="secondary" onPress={() => void estimate()} /> : null}
        {filled ? <Text style={{ color: c.muted }}>{t('leftovers.filled')}</Text> : null}
        <Text style={{ color: c.muted }}>{t('leftovers.inedible')}</Text>
      </View>

      {meal.items.map((item) => {
        const served = servedGrams(item);
        const share = shares[item.id] ?? 1;
        return (
          <Card key={item.id} style={{ gap: spacing.md }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{item.label}</Text>
            <Text style={{ color: c.muted }}>
              {t('leftovers.served', { grams: formatShareGrams(served) })} · {t('leftovers.eaten', { grams: formatShareGrams(Math.round(served * share * 10) / 10) })}
            </Text>
            <ShareControl share={share} onChange={(s) => { setDirty(true); setShares((prev) => ({ ...prev, [item.id]: s })); }} />
          </Card>
        );
      })}

    </ScrollView>
    <SaveBar title={t('leftovers.save')} busy={saving} disabled={analyzing} onPress={() => void save()} error={saveError ? t('meal.saveFailed') : undefined} />
    </View>
  );
}
