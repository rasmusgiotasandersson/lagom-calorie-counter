import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { LastWeekCard } from '../components/LastWeekCard';
import { WeekSoFarCard } from '../components/WeekSoFarCard';
import { BaselineCard, PastDayCard, SetupCard, TargetCard } from '../components/PlanCards';
import { radius, spacing, useTheme } from '../components/theme';
import { formatDate, formatDay, formatNumber } from '../i18n';
import { localNoon, stepDay } from '../features/days';
import { loadTargets, pastDay, type PastDay } from '../features/history';
import { loadHome, mealsOfDay, type HomeData } from '../features/plan';
import { dayTotals, mealTotals } from '../features/totals';
import { restoreMissingProducts } from '../features/restore-products';
import { productSource } from '../features/use-products';
import { currentLocale } from '../i18n';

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
      load()
        // Then, without holding the screen up: products a meal points at but that are missing, which count as nothing.
        .then(() => restoreMissingProducts(data, productSource, currentLocale()))
        .then(load)
        .catch(() => undefined);
      // Returning to the app does not refocus the screen, and the day may have switched meanwhile.
      const sub = AppState.addEventListener('change', (s) => {
        if (s === 'active') load().catch(() => undefined);
      });
      return () => {
        sub.remove();
        alive.current = false;
      };
    }, [data, load]),
  );

  const today = home?.today;
  const day = viewed ?? today;
  const isToday = day !== undefined && day === today;

  const [past, setPast] = useState<{ readonly of: LocalDay; readonly shown: PastDay } | undefined>(undefined);
  useEffect(() => {
    if (!home || !day || isToday) return;
    let stale = false;
    loadTargets(data, home, day)
      .then((targets) => {
        const shown = pastDay(day, home.today, targets, home.intake, home.firstDay, home.prefs.weekStart);
        if (!stale) setPast(shown ? { of: day, shown } : undefined);
      })
      .catch((e) => console.warn('Loading the earlier day failed:', e));
    return () => {
      stale = true;
    };
  }, [data, home, day, isToday]);

  const scan = () => router.push({ pathname: '/review', params: { scan: '1', ...(isToday || !day ? {} : { day }) } });

  const write = () => router.push({ pathname: '/review', params: isToday || !day ? {} : { day } });

  const setComplete = async (target: LocalDay, complete: boolean) => {
    await data.setDayComplete(target, complete);
    await load();
  };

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

      {!isToday && past?.of === day ? <PastDayCard past={past.shown} dayName={formatDate(localNoon(day), { weekday: 'long' })} {...(result.ready && !result.plan.baseline.active ? { now: result.plan.budget } : {})} /> : null}

      {isToday ? <LastWeekCard home={home} /> : null}
      {isToday ? <WeekSoFarCard home={home} /> : null}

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
        <Button title={t('today.log')} onPress={write} />
      ) : null}
      {hasKey === false ? <Button title={t('scan.button')} variant="secondary" onPress={scan} /> : null}

      {askYesterday ? (
        <Card>
          <Text style={[styles.heading, { color: c.text }]}>{t('day.yesterday.title')}</Text>
          <Text style={{ color: c.muted }}>{t('day.yesterday.body', { date: formatDay(yesterday) })}</Text>
          <Button title={t('day.yesterday.tick')} variant="secondary" onPress={() => void setComplete(yesterday, true)} />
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
                  {m.items.length === 0 ? t('meal.noItems') : (m.items.length > 1 && m.title) || m.items.map((i) => i.label).join(', ')}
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
        {weekProgress.total > 0 ? <Text style={{ color: c.muted }}>{t('day.progress', { done: weekProgress.done, total: weekProgress.total })}</Text> : null}
      </Card>

      <Button title={t('library.title')} variant="ghost" onPress={() => router.push('/library')} />
      <Button title={t('history.open')} variant="ghost" onPress={() => router.push('/history')} />
      <Button title={t('weight.open')} variant="ghost" onPress={() => router.push('/weight')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  big: { fontSize: 40, fontWeight: '800' },
  macros: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  heading: { fontSize: 18, fontWeight: '700' },
  meal: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radius, padding: spacing.md, minHeight: 56 },
});
