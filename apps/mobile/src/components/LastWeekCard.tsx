import { useEffect, useMemo, useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { LocalDay, WeekClose } from '@scc/core';
import { useData } from '../data';
import { formatDay, formatNumber } from '../i18n';
import { closeOfWeek, endedWeeks, savedTargetOfWeek, summaryFor } from '../features/week-review';
import type { HomeData } from '../features/plan';
import { Button } from './Button';
import { Card } from './Card';
import { closeText } from './close-text';
import { useTheme } from './theme';

const fmt0 = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });

/** The most recent finished week in a few lines, with the way to its review. Shown only when the week had anything logged. */
export function LastWeekCard({ home }: { home: HomeData }) {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const ended = useMemo(() => endedWeeks(home.firstDay, home.today, home.prefs.weekStart).slice(-4).reverse(), [home]);
  const week = ended[0];
  const [closes, setCloses] = useState<readonly { week: LocalDay; close: WeekClose }[]>([]);
  const [saved, setSaved] = useState<{ week: string; kcal: number | undefined } | undefined>(undefined);

  useEffect(() => {
    if (week === undefined) return;
    let cancelled = false;
    savedTargetOfWeek(data, week, home)
      .catch(() => undefined)
      .then((target) => {
        if (!cancelled) setSaved({ week, kcal: target });
      });
    return () => {
      cancelled = true;
    };
  }, [data, week, home]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(ended.map(async (w) => ({ week: w, close: await closeOfWeek(data, w, home) })))
      .then((all) => {
        if (!cancelled) setCloses(all.flatMap((x) => (x.close ? [{ week: x.week, close: x.close }] : [])));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data, ended, home]);

  const summary = useMemo(() => (week !== undefined && saved?.week === week ? summaryFor(home, week, saved.kcal) : undefined), [home, week, saved]);
  if (week === undefined || !summary || summary.avgKcal === undefined) return null;

  const last = closes.find((x) => x.week === week)?.close;
  const earlier = closes.filter((x) => x.week !== week);

  return (
    <Card>
      <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{t('lastWeek.title')}</Text>
      <Text style={{ color: c.text }}>
        {summary.target !== undefined ? t('lastWeek.averageTarget', { kcal: fmt0(summary.avgKcal), target: fmt0(summary.target) }) : t('lastWeek.average', { kcal: fmt0(summary.avgKcal) })}
      </Text>
      {last ? <Text style={{ color: c.text, fontWeight: '700' }}>{closeText(t, last)}</Text> : null}
      <Text style={{ color: c.muted }}>{t('lastWeek.complete', { done: summary.completeDays, total: summary.days })}</Text>
      {earlier.length > 0 ? (
        <>
          <Text style={{ color: c.muted }}>{t('close.earlier')}</Text>
          {earlier.map((x) => (
            <Text key={x.week} style={{ color: c.muted }}>
              {t('close.line', { week: formatDay(x.week), outcome: closeText(t, x.close) })}
            </Text>
          ))}
        </>
      ) : null}
      <Button title={t('lastWeek.open')} variant="secondary" onPress={() => router.push({ pathname: '/week/[start]', params: { start: week } })} />
    </Card>
  );
}
