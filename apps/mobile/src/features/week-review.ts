/** What the week in review screen and the home card steer by, shaped from the home data. Pure and tested. */

import { addDays, summaryFingerprint, weekOf, weekSummary, type Weekday, type LocalDay, type WeekSummary } from '@scc/core';
import type { HomeData } from './plan';

export { summaryFingerprint };

/**
 * The start days (oldest first) of the weeks that have fully ended, by the day before today, and that include the first
 * day or come after it. The week the user started in counts, with only the days from the first day on.
 */
export function endedWeeks(firstDay: LocalDay, today: LocalDay, weekStart: Weekday): LocalDay[] {
  const out: LocalDay[] = [];
  for (let start = weekOf(firstDay, weekStart)[0]!; addDays(start, 6) < today; start = addDays(start, 7)) out.push(start);
  return out;
}

/**
 * The daily target a week was lived under, from the one saved for it. During the baseline no target applied, so a week
 * that starts before it ends has none, whatever may be saved.
 */
export function targetOfWeek(weekStart: LocalDay, baselineEndsOn: LocalDay | undefined, saved: number | undefined): number | undefined {
  return baselineEndsOn !== undefined && weekStart >= baselineEndsOn ? saved : undefined;
}

/**
 * The week's numbers; undefined without a profile, since the recommendations depend on sex and age. `saved` is the daily
 * target saved for the week, used only when one applied (targetOfWeek).
 */
export function summaryFor(home: HomeData, weekStart: LocalDay, saved: number | undefined): WeekSummary | undefined {
  const profile = home.profile;
  if (!profile) return undefined;
  const plan = home.result.ready ? home.result.plan : undefined;
  const target = targetOfWeek(weekStart, plan?.baseline.endsOn, saved);
  return weekSummary({
    week: weekOf(weekStart, home.prefs.weekStart),
    firstDay: home.firstDay,
    meals: home.meals,
    completed: home.completed,
    lookup: home.lookup,
    ...(target !== undefined ? { target } : {}),
    trend: plan?.calibration.trend ?? [],
    sex: profile.sex,
    ageYears: Number(home.today.slice(0, 4)) - profile.birthYear,
  });
}

/** Whether the model has anything to review: it needs foods from complete days. */
export const hasFoods = (s: WeekSummary): boolean => s.foods.length > 0;
