import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Lookup, Meal } from '@scc/core';
import { useData, useSecrets } from '../data';
import { Button } from '../components/Button';
import { radius, spacing, useTheme } from '../components/theme';
import { formatDate, formatNumber } from '../i18n';
import { capturePhoto } from '../features/capture';
import { loadLookup } from '../features/lookup';
import { dayRange, dayTotals, EMPTY_LOOKUP, mealTotals } from '../features/totals';

const fmt0 = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });

export default function Today() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const insets = useSafeAreaInsets();
  const [meals, setMeals] = useState<Meal[]>([]);
  const [lookup, setLookup] = useState<Lookup>(EMPTY_LOOKUP);
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [today, setToday] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const now = Date.now();
        const { from, to } = dayRange(now);
        const [todays, key] = await Promise.all([data.mealsBetween(from, to), secrets.getApiKey()]);
        const l = await loadLookup(data, todays);
        if (cancelled) return;
        setToday(now);
        setMeals(todays);
        setLookup(l);
        setHasKey(!!key);
      })().catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, [data, secrets]),
  );

  const capture = async (source: 'camera' | 'library') => {
    setBusy(true);
    try {
      const result = await capturePhoto(source);
      if (result === 'ok') router.push('/review');
      else if (result === 'denied') Alert.alert(t('capture.permissionDenied'), undefined, [{ text: t('common.cancel') }, { text: t('settings.open'), onPress: () => void Linking.openSettings() }]);
      else if (result === 'failed') Alert.alert(t('capture.failed'));
    } finally {
      setBusy(false);
    }
  };

  const totals = dayTotals(meals, lookup);

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text style={{ color: c.muted }}>{today ? formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' }) : ' '}</Text>
        <Text style={[styles.big, { color: c.text }]}>{t(totals.incomplete ? 'kcal.atLeast' : 'meal.total', { kcal: fmt0(totals.kcal) })}</Text>
        <View style={styles.macros}>
          {(
            [
              ['macro.protein', totals.protein],
              ['macro.fat', totals.fat],
              ['macro.carbs', totals.carbs],
            ] as const
          ).map(([key, v]) => (
            <View key={key} style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '600' }}>{t('unit.grams', { value: fmt0(v) })}</Text>
              <Text style={{ color: c.muted }}>{t(key)}</Text>
            </View>
          ))}
        </View>
      </View>

      {hasKey === false ? (
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={{ color: c.text, fontSize: 16 }}>{t('today.noKey')}</Text>
          <Button title={t('settings.open')} onPress={() => router.push('/settings')} />
        </View>
      ) : hasKey ? (
        <View style={{ gap: spacing.sm }}>
          <Button title={t('capture.button')} busy={busy} onPress={() => void capture('camera')} />
          <Button title={t('capture.choose')} variant="secondary" disabled={busy} onPress={() => void capture('library')} />
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Text style={[styles.heading, { color: c.text }]}>{t('today.meals')}</Text>
        {meals.length === 0 ? <Text style={{ color: c.muted }}>{t('today.empty')}</Text> : null}
        {meals.map((m) => {
          const mt = mealTotals(m, lookup);
          return (
            <Pressable
              key={m.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/meal/[id]', params: { id: m.id } })}
              style={({ pressed }) => [styles.meal, { backgroundColor: c.card, borderColor: c.border }, pressed && { opacity: 0.7 }]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: c.muted }}>{formatDate(m.eatenAt, { timeStyle: 'short' })}</Text>
                <Text style={{ color: c.text }} numberOfLines={2}>
                  {m.items.length === 0 ? t('meal.noItems') : m.items.map((i) => i.label).join(', ')}
                </Text>
              </View>
              <Text style={{ color: c.text, fontWeight: '700' }}>{t(mt.incomplete ? 'kcal.atLeast' : 'kcal.value', { kcal: fmt0(mt.kcal) })}</Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius, padding: spacing.lg, gap: spacing.sm },
  big: { fontSize: 40, fontWeight: '800' },
  macros: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  heading: { fontSize: 18, fontWeight: '700' },
  meal: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radius, padding: spacing.md, minHeight: 56 },
});
