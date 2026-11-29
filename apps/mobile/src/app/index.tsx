import { useCallback, useRef, useState } from 'react';
import { Alert, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { getLocales } from 'expo-localization';
import { loadCarbStyle, shownCarbs, type CarbStyle } from '../features/carbs';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, type LocalDay } from '@scc/core';
import { useData, useSecrets } from '../data';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Check } from '../components/Check';
import { DayNav } from '../components/DayNav';
import { BaselineCard, SetupCard, TargetCard } from '../components/PlanCards';
import { radius, spacing, useTheme } from '../components/theme';
import { formatDate, formatDay, formatNumber } from '../i18n';
import { capturePhoto } from '../features/capture';
import { stepDay } from '../features/days';
import { loadHome, mealsOfDay, type HomeData } from '../features/plan';
import { dayTotals, mealTotals } from '../features/totals';

const fmt0 = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });

export default function Today() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const insets = useSafeAreaInsets();
  const [home, setHome] = useState<HomeData | null>(null);
  /** The day being browsed; null means today (which can change at the day switch time). */
  const [viewed, setViewed] = useState<LocalDay | null>(null);
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [carbStyle, setCarbStyle] = useState<CarbStyle>('available');
  const alive = useRef(true);

  const load = useCallback(async () => {
    const [h, key, carbs] = await Promise.all([loadHome(data, Date.now()), secrets.getApiKey(), loadCarbStyle(data, getLocales().map((l) => l.regionCode))]);
    if (!alive.current) return;
    setHome(h);
    setCarbStyle(carbs);
    setHasKey(!!key);
  }, [data, secrets]);

  // Loaded once per focus, and again after an action that changes what is stored.
  useFocusEffect(
    useCallback(() => {
      alive.current = true;
      load().catch(() => undefined);
      // Returning to the app does not refocus the screen, and the day may have switched meanwhile.
      const sub = AppState.addEventListener('change', (s) => {
        if (s === 'active') load().catch(() => undefined);
      });
      return () => {
        sub.remove();
        alive.current = false;
      };
    }, [load]),
  );

  const today = home?.today;
  const day = viewed ?? today;
  const isToday = day !== undefined && day === today;

  const capture = async (source: 'camera' | 'library') => {
    setBusy(true);
    try {
      const result = await capturePhoto(source);
      if (result === 'ok') router.push({ pathname: '/review', params: isToday || !day ? {} : { day } });
      else if (result === 'denied') Alert.alert(t('capture.permissionDenied'), undefined, [{ text: t('common.cancel') }, { text: t('settings.open'), onPress: () => void Linking.openSettings() }]);
      else if (result === 'failed') Alert.alert(t('capture.failed'));
    } finally {
      setBusy(false);
    }
  };

  const scan = () => router.push({ pathname: '/scan', params: isToday || !day ? {} : { day } });

  const write = () => router.push({ pathname: '/review', params: isToday || !day ? {} : { day } });

  const setComplete = async (target: LocalDay, complete: boolean) => {
    await data.setDayComplete(target, complete);
    await load();
  };
  const fillGaps = (target: LocalDay) => router.push({ pathname: '/review', params: { day: target } });

  if (!home || !today || !day) return <ScrollView contentContainerStyle={{ padding: spacing.lg }} />;

  const meals = mealsOfDay(home.meals, day);
  const totals = dayTotals(meals, home.lookup);
  const yesterday = addDays(today, -1);
  const askYesterday = isToday && yesterday >= home.firstDay && !home.completed.has(yesterday);
  const { result, weekProgress } = home;

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
      <DayNav
        title={formatDay(day)}
        subtitle={isToday ? t('today.isToday') : undefined}
        prevLabel={t('today.prevDay')}
        nextLabel={t('today.nextDay')}
        canPrev={day > home.browseFrom}
        canNext={!isToday}
        onPrev={() => setViewed(stepDay(day, -1, today))}
        onNext={() => setViewed(day >= addDays(today, -1) ? null : stepDay(day, 1, today))}
      />

      {isToday ? (
        result.ready ? (
          result.plan.baseline.active ? (
            <BaselineCard plan={result.plan} />
          ) : (
            <TargetCard plan={result.plan} />
          )
        ) : (
          <SetupCard missing={result.missing} />
        )
      ) : null}

      <Card>
        <Text style={[styles.big, { color: c.text }]}>{t('meal.total', { kcal: fmt0(totals.kcal) })}</Text>
        <View style={styles.macros}>
          {(
            [
              ['macro.protein', totals.protein],
              ['macro.fat', totals.fat],
              [carbStyle === 'total' ? 'macro.carbs.total' : 'macro.carbs', shownCarbs(totals, carbStyle)],
              // Shown only on days with some: most days have none, and a zero would be noise.
              ...(totals.alcohol >= 0.5 ? ([['macro.alcohol', totals.alcohol]] as const) : []),
            ] as const
          ).map(([key, v]) => (
            <View key={key} style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '600' }}>{t('unit.grams', { value: fmt0(v) })}</Text>
              <Text style={{ color: c.muted }}>{t(key)}</Text>
            </View>
          ))}
        </View>
      </Card>

      {hasKey === false ? (
        <Card>
          <Text style={{ color: c.text, fontSize: 16 }}>{t('today.noKey')}</Text>
          <Button title={t('settings.open')} onPress={() => router.push('/settings')} />
        </Card>
      ) : hasKey ? (
        <View style={{ gap: spacing.sm }}>
          <Button title={t('capture.button')} busy={busy} onPress={() => void capture('camera')} />
          <Button title={t('capture.choose')} variant="secondary" disabled={busy} onPress={() => void capture('library')} />
          <Button title={t('scan.button')} variant="secondary" disabled={busy} onPress={scan} />
          <Button title={t('capture.write')} variant="secondary" disabled={busy} onPress={write} />
        </View>
      ) : null}
      {hasKey === false ? <Button title={t('scan.button')} variant="secondary" onPress={scan} /> : null}

      {askYesterday ? (
        <Card>
          <Text style={[styles.heading, { color: c.text }]}>{t('day.yesterday.title')}</Text>
          <Text style={{ color: c.muted }}>{t('day.yesterday.body', { date: formatDay(yesterday) })}</Text>
          <Button title={t('day.yesterday.tick')} variant="secondary" onPress={() => void setComplete(yesterday, true)} />
          <Button title={t('day.missing')} variant="ghost" onPress={() => fillGaps(yesterday)} />
        </Card>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Text style={[styles.heading, { color: c.text }]}>{t(isToday ? 'today.meals' : 'day.meals')}</Text>
        {meals.length === 0 ? <Text style={{ color: c.muted }}>{t(isToday ? 'today.empty' : 'day.empty')}</Text> : null}
        {meals.map((m) => {
          const mt = mealTotals(m, home.lookup);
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
              <Text style={{ color: c.text, fontWeight: '700' }}>{t('kcal.value', { kcal: fmt0(mt.kcal) })}</Text>
            </Pressable>
          );
        })}
      </View>

      <Card>
        <Check label={t('day.complete.label')} checked={home.completed.has(day)} onChange={(v) => void setComplete(day, v)} />
        <Text style={{ color: c.muted }}>{t('day.complete.hint')}</Text>
        <Button title={t('day.missing')} variant="secondary" onPress={() => fillGaps(day)} />
        {weekProgress.total > 0 ? <Text style={{ color: c.muted }}>{t('day.progress', { done: weekProgress.done, total: weekProgress.total })}</Text> : null}
      </Card>

      <Button title={t('weight.log')} variant="ghost" onPress={() => router.push('/weight')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  big: { fontSize: 40, fontWeight: '800' },
  macros: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  heading: { fontSize: 18, fontWeight: '700' },
  meal: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radius, padding: spacing.md, minHeight: 56 },
});
