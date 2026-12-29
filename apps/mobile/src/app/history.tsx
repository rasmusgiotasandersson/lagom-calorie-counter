import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { calorieFloor, addDays, weekOf, type LocalDay } from '@scc/core';
import { useData } from '../data';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { HistoryChart } from '../components/HistoryChart';
import { spacing, useTheme } from '../components/theme';
import { historyOf, historyStart, steeredTarget, targetFor } from '../features/history';
import { loadHome, type HomeData } from '../features/plan';
import { formatDay, formatNumber } from '../i18n';

const fmt0 = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });

const PERIODS = [
  { days: 14, label: 'history.range.weeks' },
  { days: 30, label: 'history.range.month' },
  { days: 90, label: 'history.range.quarter' },
] as const;
const LONGEST = 90;

interface Loaded {
  readonly home: HomeData;
  readonly targetOf: (day: LocalDay) => number | undefined;
  readonly baseOf: (day: LocalDay) => number | undefined;
  readonly needOf: (day: LocalDay) => number | undefined;
}

export default function HistoryScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const insets = useSafeAreaInsets();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [length, setLength] = useState<number>(PERIODS[0].days);
  /** The day tapped; today until one is. */
  const [picked, setPicked] = useState<LocalDay | null>(null);

  useFocusEffect(
    useCallback(() => {
      let stale = false;
      void (async () => {
        const home = await loadHome(data, Date.now());
        const from = historyStart(home.today, home.firstDay, LONGEST, home.prefs.weekStart);
        const weeks: LocalDay[] = [];
        for (let w = weekOf(from, home.prefs.weekStart)[0]!; w <= home.today; w = addDays(w, 7)) weeks.push(w);
        const [perDay, needs, saved] = await Promise.all([data.dayTargets(weeks[0]!, home.today), data.dayNeeds(weeks[0]!, home.today), Promise.all(weeks.map((w) => data.getWeekTarget(w)))]);
        const perWeek = new Map(saved.flatMap((s) => (s ? [[s.weekStart, s.dailyKcal] as const] : [])));
        const weekNeeds = new Map(saved.flatMap((s) => (s ? [[s.weekStart, s.maintenance] as const] : [])));
        const baselineEndsOn = home.result.ready ? home.result.plan.baseline.endsOn : undefined;
        if (!stale) setLoaded({
            home,
            targetOf: steeredTarget(targetFor(perDay, perWeek, home.prefs.weekStart, baselineEndsOn), perDay, home.intake, home.firstDay, home.prefs.weekStart, home.profile ? calorieFloor(home.profile.sex) : 0, needs),
            baseOf: targetFor(perDay, perWeek, home.prefs.weekStart, baselineEndsOn),
            needOf: targetFor(needs, weekNeeds, home.prefs.weekStart, undefined),
          });
      })().catch((e) => console.warn('Loading the history failed:', e));
      return () => {
        stale = true;
      };
    }, [data]),
  );

  if (!loaded) return <ActivityIndicator style={{ flex: 1 }} color={c.primary} />;
  const { home, targetOf, baseOf, needOf } = loaded;
  const history = historyOf({ today: home.today, firstDay: home.firstDay, length, weekStart: home.prefs.weekStart, intake: home.intake, targetOf, baseOf, needOf });
  const found = history.days.findIndex((d) => d.day === picked);
  const selected = found >= 0 ? found : history.days.length - 1;

  const dayLabel = (i: number) => {
    const d = history.days[i]!;
    const date = formatDay(d.day);
    if (d.kcal === undefined) return t('history.day.none', { date });
    const kcal = fmt0(d.kcal);
    return d.target === undefined ? t('history.day', { date, kcal }) : t('history.day.target', { date, kcal, target: fmt0(d.target) });
  };

  const balanceText = (balance: number) => {
    const rounded = Math.round(balance);
    if (rounded === 0) return t('history.balance.level');
    return t(rounded < 0 ? 'history.balance.under' : 'history.balance.over', { kcal: fmt0(Math.abs(rounded)) });
  };
  const selectedNeed = history.days[selected]!.need;
  const selectedWeek = history.weeks.find((w) => selected >= w.first && selected <= w.last)!;

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {PERIODS.map((p) => (
          <Chip key={p.days} label={t(p.label)} selected={length === p.days} onPress={() => setLength(p.days)} />
        ))}
      </View>
      <Card style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          {history.average !== undefined ? (
            <>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{t('history.average', { kcal: fmt0(history.average) })}</Text>
              <Text style={{ color: c.muted }}>{t('history.average.days', { days: history.completeDays })}</Text>
              {history.balance !== undefined ? (
                <>
                  <Text style={{ color: c.text, fontSize: 18, fontWeight: '700', marginTop: spacing.sm }}>{balanceText(history.balance)}</Text>
                  {history.balanceDays < history.completeDays ? <Text style={{ color: c.muted }}>{t('history.balance.days', { days: history.balanceDays })}</Text> : null}
                </>
              ) : null}
            </>
          ) : (
            <Text style={{ color: c.muted }}>{t('history.average.none')}</Text>
          )}
        </View>
        <View>
          <Text style={{ color: c.text }}>{dayLabel(selected)}</Text>
          {selectedNeed !== undefined ? <Text style={{ color: c.muted }}>{t('history.day.need', { kcal: fmt0(selectedNeed) })}</Text> : null}
          {selectedWeek.average !== undefined && selectedWeek.target !== undefined ? (
            <Text style={{ color: c.muted }}>{t('history.week', { kcal: fmt0(selectedWeek.average), target: fmt0(selectedWeek.target) })}</Text>
          ) : null}
          {found < 0 ? <Text style={{ color: c.muted }}>{t('history.tapHint')}</Text> : null}
        </View>
        <HistoryChart
          history={history}
          selected={selected}
          // Today is what the text shows until a day is tapped, but only a tapped bar is lit: a mark nobody made reads as something wrong with it.
          marked={found >= 0}
          onSelect={(i) => setPicked(history.days[i]!.day)}
          label={t('history.title')}
          dayLabel={dayLabel}
          legend={{ intake: t('history.legend.intake'), incomplete: t('history.legend.incomplete'), target: t('history.legend.target'), need: t('history.legend.need'), average: t('history.legend.week'), weekTarget: t('history.legend.weekTarget') }}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingLeft: 52 }}>
          <Text style={{ color: c.muted, fontSize: 12 }}>{formatDay(history.days[0]!.day)}</Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>{t('today.isToday')}</Text>
        </View>
      </Card>
    </ScrollView>
  );
}
