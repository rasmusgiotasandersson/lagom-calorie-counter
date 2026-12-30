import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIN_COMPLETE_DAYS, addDays, type LocalDay, type WeekClose } from '@scc/core';
import { useData, useSecrets } from '../../data';
import { completeStoredProducts } from '../../features/complete-products';
import { correctSalt } from '../../features/correct-salt-with-model';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { closeText } from '../../components/close-text';
import { DayNav } from '../../components/DayNav';
import { MeasureList } from '../../components/MeasureList';
import { spacing, useTheme } from '../../components/theme';
import { formatDay, formatNumber } from '../../i18n';
import { isLocalDay } from '../../features/days';
import { isRetryable } from '../../features/errors';
import { loadHome, type HomeData } from '../../features/plan';
import { endedWeeks, closeOfWeek, savedTargetOfWeek, summaryFor } from '../../features/week-review';
import { useWeekAdvice } from '../../features/use-week-advice';

const fmt0 = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
const fmtSigned = (n: number) => formatNumber(n, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });

export default function WeekScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ start: string }>();
  const [home, setHome] = useState<HomeData | null>(null);
  const [week, setWeek] = useState<LocalDay | undefined>(isLocalDay(params.start) ? params.start : undefined);
  const [savedTarget, setSavedTarget] = useState<{ week: LocalDay; kcal: number | undefined } | undefined>(undefined);
  const [close, setClose] = useState<WeekClose | undefined>(undefined);

  // Loaded once per focus: a meal edited from here on would change the week. Products the label left nutrients out of
  // are completed first (once each, kept), and salt in dishes from before 2026-12-30 is corrected (once), so the week is judged on every nutrient and the advice is asked for once.
  useFocusEffect(
    useCallback(() => {
      correctSalt(data, secrets)
        .then(() => completeStoredProducts(data, secrets))
        .catch(() => undefined)
        .then(() => loadHome(data, Date.now()))
        .then(setHome)
        .catch(() => undefined);
    }, [data, secrets]),
  );

  useEffect(() => {
    if (week === undefined || !home) return;
    let cancelled = false;
    setClose(undefined);
    closeOfWeek(data, week, home)
      .catch(() => undefined)
      .then((x) => {
        if (!cancelled) setClose(x);
      });
    savedTargetOfWeek(data, week, home)
      .catch(() => undefined)
      .then((target) => {
        if (!cancelled) setSavedTarget({ week, kcal: target });
      });
    return () => {
      cancelled = true;
    };
  }, [data, week, home]);

  const weeks = useMemo(() => (home ? endedWeeks(home.firstDay, home.today, home.prefs.weekStart) : []), [home]);
  const summary = useMemo(
    () => (home && week !== undefined && savedTarget?.week === week ? summaryFor(home, week, savedTarget.kcal) : undefined),
    [home, week, savedTarget],
  );
  const profile = home?.profile;
  const who = useMemo(() => (home && profile ? { sex: profile.sex, ageYears: Number(home.today.slice(0, 4)) - profile.birthYear } : undefined), [home, profile]);
  const advice = useWeekAdvice(summary, who);

  if (!home) return <ScrollView contentContainerStyle={{ padding: spacing.lg }} />;
  const container = { padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl };
  if (week === undefined || !weeks.includes(week)) {
    return (
      <ScrollView contentContainerStyle={container}>
        <Text style={{ color: c.muted }}>{t('week.empty')}</Text>
      </ScrollView>
    );
  }

  const index = weeks.indexOf(week);
  const nav = (
    <DayNav
      title={t('week.dates', { from: formatDay(week, { day: 'numeric', month: 'short' }), to: formatDay(addDays(week, 6), { day: 'numeric', month: 'short' }) })}
      prevLabel={t('week.prev')}
      nextLabel={t('week.next')}
      canPrev={index > 0}
      canNext={index < weeks.length - 1}
      onPrev={() => setWeek(weeks[index - 1])}
      onNext={() => setWeek(weeks[index + 1])}
    />
  );
  if (!profile) {
    return (
      <ScrollView contentContainerStyle={container}>
        {nav}
        <Card>
          <Text style={{ color: c.text }}>{t('week.needProfile')}</Text>
          <Button title={t('plan.setup.profileButton')} variant="secondary" onPress={() => router.push('/profile')} />
        </Card>
      </ScrollView>
    );
  }
  if (!summary) return <ScrollView contentContainerStyle={container}>{nav}</ScrollView>;

  const k = advice.error;
  return (
    <ScrollView contentContainerStyle={container}>
      {nav}

      <Card>
        <Text style={[styles.heading, { color: c.text }]}>{t('week.calories.title')}</Text>
        {summary.avgKcal === undefined ? (
          <Text style={{ color: c.muted }}>{t('week.calories.none')}</Text>
        ) : (
          <Text style={{ color: c.text, fontSize: 16 }}>
            {summary.target !== undefined
              ? t('week.calories.averageTarget', { kcal: fmt0(summary.avgKcal), target: fmt0(summary.target) })
              : t('week.calories.average', { kcal: fmt0(summary.avgKcal) })}
          </Text>
        )}
        {close ? <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{closeText(t, close)}</Text> : null}
        {close && close.counted < close.days ? <Text style={{ color: c.muted }}>{t('close.partial', { done: close.counted, total: close.days })}</Text> : null}
        <Text style={{ color: c.muted }}>{t('week.calories.days', { logged: summary.loggedDays, days: summary.days, complete: summary.completeDays })}</Text>
        {summary.trendChangeKg !== undefined ? <Text style={{ color: c.muted }}>{t('week.calories.trend', { kg: fmtSigned(summary.trendChangeKg) })}</Text> : null}
      </Card>

      <Card>
        <Text style={[styles.heading, { color: c.text }]}>{t('week.nutrients.title')}</Text>
        {summary.measures.length === 0 ? (
          <Text style={{ color: c.muted }}>{t('week.nutrients.need', { count: MIN_COMPLETE_DAYS })}</Text>
        ) : (
          <>
            <MeasureList measures={summary.measures} unknown={summary.unknown} />
            <Text style={{ color: c.muted }}>{t('week.nutrients.basis', { days: summary.completeDays })}</Text>
          </>
        )}
      </Card>

      <Card style={{ gap: spacing.md }}>
        <Text style={[styles.heading, { color: c.text }]}>{t('week.advice.title')}</Text>
        {advice.advice ? (
          <>
            {advice.advice.wentWell.length > 0 ? <Bullets title={t('week.advice.wentWell')} items={advice.advice.wentWell} /> : null}
            {advice.advice.consider.length > 0 ? <Bullets title={t('week.advice.consider')} items={advice.advice.consider} /> : null}
            {advice.advice.fixes?.length ? (
              <View style={{ gap: spacing.sm }}>
                <Text style={{ color: c.text, fontWeight: '700' }}>{t('week.advice.fixes')}</Text>
                {advice.advice.fixes.map((f, i) => (
                  <View key={i} style={{ gap: 2 }}>
                    <Text style={{ color: c.muted, fontWeight: '600' }}>{f.nutrients.map((n) => t(`week.measure.${n}` as const)).join(', ')}</Text>
                    <Text style={{ color: c.text }}>{f.text}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
        {advice.stale && !advice.busy ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={{ color: c.muted }}>{t('week.advice.stale')}</Text>
            <Button title={t('week.advice.update')} variant="secondary" onPress={advice.update} />
          </View>
        ) : null}
        {advice.busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color={c.primary} />
            <Text style={{ color: c.muted }}>{t('week.advice.writing')}</Text>
          </View>
        ) : null}
        {k !== null && !advice.busy ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={{ color: c.danger }}>{t(`error.${k}` as 'error.network')}</Text>
            {k === 'noKey' || k === 'invalidKey' ? <Button title={t('settings.open')} variant="secondary" onPress={() => router.push('/settings')} /> : null}
            {isRetryable(k) ? <Button title={t('review.retry')} variant="secondary" onPress={advice.update} /> : null}
          </View>
        ) : null}
        {!advice.advice && !advice.busy && k === null && summary.foods.length === 0 ? <Text style={{ color: c.muted }}>{t('week.advice.needComplete')}</Text> : null}
      </Card>
    </ScrollView>
  );
}

function Bullets({ title, items }: { title: string; items: readonly string[] }) {
  const c = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ color: c.text, fontWeight: '700' }}>{title}</Text>
      {items.map((s, i) => (
        <View key={i} style={styles.bullet}>
          <Text style={{ color: c.muted }}>•</Text>
          <Text style={{ color: c.text, flex: 1 }}>{s}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: '700' },
  busy: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bullet: { flexDirection: 'row', gap: spacing.sm },
});
