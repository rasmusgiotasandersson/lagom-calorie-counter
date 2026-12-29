/** Calorie intake day by day, against the target each day was steered by and the energy need of the day. Pure, so it is tested in Node. */

import { addDays, adjustedTarget, weekOf, type DayIntake, type LocalDay } from '@scc/core';

export interface HistoryDay {
  readonly day: LocalDay;
  /** Undefined when nothing was logged and the day is not ticked complete. */
  readonly kcal: number | undefined;
  readonly complete: boolean;
  readonly target: number | undefined;
  /** Maintenance: the calories that would have kept weight stable, as estimated then. */
  readonly need: number | undefined;
}

export interface History {
  readonly days: readonly HistoryDay[];
  /** Mean of the days ticked complete, as calibration counts only those; undefined without one. */
  readonly average: number | undefined;
  readonly completeDays: number;
  /** Mean of intake minus need over the complete days with a known need: below 0 is a deficit. Undefined without one. */
  readonly balance: number | undefined;
  readonly balanceDays: number;
  /** The highest value drawn. */
  readonly max: number;
}

interface Input {
  readonly today: LocalDay;
  readonly firstDay: LocalDay;
  /** How many days the period holds, today included. */
  readonly length: number;
  readonly intake: ReadonlyMap<LocalDay, DayIntake>;
  readonly targetOf: (day: LocalDay) => number | undefined;
  readonly needOf: (day: LocalDay) => number | undefined;
}

export const historyStart = (today: LocalDay, firstDay: LocalDay, length: number): LocalDay => {
  const start = addDays(today, 1 - length);
  return start > firstDay ? start : firstDay;
};

export function historyOf({ today, firstDay, length, intake, targetOf, needOf }: Input): History {
  const days: HistoryDay[] = [];
  for (let day = historyStart(today, firstDay, length); day <= today; day = addDays(day, 1)) {
    const i = intake.get(day);
    days.push({ day, kcal: i?.kcal, complete: i?.complete ?? false, target: targetOf(day), need: needOf(day) });
  }
  const complete = days.filter((d) => d.complete);
  const average = complete.length ? complete.reduce((sum, d) => sum + (d.kcal ?? 0), 0) / complete.length : undefined;
  const balances = complete.flatMap((d) => (d.need === undefined ? [] : [(d.kcal ?? 0) - d.need]));
  const balance = balances.length ? balances.reduce((sum, b) => sum + b, 0) / balances.length : undefined;
  const max = Math.max(0, ...days.flatMap((d) => [d.kcal ?? 0, d.target ?? 0, d.need ?? 0]));
  return { days, average, completeDays: complete.length, balance, balanceDays: balances.length, max };
}

/**
 * A day's target: its own saved one, else the one saved for its week. None before the baseline ends, when no target
 * applied, whatever may be saved (as for the week in review). The need is looked up the same way, with no baseline:
 * it is known during it too.
 */
export const targetFor =
  (perDay: ReadonlyMap<LocalDay, number>, perWeek: ReadonlyMap<LocalDay, number>, weekStart: number, baselineEndsOn: LocalDay | undefined) =>
  (day: LocalDay): number | undefined => {
    const week = weekOf(day, weekStart as Parameters<typeof weekOf>[1])[0]!;
    if (baselineEndsOn !== undefined && week < baselineEndsOn) return undefined;
    return perDay.get(day) ?? perWeek.get(week);
  };

/** The target a day was aimed at, as Today showed it (`adjustedTarget`). Undefined where the day had none. */
export const steeredTarget =
  (targetOf: (day: LocalDay) => number | undefined, saved: ReadonlyMap<LocalDay, number>, intake: ReadonlyMap<LocalDay, DayIntake>, firstDay: LocalDay, weekStart: Parameters<typeof weekOf>[1], floor: number) =>
  (day: LocalDay): number | undefined => {
    const target = targetOf(day);
    return target === undefined ? undefined : adjustedTarget({ week: weekOf(day, weekStart), today: day, firstDay, intake, target, dayTargets: saved, floor }, day);
  };
