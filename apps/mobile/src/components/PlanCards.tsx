import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { Budget, Plan } from '@scc/core';
import type { PastDay } from '../features/history';
import { formatDay, formatNumber } from '../i18n';
import { Bar } from './Bar';
import { barParts, type BarPart } from './bar-parts';
import { Button } from './Button';
import { Card } from './Card';
import { spacing, useTheme } from './theme';
import { fmtKg } from './close-text';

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
      <Text style={{ color: c.text }}>{t('baseline.body', { day: plan.baseline.day, date: formatDay(plan.baseline.endsOn) })}</Text>
      {plan.budget.averageSoFar !== undefined ? <Text style={{ color: c.text }}>{t('baseline.average', { kcal: fmt0(plan.budget.averageSoFar) })}</Text> : null}
      <Text style={{ color: c.muted }}>{t('baseline.estimate', { kcal: fmt0(plan.estimate) })}</Text>
    </Card>
  );
}

/** An earlier day against the target it had, and its week by what is known now: how it ended, or where it stands. */
export function PastDayCard({ past, now, dayName }: { past: PastDay; now?: Budget; dayName: string }) {
  const { t } = useTranslation();
  const c = useTheme();
  const week = past.running ? (now ? { eaten: now.weekEaten, target: now.weekBudget, need: now.weekNeed, pace: now.paceKcal, part: past.part } : undefined) : past.closed;
  const over = week ? Math.round(week.eaten) - Math.round(week.target) : 0;
  const overNeed = week?.need !== undefined ? Math.round(week.eaten) - Math.round(week.need) : undefined;
  const bar = (v: { eaten: number; target: number; need?: number | undefined; pace?: number; part?: BarPart }, name?: string) => (
    <Bar
      eaten={v.eaten}
      target={v.target}
      targetName={t('plan.bar.target')}
      {...(v.need !== undefined ? { need: v.need } : {})}
      needName={t('plan.bar.need')}
      {...(v.pace !== undefined ? { pace: v.pace } : {})}
      {...(v.part && name ? { part: { ...v.part, name } } : {})}
      label={t('plan.bar.label', { eaten: fmt0(v.eaten), target: fmt0(v.target), need: fmt0(v.need ?? 0) })}
    />
  );
  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.sm }}>
        <Text style={[styles.big, { color: c.text }]}>{t('plan.today.of', { eaten: fmt0(past.day.eaten), target: fmt0(past.day.target) })}</Text>
        {bar(past.day)}
      </View>
      {week ? (
        <View style={{ gap: spacing.sm, borderTopWidth: 1, borderTopColor: c.border, paddingTop: spacing.md }}>
          <Text style={[styles.heading, { color: c.text }]}>
            {past.closed ? t('plan.past.week', { counted: past.closed.counted, days: past.closed.days }) : t('plan.week.title')}
          </Text>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: '600' }}>{t('plan.week.of', { eaten: fmt0(week.eaten), budget: fmt0(week.target) })}</Text>
          {bar(week, t('plan.bar.chosen', { day: dayName, kcal: fmt0(week.part?.amount ?? 0) }))}
          {/* The week as a whole, in words. The need is said once the week has ended. */}
          <Text style={[styles.figure, { color: c.text }]}>{t(over > 0 ? 'plan.past.over' : 'plan.past.under', { kcal: fmt0(Math.abs(over)) })}</Text>
          {past.closed && overNeed !== undefined ? <Text style={{ color: c.text }}>{t(overNeed > 0 ? 'plan.past.need.over' : 'plan.past.need.under', { kcal: fmt0(Math.abs(overNeed)) })}</Text> : null}
          {past.running && now && Math.round(now.paceKcal) !== Math.round(now.weekBudget) ? (
            <Text style={{ color: c.muted }}>{t(barParts(now.weekEaten, now.weekBudget, now.weekNeed).target === undefined ? 'plan.week.pace' : 'plan.week.paceAmongNamed', { kcal: fmt0(now.paceKcal) })}</Text>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

/** Today against today's target, and the week against its budget. Calm wording, no judging by time of day. */
export function TargetCard({ plan }: { plan: Plan }) {
  const { t } = useTranslation();
  const c = useTheme();
  const b = plan.budget;
  const diff = b.todayTarget - b.todayEaten;
  const left = Math.round(diff);
  // From the rounded figures, so that what is shown adds up.
  const need = Math.round(plan.dayTarget.maintenance);
  const overNeed = Math.round(b.todayEaten) - need;
  const weekOverNeed = b.averageSoFar !== undefined && b.averageNeedSoFar !== undefined ? Math.round(b.averageSoFar) - Math.round(b.averageNeedSoFar) : undefined;
  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.sm }}>
        <Text style={[styles.heading, { color: c.text }]}>{t('plan.today.title')}</Text>
        <Text style={[styles.big, { color: c.text }]}>{t('plan.today.of', { eaten: fmt0(b.todayEaten), target: fmt0(b.todayTarget) })}</Text>
        <Bar
          eaten={b.todayEaten}
          target={b.todayTarget}
          targetName={t('plan.bar.target')}
          need={plan.dayTarget.maintenance}
          needName={t('plan.bar.need')}
          label={t('plan.bar.label', { eaten: fmt0(b.todayEaten), target: fmt0(b.todayTarget), need: fmt0(need) })}
        />
        {/* How the day stands against the goal and against keeping the weight, in ink and words; the bar above shows it in marker yellow and orange, never red (brand). */}
        <Text style={[styles.figure, { color: c.text }]}>
          {left >= 0 ? t('plan.today.left', { kcal: fmt0(left) }) : t('plan.today.over', { kcal: fmt0(-left) })}
        </Text>
        <Text style={[styles.figure, { color: c.text }]}>
          {overNeed === 0 ? t('plan.today.need.level', { need: fmt0(need) }) : t(overNeed < 0 ? 'plan.today.need.under' : 'plan.today.need.over', { kcal: fmt0(Math.abs(overNeed)), need: fmt0(need) })}
        </Text>
        <Text style={{ color: c.muted, fontSize: 12 }}>{t('plan.today.explain')}</Text>
      </View>
      <View style={{ gap: spacing.sm, borderTopWidth: 1, borderTopColor: c.border, paddingTop: spacing.md }}>
        <Text style={[styles.heading, { color: c.text }]}>{t('plan.week.title')}</Text>
        <Text style={{ color: c.text, fontSize: 18, fontWeight: '600' }}>
          {t('plan.week.of', { eaten: fmt0(b.weekEaten), budget: fmt0(b.weekBudget) })}
        </Text>
        <Bar
          eaten={b.weekEaten}
          target={b.weekBudget}
          targetName={t('plan.bar.target')}
          {...(b.weekNeed !== undefined ? { need: b.weekNeed } : {})}
          needName={t('plan.bar.need')}
          pace={b.paceKcal}
          part={{ start: b.weekEaten - b.todayEaten, amount: b.todayEaten, name: t('plan.bar.chosen', { day: t('today.isToday'), kcal: fmt0(b.todayEaten) }) }}
          label={t('plan.bar.labelPace', { eaten: fmt0(b.weekEaten), target: fmt0(b.weekBudget), need: fmt0(b.weekNeed ?? 0), pace: fmt0(b.paceKcal) })}
        />
        <Text style={{ color: c.muted }}>{t(Math.round(b.paceKcal) === Math.round(b.weekBudget) ? 'plan.week.paceEnd' : barParts(b.weekEaten, b.weekBudget, b.weekNeed).target === undefined ? 'plan.week.pace' : 'plan.week.paceAmongNamed', { kcal: fmt0(b.paceKcal) })}</Text>
        {b.averageSoFar !== undefined && b.averageTargetSoFar !== undefined ? <Text style={{ color: c.text }}>{t('plan.week.average', { kcal: fmt0(b.averageSoFar), target: fmt0(b.averageTargetSoFar) })}</Text> : null}
        {weekOverNeed !== undefined ? (
          <Text style={{ color: c.text }}>
            {weekOverNeed === 0 ? t('plan.week.need.level', { need: fmt0(b.averageNeedSoFar!) }) : t(weekOverNeed < 0 ? 'plan.week.need.under' : 'plan.week.need.over', { kcal: fmt0(Math.abs(weekOverNeed)), need: fmt0(b.averageNeedSoFar!) })}
          </Text>
        ) : null}
        {b.perDayAfterToday !== undefined ? <Text style={{ color: c.muted }}>{t('plan.week.perDay', { kcal: fmt0(b.perDayAfterToday) })}</Text> : null}
        {b.endsOverKcal !== undefined ? <Text style={{ color: c.muted }}>{t('plan.week.over', { kcal: fmt0(b.endsOverKcal), kg: fmtKg(b.endsOverKcal) })}</Text> : null}
        {plan.atFloor ? <Text style={{ color: c.muted }}>{t('plan.week.atFloor')}</Text> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: '700' },
  big: { fontSize: 26, fontWeight: '800' },
  figure: { fontSize: 18, fontWeight: '700' },
});
