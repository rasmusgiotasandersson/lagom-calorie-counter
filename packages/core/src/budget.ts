/**
 * The weekly budget and today's adapted target (spec: Weekly budget).
 *
 * Each day has its own plain target, the best estimate of maintenance at that day minus the goal's deficit. A past day
 * is measured against the target it had, saved at the time, so a later weigh-in cannot rewrite the past or swing the
 * last days of the week; today's and the coming days' plain target is today's estimate. What past days left over or ate
 * above their own targets is shared by today and the days after it.
 */

import type { AmountSquares } from './calibration';
import type { LocalDay } from './days';

export interface DayIntake {
  /** Logged so far; a lower bound unless the day is complete. */
  readonly kcal: number;
  readonly complete: boolean;
  /**
   * Per source of the amounts, the sum over meals of the kcal from that source in the meal, squared, so calibration can
   * add up the meals' own errors, each at its source's share (`amountSquares`). Taken as one photo-judged meal (kcal²)
   * when absent.
   */
  readonly squares?: AmountSquares;
  /** Carbohydrate logged, g; calibration reads glycogen water from it on complete days. */
  readonly carbsG?: number;
}

export interface BudgetInput {
  /** The seven days of the week, in order. */
  readonly week: readonly LocalDay[];
  readonly today: LocalDay;
  /** First day the app was used; earlier days of the week are outside the budget. */
  readonly firstDay: LocalDay;
  readonly intake: ReadonlyMap<LocalDay, DayIntake>;
  /** Today's plain daily target: the best estimate now, which the days after today are planned at. */
  readonly target: number;
  /**
   * The plain target each past day had, as saved on it. A past day without one (before targets were saved per day) is
   * measured against `target`.
   */
  readonly dayTargets?: ReadonlyMap<LocalDay, number>;
  /** The least a day is ever set to, whoever one is (`calorieFloor`). */
  readonly floor: number;
  /** Today's energy need (maintenance). The adjustment does not lower a day below `ADAPT_FLOOR` of it. */
  readonly need?: number;
  /** The need each past day was estimated at, as saved on it; a day without one is taken at `need`. */
  readonly dayNeeds?: ReadonlyMap<LocalDay, number>;
}

export interface Budget {
  readonly weekBudget: number;
  /**
   * Where the week's intake stands at the end of today if every day up to and including today ends at its plain target:
   * the past days' own targets plus today's plain target. Not today's adjusted target, which moves with what was eaten,
   * so a marker at this point does not chase the intake. It moves by whole days, never by time of day.
   */
  readonly paceKcal: number;
  /** The week's energy need: each past day's own, and today's for today and the days after; undefined without one. */
  readonly weekNeed?: number;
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
  /**
   * How far over budget the week ends even if every remaining day keeps its target: what the floor will not let the
   * days left take back. Undefined while the week can still end on budget.
   */
  readonly endsOverKcal?: number;
  /**
   * Average logged per day over this week's days before today that have anything logged; undefined when there are none.
   * Days with nothing logged are left out, since they are almost always forgotten rather than fasted.
   */
  readonly averageSoFar?: number;
  /** The mean of the adjusted targets of those same days, which the average is compared with. */
  readonly averageTargetSoFar?: number;
  /** The mean energy need of those same days; undefined without a need. */
  readonly averageNeedSoFar?: number;
}

/**
 * The target a day was aimed at: its own saved one, adjusted by what the week's earlier days left over or ate above
 * theirs. This is the only daily target shown or compared with (Rasmus, 2026-12-29); the unadjusted one is never.
 */
export const adjustedTarget = (input: BudgetInput, day: LocalDay): number => {
  const need = input.dayNeeds?.get(day) ?? input.need;
  return weeklyBudget({ ...input, today: day, target: input.dayTargets?.get(day) ?? input.target, ...(need !== undefined ? { need } : {}) }).todayTarget;
};

/**
 * The adjustment lowers a day to this share of the energy need at most (Rasmus, 2026-12-29, on Claude's judgement: a
 * lean day one can still keep; no source gives the figure). A plain target already below it stays as it is.
 */
export const ADAPT_FLOOR = 0.75;

/** Less than this over is rounding, not news. */
const OVER_NOTICE_KCAL = 50;

export interface WeekClose {
  /** Logged minus the days' plain targets, over the complete days: positive is over budget. */
  readonly overKcal: number;
  /** Complete days counted, of the days of the week the app was in use. */
  readonly counted: number;
  readonly days: number;
}

/** How a finished week ended against its budget; undefined when no complete day had a target. */
export function weekClose(week: readonly LocalDay[], firstDay: LocalDay, intake: ReadonlyMap<LocalDay, DayIntake>, targetOf: (day: LocalDay) => number | undefined): WeekClose | undefined {
  const days = week.filter((d) => d >= firstDay);
  const counted = days.flatMap((d) => {
    const day = intake.get(d);
    const target = targetOf(d);
    return day?.complete && target !== undefined ? [day.kcal - target] : [];
  });
  return counted.length ? { overKcal: counted.reduce((a, x) => a + x, 0), counted: counted.length, days: days.length } : undefined;
}

/** Today's target may rise at most this far above the plain target (provisional, spec: Open questions). */
export const MAX_RISE = 1.3;

/**
 * A past day that is not complete counts as at least its own plain target when adapting: otherwise a day with nothing
 * logged would look like a fast and raise every later target.
 */
export function weeklyBudget(input: BudgetInput): Budget {
  const { week, today, intake, target, floor } = input;
  const days = week.filter((d) => d >= input.firstDay);
  const of = (d: LocalDay): DayIntake => intake.get(d) ?? { kcal: 0, complete: false };
  const past = days.filter((d) => d < today);
  const after = days.filter((d) => d > today).length;
  const own = (d: LocalDay) => input.dayTargets?.get(d) ?? target;
  // What the past days were given, and what they count as having eaten; the difference is what today and later share.
  const given = past.reduce((a, d) => a + own(d), 0);
  const counted = past.reduce((a, d) => a + (of(d).complete ? of(d).kcal : Math.max(of(d).kcal, own(d))), 0);
  const weekBudget = given + target * (after + 1);
  const todayEaten = of(today).kcal;
  const low = Math.max(floor, Math.min(target, ADAPT_FLOOR * (input.need ?? 0)));
  const clamp = (x: number) => Math.min(Math.max(x, low), Math.max(low, target * MAX_RISE));
  const todayTarget = clamp((weekBudget - counted) / (after + 1));
  const loggedDays = past.filter((d) => of(d).kcal > 0);
  const logged = loggedDays.map((d) => of(d).kcal);
  const perDayAfterToday = after > 0 ? clamp((weekBudget - counted - Math.max(todayEaten, todayTarget)) / after) : undefined;
  const endsOver = counted + Math.max(todayEaten, todayTarget) + after * (perDayAfterToday ?? 0) - weekBudget;
  return {
    weekBudget,
    paceKcal: given + target,
    ...(input.need !== undefined ? { weekNeed: past.reduce((a, d) => a + (input.dayNeeds?.get(d) ?? input.need!), 0) + input.need * (after + 1) } : {}),
    weekEaten: past.reduce((a, d) => a + of(d).kcal, 0) + todayEaten,
    todayTarget,
    todayEaten,
    daysLeft: after,
    ...(perDayAfterToday !== undefined ? { perDayAfterToday } : {}),
    ...(endsOver > OVER_NOTICE_KCAL ? { endsOverKcal: endsOver } : {}),
    ...(logged.length
      ? {
          averageSoFar: logged.reduce((a, k) => a + k, 0) / logged.length,
          averageTargetSoFar: loggedDays.reduce((a, d) => a + adjustedTarget(input, d), 0) / logged.length,
          ...(input.need !== undefined ? { averageNeedSoFar: loggedDays.reduce((a, d) => a + (input.dayNeeds?.get(d) ?? input.need!), 0) / logged.length } : {}),
        }
      : {}),
  };
}
