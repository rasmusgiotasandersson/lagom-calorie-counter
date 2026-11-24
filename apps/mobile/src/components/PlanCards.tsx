import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { Plan } from '@scc/core';
import { formatDay, formatNumber } from '../i18n';
import { Bar } from './Bar';
import { Button } from './Button';
import { Card } from './Card';
import { spacing, useTheme } from './theme';

const fmt0 = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });

/** What is missing before a target can be shown, each with the screen that fixes it. */
export function SetupCard({ missing }: { missing: readonly ('profile' | 'weight')[] }) {
  const { t } = useTranslation();
  const c = useTheme();
  return (
    <Card>
      <Text style={[styles.heading, { color: c.text }]}>{t('plan.setup.title')}</Text>
      {missing.includes('profile') ? (
        <>
          <Text style={{ color: c.text }}>{t('plan.setup.profile')}</Text>
          <Button title={t('plan.setup.profileButton')} variant="secondary" onPress={() => router.push('/profile')} />
        </>
      ) : null}
      {missing.includes('weight') ? (
        <>
          <Text style={{ color: c.text }}>{t('plan.setup.weight')}</Text>
          <Button title={t('weight.log')} variant="secondary" onPress={() => router.push('/weight')} />
        </>
      ) : null}
    </Card>
  );
}

/** The baseline period: no target, only what the formula estimates, for reference. */
export function BaselineCard({ plan }: { plan: Plan }) {
  const { t } = useTranslation();
  const c = useTheme();
  return (
    <Card>
      <Text style={[styles.heading, { color: c.text }]}>{t('baseline.title')}</Text>
      <Text style={{ color: c.text }}>{t('baseline.body', { day: plan.baseline.day, date: formatDay(plan.baseline.endsOn, { weekday: 'short', day: 'numeric', month: 'short' }) })}</Text>
      <Text style={{ color: c.muted }}>{t('baseline.estimate', { kcal: fmt0(plan.estimate) })}</Text>
    </Card>
  );
}

/** Today against today's target, and the week against its budget. Calm wording, no judging by time of day. */
export function TargetCard({ plan, eatenIsMinimum }: { plan: Plan; eatenIsMinimum: boolean }) {
  const { t } = useTranslation();
  const c = useTheme();
  const b = plan.budget;
  const diff = b.todayTarget - b.todayEaten;
  const left = Math.round(diff);
  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.sm }}>
        <Text style={[styles.heading, { color: c.text }]}>{t('plan.today.title')}</Text>
        <Text style={[styles.big, { color: c.text }]}>{t('plan.today.of', { eaten: fmt0(b.todayEaten), target: fmt0(b.todayTarget) })}</Text>
        <Bar value={b.todayTarget > 0 ? b.todayEaten / b.todayTarget : 0} label={t('plan.bar.label', { eaten: fmt0(b.todayEaten), target: fmt0(b.todayTarget) })} />
        <Text style={{ color: c.muted }}>
          {left >= 0 ? t(eatenIsMinimum ? 'plan.today.leftAtMost' : 'plan.today.left', { kcal: fmt0(left) }) : t('plan.today.over', { kcal: fmt0(-left) })}
        </Text>
      </View>
      <View style={{ gap: spacing.sm, borderTopWidth: 1, borderTopColor: c.border, paddingTop: spacing.md }}>
        <Text style={[styles.heading, { color: c.text }]}>{t('plan.week.title')}</Text>
        <Text style={{ color: c.text, fontSize: 18, fontWeight: '600' }}>
          {t(b.weekIsMinimum ? 'plan.week.ofAtLeast' : 'plan.week.of', { eaten: fmt0(b.weekEaten), budget: fmt0(b.weekBudget) })}
        </Text>
        <Bar value={b.weekBudget > 0 ? b.weekEaten / b.weekBudget : 0} label={t('plan.bar.label', { eaten: fmt0(b.weekEaten), target: fmt0(b.weekBudget) })} />
        {b.perDayAfterToday !== undefined ? <Text style={{ color: c.muted }}>{t('plan.week.perDay', { kcal: fmt0(b.perDayAfterToday) })}</Text> : null}
        {b.weekIsMinimum ? <Text style={{ color: c.muted }}>{t('plan.week.minimumNote')}</Text> : null}
        {b.overBudget ? <Text style={{ color: c.muted }}>{t('plan.week.over')}</Text> : null}
        {plan.atFloor ? <Text style={{ color: c.muted }}>{t('plan.week.atFloor')}</Text> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: '700' },
  big: { fontSize: 26, fontWeight: '800' },
});
