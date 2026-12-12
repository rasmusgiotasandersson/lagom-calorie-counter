/**
 * The weekly budget and today's adapted target (spec: Weekly budget).
 *
 * The plain daily target is fixed for the week, so the goal does not move while the user steers by it; calibration
 * moves it from one week to the next.
 */

import type { LocalDay } from './days';

export interface DayIntake {
  /** Logged so far; a lower bound unless the day is complete. */
  readonly kcal: number;
  readonly complete: boolean;
}

export interface BudgetInput {
  /** The seven days of the week, in order. */
  readonly week: readonly LocalDay[];
  readonly today: LocalDay;
  /** First day the app was used; earlier days of the week are outside the budget. */
  readonly firstDay: LocalDay;
  readonly intake: ReadonlyMap<LocalDay, DayIntake>;
  /** Plain daily target for the week. */
  readonly target: number;
  readonly floor: number;
}

export interface Budget {
  readonly weekBudget: number;
  readonly weekEaten: number;
  readonly todayTarget: number;
  readonly todayEaten: number;
  /** Days after today. */
  readonly daysLeft: number;
  /**
   * What the days after today get each, if today ends at its target or at what is logged, whichever is more: counting
   * today as ending at what is logged would promise the later days what today has not yet eaten. Undefined on the
   * last day.
   */
  readonly perDayAfterToday?: number;
  /** Even at the floor for the remaining days, the week ends over budget. */
  readonly overBudget: boolean;
  /**
   * Average logged per day over this week's days before today that have anything logged; undefined when there are none.
   * Days with nothing logged are left out, since they are almost always forgotten rather than fasted.
   */
  readonly averageSoFar?: number;
}

/** Today's target may rise at most this far above the plain target (provisional, spec: Open questions). */
export const MAX_RISE = 1.3;

/**
 * A past day that is not complete counts as at least the plain target when adapting: otherwise a day with nothing
 * logged would look like a fast and raise every later target.
 */
export function weeklyBudget(input: BudgetInput): Budget {
  const { week, today, intake, target, floor } = input;
  const days = week.filter((d) => d >= input.firstDay);
  const of = (d: LocalDay): DayIntake => intake.get(d) ?? { kcal: 0, complete: false };
  const past = days.filter((d) => d < today);
  const after = days.filter((d) => d > today).length;
  const weekBudget = target * days.length;
  const counted = past.reduce((a, d) => a + (of(d).complete ? of(d).kcal : Math.max(of(d).kcal, target)), 0);
  const todayEaten = of(today).kcal;
  const clamp = (x: number) => Math.min(Math.max(x, floor), Math.max(floor, target * MAX_RISE));
  const todayTarget = clamp((weekBudget - counted) / (after + 1));
  const logged = past.map((d) => of(d).kcal).filter((k) => k > 0);
  return {
    weekBudget,
    weekEaten: past.reduce((a, d) => a + of(d).kcal, 0) + todayEaten,
    todayTarget,
    todayEaten,
    daysLeft: after,
    ...(after > 0 ? { perDayAfterToday: clamp((weekBudget - counted - Math.max(todayEaten, todayTarget)) / after) } : {}),
    overBudget: counted + todayEaten + after * floor > weekBudget,
    ...(logged.length ? { averageSoFar: logged.reduce((a, k) => a + k, 0) / logged.length } : {}),
  };
}
