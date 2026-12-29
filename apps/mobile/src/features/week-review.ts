/** What the week in review screen and the home card steer by, shaped from the home data. Pure and tested. */

import { adjustedTarget, calorieFloor, weekClose, type WeekClose, addDays, summaryFingerprint, weekOf, weekSummary, weekToDate, type Weekday, type LocalDay, type WeekSummary, type WeekToDate } from '@scc/core';
import type { AppData } from '../data';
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
 * The daily target a week was lived under: the mean of its days' adjusted targets (`adjustedTarget`), where a day
 * without a saved one (before targets were saved per day) starts from the week's first. Undefined when the week has none.
 */
export async function savedTargetOfWeek(data: AppData, weekStart: LocalDay, home: HomeData): Promise<number | undefined> {
  const [week, perDay, needs] = await Promise.all([data.getWeekTarget(weekStart), data.dayTargets(weekStart, addDays(weekStart, 6)), data.dayNeeds(weekStart, addDays(weekStart, 6))]);
  const days = weekOf(weekStart, home.prefs.weekStart).filter((d) => d >= home.firstDay);
  const floor = home.profile ? calorieFloor(home.profile.sex) : 0;
  const values = days.flatMap((day) => {
    const target = perDay.get(day) ?? week?.dailyKcal;
    return target === undefined ? [] : [adjustedTarget({ week: days, today: day, firstDay: home.firstDay, intake: home.intake, target, dayTargets: perDay, floor, dayNeeds: needs, ...(week ? { need: week.maintenance } : {}) }, day)];
  });
  return values.length > 0 ? values.reduce((a, v) => a + v, 0) / values.length : undefined;
}

/** How a finished week ended against its budget (`weekClose`); undefined during the baseline and without targets. */
export async function closeOfWeek(data: AppData, weekStart: LocalDay, home: HomeData): Promise<WeekClose | undefined> {
  const baselineEndsOn = home.result.ready ? home.result.plan.baseline.endsOn : undefined;
  if (targetOfWeek(weekStart, baselineEndsOn, 0) === undefined) return undefined;
  const [week, perDay] = await Promise.all([data.getWeekTarget(weekStart), data.dayTargets(weekStart, addDays(weekStart, 6))]);
  return weekClose(weekOf(weekStart, home.prefs.weekStart), home.firstDay, home.intake, (day) => perDay.get(day) ?? week?.dailyKcal);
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

/**
 * The current week so far (every day with anything logged, complete or not); undefined without a profile, since the
 * recommendations depend on sex and age. No target or trend: the tally is about nutrients only.
 */
export function weekToDateFor(home: HomeData): WeekToDate | undefined {
  const profile = home.profile;
  if (!profile) return undefined;
  return weekToDate({
    week: weekOf(home.today, home.prefs.weekStart),
    firstDay: home.firstDay,
    meals: home.meals,
    completed: home.completed,
    lookup: home.lookup,
    sex: profile.sex,
    ageYears: Number(home.today.slice(0, 4)) - profile.birthYear,
  });
}

/** Whether the model has anything to review: it needs foods from complete days. */
export const hasFoods = (s: WeekSummary): boolean => s.foods.length > 0;
