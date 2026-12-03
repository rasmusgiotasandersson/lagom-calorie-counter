/**
 * The week in review (spec: Week in review): what a finished week's logging says about how the user ate, against the
 * Nordic Nutrition Recommendations 2023 (NNR2023). Code works out the numbers; a model, given them and the week's foods,
 * writes the advice, since judging a food list (how much of it was vegetables, whole grain, processed meat) is a
 * judgement of meaning.
 *
 * Nutrients are averaged over complete days only: a day with only part of its food logged would make every nutrient look
 * low. Calories are averaged over every day with anything logged, as on the home screen.
 */

import { addDays, type LocalDay } from './days';
import type { Locale, Meal } from './model';
import type { TokenUsage } from './ports';
import { resolveItem, resolveMeal, type Lookup } from './resolve';
import type { NutrientId } from './nutrients';
import type { FormulaSex } from './profile';

/** Fewer complete days than this and the nutrient averages say too little to judge by. */
export const MIN_COMPLETE_DAYS = 3;
/** A nutrient is shown only when foods with a known value for it make up at least this share of the energy. */
const MIN_COVERAGE = 0.8;
const KJ_PER_KCAL = 4.184;
/** Foods sent to the model, largest share of energy first. */
const MAX_FOODS = 40;

export type ReviewMeasure = 'protein' | 'fat' | 'satFat' | 'carbs' | 'freeSugars' | 'fibre' | 'salt';

/** One measure against its recommendation. `share` measures are percent of energy (E%); the others grams a day. */
export interface MeasureResult {
  readonly id: ReviewMeasure;
  readonly value: number;
  readonly unit: 'E%' | 'g';
  /** The recommended range; either end may be open. */
  readonly low?: number;
  readonly high?: number;
  readonly status: 'low' | 'ok' | 'high';
}

export interface WeekSummary {
  readonly weekStart: LocalDay;
  /** Days of the week the user was using the app (from the first day on). */
  readonly days: number;
  readonly loggedDays: number;
  readonly completeDays: number;
  /** Over days with anything logged; undefined when none. */
  readonly avgKcal?: number;
  /** The week's plain daily target, when one applied (not during the baseline). */
  readonly target?: number;
  /** Trend weight at the end of the week minus at its start, when the trend covers both. */
  readonly trendChangeKg?: number;
  /** Over complete days; empty with fewer than MIN_COMPLETE_DAYS of them. */
  readonly measures: readonly MeasureResult[];
  /** What was eaten on complete days, by name, largest share of energy first. */
  readonly foods: readonly { readonly name: string; readonly grams: number; readonly kcal: number }[];
}

export interface WeekSummaryInput {
  /** The seven days of the week. */
  readonly week: readonly LocalDay[];
  readonly firstDay: LocalDay;
  readonly meals: readonly Meal[];
  readonly completed: ReadonlySet<LocalDay>;
  readonly lookup: Lookup;
  readonly target?: number;
  readonly trend: readonly { readonly day: LocalDay; readonly kg: number }[];
  readonly sex: FormulaSex;
  readonly ageYears: number;
}

/**
 * NNR2023 for adults (provisional until checked against the report itself, spec: Open questions). Protein 10-20 E%
 * (15-25 E% from 65), fat 25-40 E%, saturated fat under 10 E%, carbohydrate 45-60 E%, free sugars under 10 E%, fibre at
 * least 3 g per MJ, sodium at most 2.3 g a day (5.75 g salt).
 */
function reference(id: ReviewMeasure, ageYears: number, mj: number): { low?: number; high?: number } {
  switch (id) {
    case 'protein':
      return ageYears >= 65 ? { low: 15, high: 25 } : { low: 10, high: 20 };
    case 'fat':
      return { low: 25, high: 40 };
    case 'satFat':
      return { high: 10 };
    case 'carbs':
      return { low: 45, high: 60 };
    case 'freeSugars':
      return { high: 10 };
    case 'fibre':
      return { low: 3 * mj };
    case 'salt':
      return { high: 5.75 };
  }
}

const SOURCES: Record<ReviewMeasure, { nutrient: NutrientId; kcalPerG?: number }> = {
  protein: { nutrient: 'PROT', kcalPerG: 4 },
  fat: { nutrient: 'FAT', kcalPerG: 9 },
  satFat: { nutrient: 'FASAT', kcalPerG: 9 },
  carbs: { nutrient: 'CHO', kcalPerG: 4 },
  freeSugars: { nutrient: 'SUGFR', kcalPerG: 4 },
  fibre: { nutrient: 'FIBT' },
  salt: { nutrient: 'NACL' },
};

export function weekSummary(input: WeekSummaryInput): WeekSummary {
  const days = input.week.filter((d) => d >= input.firstDay);
  const inWeek = input.meals.filter((m) => days.includes(m.day));
  const kcalByDay = new Map<LocalDay, number>();
  const resolved = inWeek.map((m) => ({ meal: m, r: resolveMeal(m, input.lookup) }));
  for (const { meal, r } of resolved) kcalByDay.set(meal.day, (kcalByDay.get(meal.day) ?? 0) + (r.nutrients.ENERC_KCAL ?? 0));
  const logged = [...kcalByDay.values()].filter((k) => k > 0);
  const complete = days.filter((d) => input.completed.has(d));

  // Nutrients over complete days, with how much of the energy each is known for.
  const onComplete = resolved.filter(({ meal }) => input.completed.has(meal.day));
  const totalKcal = onComplete.reduce((a, { r }) => a + (r.nutrients.ENERC_KCAL ?? 0), 0);
  const measures: MeasureResult[] = [];
  if (complete.length >= MIN_COMPLETE_DAYS && totalKcal > 0) {
    const kcalPerDay = totalKcal / complete.length;
    const mj = (kcalPerDay * KJ_PER_KCAL) / 1000;
    for (const id of Object.keys(SOURCES) as ReviewMeasure[]) {
      const { nutrient, kcalPerG } = SOURCES[id];
      // Per item, so that one food without the value does not hide it for a whole meal.
      let grams = 0;
      let knownKcal = 0;
      for (const { meal } of onComplete)
        for (const item of meal.items) {
          const r = resolveItem(item, input.lookup);
          const v = r.nutrients[nutrient];
          if (v === undefined || r.incomplete.has(nutrient)) continue;
          grams += v;
          knownKcal += r.nutrients.ENERC_KCAL ?? 0;
        }
      if (knownKcal < MIN_COVERAGE * totalKcal || knownKcal <= 0) continue;
      // Scaled up to all the energy, as if the foods without a value were like those with one.
      const perDay = (grams * (totalKcal / knownKcal)) / complete.length;
      const value = kcalPerG ? (100 * perDay * kcalPerG) / kcalPerDay : perDay;
      const ref = reference(id, input.ageYears, mj);
      const status = ref.low !== undefined && value < ref.low ? 'low' : ref.high !== undefined && value > ref.high ? 'high' : 'ok';
      measures.push({ id, value, unit: kcalPerG ? 'E%' : 'g', ...ref, status });
    }
  }

  const foods = new Map<string, { name: string; grams: number; kcal: number }>();
  for (const { meal } of onComplete)
    for (const item of meal.items) {
      const kcal = resolveItem(item, input.lookup).nutrients.ENERC_KCAL ?? 0;
      const key = item.label.trim().toLowerCase();
      const f = foods.get(key) ?? { name: item.label.trim(), grams: 0, kcal: 0 };
      foods.set(key, { ...f, grams: f.grams + item.grams, kcal: f.kcal + kcal });
    }

  const start = input.trend.find((t) => t.day === days[0]);
  // The trend is weight at the start of a day, so the week ends at the start of the day after it.
  const end = days.length ? input.trend.find((t) => t.day === addDays(days.at(-1)!, 1)) : undefined;
  return {
    weekStart: input.week[0]!,
    days: days.length,
    loggedDays: logged.length,
    completeDays: complete.length,
    ...(logged.length ? { avgKcal: logged.reduce((a, k) => a + k, 0) / logged.length } : {}),
    ...(input.target !== undefined ? { target: input.target } : {}),
    ...(start && end ? { trendChangeKg: end.kg - start.kg } : {}),
    measures,
    foods: [...foods.values()].sort((a, b) => b.kcal - a.kcal).slice(0, MAX_FOODS),
  };
}

/** The model's advice on a week, in the user's language. */
export interface WeekAdvice {
  readonly wentWell: readonly string[];
  readonly consider: readonly string[];
}

export interface WeekReviewer {
  reviewWeek(request: { readonly summary: WeekSummary; readonly sex: FormulaSex; readonly ageYears: number; readonly locale: Locale }): Promise<{
    readonly advice: WeekAdvice;
    readonly modelId: string;
    readonly usage: TokenUsage;
  }>;
}

/**
 * What the advice was written from, so stored advice is known to be stale once a meal of that week changes. Only what the
 * model sees counts, rounded so that a gram here or there does not ask for new advice.
 */
export function summaryFingerprint(s: WeekSummary): string {
  const text = JSON.stringify([
    s.completeDays,
    s.measures.map((m) => [m.id, Math.round(m.value)]),
    s.foods.map((f) => [f.name, Math.round(f.grams / 10)]),
  ]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
