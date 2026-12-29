/**
 * Everything the home screen needs to steer by, from stored records: the calibrated maintenance, this week's target,
 * the budget and today's adapted target. Pure; the app loads the inputs and saves `weekTarget` when it changed and `dayTarget` every day.
 */

import { weeklyBudget, type Budget, type DayIntake } from './budget';
import { calibrate, type Calibration } from './calibration';
import { addDays, daysBetween, weekOf, type DayPrefs, type LocalDay } from './days';
import type { DayTarget, WeekTarget, WeightEntry } from './model';
import { allowedRates, calorieFloor, dailyTarget, maintenanceEstimate, type Profile } from './profile';

/** At least this many days of normal eating before a goal applies, at the next week start (spec: Baseline period). */
export const BASELINE_DAYS = 14;

export interface PlanInput {
  readonly today: LocalDay;
  readonly prefs: DayPrefs;
  readonly profile: Profile | undefined;
  /** kg/week; undefined until chosen. */
  readonly goalRate: number | undefined;
  /** Oldest first. */
  readonly weights: readonly WeightEntry[];
  readonly intake: ReadonlyMap<LocalDay, DayIntake>;
  /** Earliest day with a meal. */
  readonly firstDay: LocalDay | undefined;
  readonly savedWeekTarget: WeekTarget | undefined;
  /** The plain target each earlier day of this week had, as saved on it. */
  readonly savedDayTargets?: ReadonlyMap<LocalDay, number>;
  /** The energy need saved on the week's past days, for the adjustment's floor. */
  readonly savedDayNeeds?: ReadonlyMap<LocalDay, number>;
}

export interface Plan {
  readonly calibration: Calibration;
  readonly estimate: number;
  readonly baseline: { readonly active: boolean; /** 1-based. */ readonly day: number; /** First day with a goal. */ readonly endsOn: LocalDay };
  /** The goal in effect this week: 0 during the baseline, and never one that is not allowed for this person. */
  readonly rate: number;
  readonly atFloor: boolean;
  /** The week's goal, with today's plain target in it. */
  readonly weekTarget: WeekTarget;
  /** The week's goal is new and should be saved. */
  readonly weekTargetChanged: boolean;
  /** Today's plain target, to be saved as the day's own. */
  readonly dayTarget: DayTarget;
  readonly budget: Budget;
}

export type PlanResult = { readonly ready: true; readonly plan: Plan } | { readonly ready: false; readonly missing: readonly ('profile' | 'weight')[] };

export function makePlan(input: PlanInput): PlanResult {
  const { today, prefs, profile, weights, intake } = input;
  const weighed = weights.filter((w) => w.day <= today);
  const missing = [...(profile ? [] : ['profile' as const]), ...(weighed.length ? [] : ['weight' as const])];
  if (!profile || missing.length) return { ready: false, missing };

  const year = Number(today.slice(0, 4));
  const firstDay = input.firstDay !== undefined && input.firstDay < today ? input.firstDay : today;
  // Weigh-ins from long before the logging say nothing about maintenance now; a couple of weeks give the trend a start.
  const recent = weighed.filter((w) => w.day >= addDays(firstDay, -BASELINE_DAYS));
  // The formula is taken at the first weight, so that the prior does not itself follow the weight being explained.
  const startKg = (recent[0] ?? weighed.at(-1)!).kg;
  const estimate = maintenanceEstimate(profile, startKg, year);
  // The formula's own slope: how much maintenance changes with a kilogram of body weight, which calibration lets it follow.
  const perKg = maintenanceEstimate(profile, startKg + 0.5, year) - maintenanceEstimate(profile, startKg - 0.5, year);
  const from = recent[0] !== undefined && recent[0].day < firstDay ? recent[0].day : firstDay;
  const calibration = calibrate({ from, today, intake, weighIns: recent, priorMaintenance: estimate, maintenancePerKg: perKg });

  const day = daysBetween(firstDay, today) + 1;
  const week = weekOf(today, prefs.weekStart);
  const minEnd = addDays(firstDay, BASELINE_DAYS);
  const endWeek = weekOf(minEnd, prefs.weekStart)[0]!;
  const endsOn = endWeek === minEnd ? minEnd : addDays(endWeek, 7);
  const baseline = { active: today < endsOn, day, endsOn };
  const kg = calibration.trend.at(-1)?.kg ?? weighed.at(-1)!.kg;
  const wanted = baseline.active ? 0 : (input.goalRate ?? 0);
  const rate = wanted < 0 ? Math.max(wanted, Math.min(...allowedRates(profile, kg, year))) : wanted;

  const floor = calorieFloor(profile.sex);
  const saved = input.savedWeekTarget;
  // A week keeps its goal, so a changed goal starts with the next week: applied now, it would judge the days already
  // eaten by the new goal and squeeze the rest. During the baseline there is nothing to squeeze, and a corrected
  // profile should show at once. The target in kcal is not kept: it follows the maintenance estimate each day.
  const keep = saved !== undefined && saved.weekStart === week[0] && !baseline.active;
  const weekRate = keep ? saved.rateKgPerWeek : rate;
  const todays = dailyTarget(calibration.maintenance, weekRate, floor);
  const weekTarget: WeekTarget = { weekStart: week[0]!, dailyKcal: todays.kcal, maintenance: calibration.maintenance, rateKgPerWeek: weekRate };

  return {
    ready: true,
    plan: {
      calibration,
      estimate,
      baseline,
      rate: weekRate,
      atFloor: todays.atFloor,
      weekTarget,
      weekTargetChanged: !keep,
      dayTarget: { day: today, dailyKcal: todays.kcal, maintenance: calibration.maintenance },
      budget: weeklyBudget({ week, today, firstDay, intake, target: todays.kcal, floor, need: calibration.maintenance, ...(input.savedDayNeeds ? { dayNeeds: input.savedDayNeeds } : {}), ...(input.savedDayTargets ? { dayTargets: input.savedDayTargets } : {}) }),
    },
  };
}
