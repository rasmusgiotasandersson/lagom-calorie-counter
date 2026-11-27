/**
 * Loading what the home and weight screens steer by, and shaping it for core's makePlan. The shaping is pure
 * (assembleHome) and tested; loadHome only reads from storage and saves the week's target when it changed.
 */

import {
  DEFAULT_DAY_PREFS,
  addDays,
  dayOf,
  makePlan,
  weekOf,
  type DayIntake,
  type DayPrefs,
  type LocalDay,
  type Lookup,
  type Meal,
  type PlanResult,
  type Profile,
  type WeekTarget,
  type WeightEntry,
} from '@scc/core';
import type { AppData } from '../data';
import { loadLookup } from './lookup';
import { dayTotals } from './totals';

export interface RawHome {
  readonly today: LocalDay;
  readonly prefs: DayPrefs;
  readonly profile: Profile | undefined;
  readonly goalRate: number | undefined;
  readonly weights: readonly WeightEntry[];
  /** Every meal from the first day to today. */
  readonly meals: readonly Meal[];
  readonly lookup: Lookup;
  readonly completedDays: readonly LocalDay[];
  readonly firstDay: LocalDay | undefined;
  readonly savedWeekTarget: WeekTarget | undefined;
}

export interface WeekProgress {
  readonly done: number;
  readonly total: number;
}

export interface HomeData {
  readonly today: LocalDay;
  readonly prefs: DayPrefs;
  /** Never after today. */
  readonly firstDay: LocalDay;
  /** The earliest day Today can browse to: a while before the first day, so a meal forgotten then can still be added. */
  readonly browseFrom: LocalDay;
  readonly profile: Profile | undefined;
  readonly goalRate: number | undefined;
  readonly weights: readonly WeightEntry[];
  readonly meals: readonly Meal[];
  readonly lookup: Lookup;
  readonly completed: ReadonlySet<LocalDay>;
  readonly intake: ReadonlyMap<LocalDay, DayIntake>;
  readonly result: PlanResult;
  readonly weekProgress: WeekProgress;
}

/** What each day with meals or a completion mark contributed: the known lower bound of kcal, and whether it is complete. */
export function buildIntake(meals: readonly Meal[], lookup: Lookup, completed: ReadonlySet<LocalDay>): Map<LocalDay, DayIntake> {
  const byDay = new Map<LocalDay, Meal[]>();
  for (const m of meals) byDay.set(m.day, [...(byDay.get(m.day) ?? []), m]);
  const out = new Map<LocalDay, DayIntake>();
  for (const [day, list] of byDay) out.set(day, { kcal: dayTotals(list, lookup).kcal, complete: completed.has(day) });
  for (const day of completed) if (!out.has(day)) out.set(day, { kcal: 0, complete: true });
  return out;
}

/**
 * Complete days out of the days so far in the week, since the first day. Today only counts once ticked, so a morning
 * with nothing yet logged never shows as a miss; a day filled in afterwards counts like any other.
 */
export function weekProgress(week: readonly LocalDay[], firstDay: LocalDay, today: LocalDay, completed: ReadonlySet<LocalDay>): WeekProgress {
  const days = week.filter((d) => d >= firstDay && d <= today && (d < today || completed.has(d)));
  return { done: days.filter((d) => completed.has(d)).length, total: days.length };
}

/** How far back Today browses before the first logged meal. Enough to catch up on missed days, not a calendar. */
export const BROWSE_DAYS = 60;

export const browseFrom = (today: LocalDay, firstDay: LocalDay | undefined): LocalDay => {
  const back = addDays(today, -BROWSE_DAYS);
  return firstDay !== undefined && firstDay < back ? firstDay : back;
};

export function assembleHome(raw: RawHome): HomeData {
  const completed = new Set(raw.completedDays);
  const firstDay = raw.firstDay !== undefined && raw.firstDay < raw.today ? raw.firstDay : raw.today;
  const intake = buildIntake(raw.meals, raw.lookup, completed);
  const result = makePlan({
    today: raw.today,
    prefs: raw.prefs,
    profile: raw.profile,
    goalRate: raw.goalRate,
    weights: raw.weights,
    intake,
    firstDay: raw.firstDay,
    savedWeekTarget: raw.savedWeekTarget,
  });
  return {
    today: raw.today,
    prefs: raw.prefs,
    firstDay,
    browseFrom: browseFrom(raw.today, raw.firstDay),
    profile: raw.profile,
    goalRate: raw.goalRate,
    weights: raw.weights,
    meals: raw.meals,
    lookup: raw.lookup,
    completed,
    intake,
    result,
    weekProgress: weekProgress(weekOf(raw.today, raw.prefs.weekStart), firstDay, raw.today, completed),
  };
}

/** Read everything once, build the plan, and save the week's target if it changed. */
export async function loadHome(data: AppData, now: number): Promise<HomeData> {
  const prefs = (await data.getSetting('dayPrefs')) ?? DEFAULT_DAY_PREFS;
  const today = dayOf(now, prefs.switchMinutes);
  const [first, profile, goalRate, weights, savedWeekTarget] = await Promise.all([
    data.firstDay(),
    data.getSetting('profile'),
    data.getSetting('goalRate'),
    data.weights(),
    data.getWeekTarget(weekOf(today, prefs.weekStart)[0]!),
  ]);
  const from = first !== undefined && first < today ? first : today;
  // No meal is before the first day, but a day browsed to before it can still be ticked complete.
  const [meals, completedDays] = await Promise.all([data.mealsInDays(from, today), data.completedDays(browseFrom(today, first), today)]);
  const lookup = await loadLookup(data, meals);
  const home = assembleHome({ today, prefs, profile, goalRate, weights, meals, lookup, completedDays: completedDays.map((c) => c.day), firstDay: first, savedWeekTarget });
  if (home.result.ready && home.result.plan.weekTargetChanged) await data.saveWeekTarget(home.result.plan.weekTarget).catch(() => undefined);
  return home;
}

/** The meals counting toward one day, in the order loaded (newest first). */
export const mealsOfDay = (meals: readonly Meal[], day: LocalDay): Meal[] => meals.filter((m) => m.day === day);

export const dayBefore = (day: LocalDay): LocalDay => addDays(day, -1);
