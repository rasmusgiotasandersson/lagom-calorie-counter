import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIN_COMPLETE_DAYS, addDays, type LocalDay, type MeasureResult } from '@scc/core';
import { useData, useSecrets } from '../../data';
import { completeStoredProducts } from '../../features/complete-products';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DayNav } from '../../components/DayNav';
import { spacing, useTheme } from '../../components/theme';
import { formatDay, formatNumber } from '../../i18n';
import { isLocalDay } from '../../features/days';
import { isRetryable } from '../../features/errors';
import { loadHome, type HomeData } from '../../features/plan';
import { endedWeeks, savedTargetOfWeek, summaryFor } from '../../features/week-review';
import { useWeekAdvice } from '../../features/use-week-advice';

const fmt0 = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
/** Grams get a decimal when small (salt, 5.8 g), none when large (fibre, 25 g). */
const fmtAmount = (n: number) => formatNumber(n, { maximumFractionDigits: n < 10 ? 1 : 0 });
const fmtSigned = (n: number) => formatNumber(n, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });

const GROUPS = ['energy', 'fat', 'vitamin', 'mineral'] as const;

/** Vitamins and minerals in mg or µg: whole numbers from 100 up, otherwise two significant digits (0.65, 1.2, 12). */
const fmtSmall = (n: number) => formatNumber(n, n >= 100 ? { maximumFractionDigits: 0 } : { maximumSignificantDigits: 2 });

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

  // Loaded once per focus: a meal edited from here on would change the week. Products the label left nutrients out of
  // are completed first (once each, kept), so the week is judged on every nutrient and the advice is asked for once.
  useFocusEffect(
    useCallback(() => {
      completeStoredProducts(data, secrets)
        .catch(() => undefined)
        .then(() => loadHome(data, Date.now()))
        .then(setHome)
        .catch(() => undefined);
    }, [data, secrets]),
  );

  useEffect(() => {
    if (week === undefined) return;
    let cancelled = false;
    savedTargetOfWeek(data, week)
      .catch(() => undefined)
      .then((target) => {
        if (!cancelled) setSavedTarget({ week, kcal: target });
      });
    return () => {
      cancelled = true;
    };
  }, [data, week]);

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

  const unitKey = { 'E%': 'week.unit.percent', g: 'week.unit.grams', mg: 'week.unit.mg', µg: 'week.unit.ug' } as const;
  const rangeText = (m: MeasureResult): string => {
    const unit = t(unitKey[m.unit]);
    const fmt = m.unit === 'E%' ? fmt0 : m.unit === 'g' ? fmtAmount : fmtSmall;
    if (m.ar !== undefined) {
      if (m.status === 'high' && m.high !== undefined) return t('week.range.limit', { high: fmt(m.high), unit });
      return t('week.range.recommended', { low: fmt(m.low ?? 0), unit });
    }
    if (m.low !== undefined && m.high !== undefined) return t('week.range.between', { low: fmt(m.low), high: fmt(m.high), unit });
    if (m.low !== undefined) return t('week.range.atLeast', { low: fmt(m.low), unit });
    return t(m.unit === 'E%' ? 'week.range.under' : 'week.range.atMost', { high: fmt(m.high ?? 0), unit });
  };
  const valueText = (m: MeasureResult) => {
    if (m.unit === 'E%') return t('week.value.energy', { value: fmt0(m.value) });
    if (m.unit === 'g') return t('week.value.grams', { value: fmtAmount(m.value) });
    return t(m.unit === 'mg' ? 'week.value.mg' : 'week.value.ug', { value: fmtSmall(m.value) });
  };
  const statusText = (m: MeasureResult) => {
    if (m.ar === undefined) return t(`week.status.${m.status === 'under' ? 'low' : m.status}` as const);
    return t({ low: 'week.status.tooLittle', under: 'week.status.under', ok: 'week.status.enough', high: 'week.status.tooMuch' }[m.status] as 'week.status.under');
  };
  const statusColor = (m: MeasureResult) => (m.status === 'ok' ? c.muted : m.status === 'under' ? c.text : c.warn);
  const grouped = GROUPS.map((g) => ({ group: g, measures: summary.measures.filter((m) => m.group === g) })).filter((g) => g.measures.length > 0);
  const hasMicro = grouped.some((g) => g.group === 'vitamin' || g.group === 'mineral');
  // A plain comma list: Hermes does not reliably have Intl.ListFormat.
  const unknownNames = summary.unknown.map((id) => t(`week.measure.${id}` as const)).join(', ');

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
        <Text style={{ color: c.muted }}>{t('week.calories.days', { logged: summary.loggedDays, days: summary.days, complete: summary.completeDays })}</Text>
        {summary.trendChangeKg !== undefined ? <Text style={{ color: c.muted }}>{t('week.calories.trend', { kg: fmtSigned(summary.trendChangeKg) })}</Text> : null}
      </Card>

      <Card>
        <Text style={[styles.heading, { color: c.text }]}>{t('week.nutrients.title')}</Text>
        {summary.measures.length === 0 ? (
          <Text style={{ color: c.muted }}>{t('week.nutrients.need', { count: MIN_COMPLETE_DAYS })}</Text>
        ) : (
          <>
            {grouped.map(({ group, measures }) => (
              <View key={group}>
                <Text style={[styles.subheading, { color: c.muted }]}>{t(`week.group.${group}` as const)}</Text>
                {measures.map((m) => (
                  <View key={m.id} style={[styles.measure, { borderColor: c.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.text, fontWeight: '600' }}>{t(`week.measure.${m.id}` as const)}</Text>
                      <Text style={{ color: c.text }}>{valueText(m)}</Text>
                      <Text style={{ color: c.muted }}>{rangeText(m)}</Text>
                      {m.status === 'high' && m.sources.length > 0 ? (
                        <Text style={{ color: c.muted }}>{t('week.nutrients.mostlyFrom', { foods: m.sources.map((s) => s.name).join(', ') })}</Text>
                      ) : null}
                    </View>
                    <Text style={{ color: statusColor(m), fontWeight: '600' }}>{statusText(m)}</Text>
                  </View>
                ))}
              </View>
            ))}
            {hasMicro ? <Text style={{ color: c.muted }}>{t('week.nutrients.supplements')}</Text> : null}
            {summary.unknown.length > 0 ? <Text style={{ color: c.muted }}>{t('week.nutrients.unknown', { names: unknownNames })}</Text> : null}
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
  subheading: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', marginTop: spacing.sm },
  measure: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  busy: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bullet: { flexDirection: 'row', gap: spacing.sm },
});
