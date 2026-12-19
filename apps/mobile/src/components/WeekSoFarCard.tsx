import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MIN_COMPLETE_DAYS } from '@scc/core';
import type { HomeData } from '../features/plan';
import { weekToDateFor } from '../features/week-review';
import { Button } from './Button';
import { Card } from './Card';
import { MeasureList } from './MeasureList';
import { radius, spacing, useTheme } from './theme';

/**
 * The current week's nutrients against the recommendations so far, counting every day with anything logged. Shown only
 * with a profile (the recommendations depend on sex and age) and when something is logged this week. The list is
 * collapsed until asked for, to keep the home screen short.
 */
export function WeekSoFarCard({ home }: { home: HomeData }) {
  const { t } = useTranslation();
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const week = useMemo(() => weekToDateFor(home), [home]);
  if (!week || week.loggedDays === 0) return null;

  return (
    <Card>
      <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{t('weekSoFar.title')}</Text>
      <Text style={{ color: c.text }}>{t('weekSoFar.days', { logged: week.loggedDays })}</Text>
      {!week.representative ? (
        <View style={{ borderWidth: 1, borderColor: c.warn, borderRadius: radius, padding: spacing.sm }}>
          <Text style={{ color: c.warn, fontWeight: '600' }}>{t('weekSoFar.notRepresentative', { count: MIN_COMPLETE_DAYS })}</Text>
        </View>
      ) : null}
      {week.completeDays < week.loggedDays ? <Text style={{ color: c.muted }}>{t('weekSoFar.incomplete')}</Text> : null}
      <Button title={t(open ? 'weekSoFar.hide' : 'weekSoFar.show')} variant="secondary" onPress={() => setOpen(!open)} />
      {open ? (
        <>
          <MeasureList measures={week.measures} unknown={week.unknown} />
          {week.measures.length > 0 ? <Text style={{ color: c.muted }}>{t('weekSoFar.averaged', { days: week.loggedDays })}</Text> : null}
        </>
      ) : null}
    </Card>
  );
}
