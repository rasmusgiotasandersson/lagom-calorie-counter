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
import { NUTRIENTS, type NutrientId } from './nutrients';
import type { FormulaSex } from './profile';

/** Fewer complete days than this and the nutrient averages say too little to judge by. */
export const MIN_COMPLETE_DAYS = 3;
/** A nutrient is shown only when foods with a known value for it make up at least this share of the energy. */
const MIN_COVERAGE = 0.8;
const KJ_PER_KCAL = 4.184;
/** Foods sent to the model, largest share of energy first. */
const MAX_FOODS = 40;

export type ReviewMeasure =
  | 'protein' | 'fat' | 'satFat' | 'carbs' | 'freeSugars' | 'fibre' | 'salt'
  | 'mufa' | 'pufa' | 'omega3'
  | 'vitA' | 'vitD' | 'vitE' | 'thiamin' | 'riboflavin' | 'niacin' | 'vitB6' | 'folate' | 'vitB12' | 'vitC'
  | 'calcium' | 'phosphorus' | 'potassium' | 'magnesium' | 'iron' | 'zinc' | 'iodine' | 'selenium';

export type MeasureGroup = 'energy' | 'fat' | 'vitamin' | 'mineral';

/**
 * One measure against its reference. E% is percent of energy; the others are amounts a day. For energy nutrients and
 * fats, low and high bound the recommended range. For vitamins and minerals, low is the recommended intake (RI, or AI
 * where the evidence only allows an adequate intake), ar the average requirement (AR, provisional where NNR derives it
 * from AI), and high the upper intake level (UL).
 */
export interface MeasureResult {
  readonly id: ReviewMeasure;
  readonly group: MeasureGroup;
  readonly value: number;
  readonly unit: 'E%' | 'g' | 'mg' | 'µg';
  readonly low?: number;
  readonly high?: number;
  readonly ar?: number;
  /**
   * low: under the range, or for a vitamin or mineral under AR, where too little is likely. under: between AR and RI,
   * probably enough but below what covers nearly everyone. high: over the range or UL.
   */
  readonly status: 'low' | 'under' | 'ok' | 'high';
  /** The foods that supplied most of it this week, largest first, with their share of the total (0-1). At most three. */
  readonly sources: readonly { readonly name: string; readonly share: number }[];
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
  /** Measures left out because too much of the energy came from foods without a value for them. */
  readonly unknown: readonly ReviewMeasure[];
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

type Ref = { readonly low?: number; readonly high?: number; readonly ar?: number };
type Sexed = readonly [women: number, men: number];

/** Age bands of the NNR2023 tables: 18-24, 25-50, 51-70, over 70. Younger users get the first. */
const band = (age: number): 0 | 1 | 2 | 3 => (age <= 24 ? 0 : age <= 50 ? 1 : age <= 70 ? 2 : 3);
/** Women's and men's values; with no sex given, their mean. */
const bySex = (v: Sexed, sex: FormulaSex): number => (sex === 'female' ? v[0] : sex === 'male' ? v[1] : (v[0] + v[1]) / 2);
/** Per age band, women's and men's. */
const byAge = (bands: readonly [Sexed, Sexed, Sexed, Sexed], age: number, sex: FormulaSex) => bySex(bands[band(age)], sex);

/**
 * NNR2023 for adults, as in Livsmedelsverket's summary "Referensvärden för energi och näringsämnen" (tables 4, 5, 7-10,
 * 12-16), read 2026-12-04, which Sweden has adopted as its official recommendations. Protein is 10-20 E% for all adults
 * (18 E% is the planning target for older people, not a different range). Fibre is at least 3 g per MJ. Vitamin A's UL is for retinol alone, which the app does not total, and
 * magnesium's for supplements, so neither is used. Iron for women to 50 assumes they menstruate (15 mg; 8 mg if not).
 * Zinc assumes a mixed diet (phytate about 600 mg a day).
 */
function reference(id: ReviewMeasure, sex: FormulaSex, age: number, mj: number): Ref {
  switch (id) {
    case 'protein':
      return { low: 10, high: 20 };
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
    case 'mufa':
      return { low: 10, high: 20 };
    case 'pufa':
      return { low: 5, high: 10 };
    case 'omega3':
      return { low: 1 };
    case 'vitA':
      return { low: byAge([[700, 800], [700, 800], [700, 800], [650, 750]], age, sex), ar: byAge([[540, 630], [540, 630], [530, 610], [510, 590]], age, sex) };
    case 'vitD':
      return { low: age >= 75 ? 20 : 10, ar: 7.5, high: 100 };
    case 'vitE':
      return { low: byAge([[10, 11], [10, 11], [9, 11], [9, 11]], age, sex), ar: bySex([8, 9], sex), high: 300 };
    case 'thiamin':
      return { low: 0.1 * mj, ar: 0.07 * mj };
    case 'riboflavin':
      return { low: 1.6, ar: 1.3 };
    case 'niacin':
      return { low: 1.6 * mj, ar: 1.3 * mj };
    case 'vitB6':
      return { low: byAge([[1.6, 1.8], [1.6, 1.8], [1.6, 1.8], [1.6, 1.7]], age, sex), ar: bySex([1.3, 1.5], sex), high: 12 };
    case 'folate':
      return { low: 330, ar: 250 };
    case 'vitB12':
      return { low: 4, ar: 3.2 };
    case 'vitC':
      return { low: bySex([95, 110], sex), ar: bySex([75, 90], sex) };
    case 'calcium':
      return { low: age <= 24 ? 1000 : 950, ar: age <= 24 ? 870 : 750, high: 2500 };
    case 'phosphorus':
      return { low: age <= 24 ? 550 : 520, ar: age <= 24 ? 440 : 420, high: 3000 };
    case 'potassium':
      return { low: 3500, ar: 2800 };
    case 'magnesium':
      return { low: bySex([300, 350], sex), ar: bySex([240, 280], sex) };
    case 'iron':
      return { low: byAge([[15, 9], [15, 9], [8, 9], [7, 9]], age, sex), ar: byAge([[9, 7], [9, 7], [6, 7], [6, 7]], age, sex), high: 60 };
    case 'zinc':
      return { low: byAge([[9.7, 12.7], [9.7, 12.7], [9.5, 12.4], [9.3, 12.1]], age, sex), ar: byAge([[8.1, 10.6], [8.1, 10.6], [7.9, 10.4], [7.7, 10.1]], age, sex), high: 25 };
    case 'iodine':
      return { low: 150, ar: 120, high: 600 };
    case 'selenium':
      return { low: byAge([[75, 90], [75, 90], [75, 90], [75, 85]], age, sex), ar: bySex([60, 70], sex), high: 255 };
  }
}

/** Where each measure comes from: one nutrient, or a sum (omega-3); kcal per gram for those given as E%. */
const SOURCES: Record<ReviewMeasure, { readonly nutrients: readonly NutrientId[]; readonly group: MeasureGroup; readonly kcalPerG?: number }> = {
  protein: { nutrients: ['PROT'], group: 'energy', kcalPerG: 4 },
  fat: { nutrients: ['FAT'], group: 'energy', kcalPerG: 9 },
  carbs: { nutrients: ['CHO'], group: 'energy', kcalPerG: 4 },
  freeSugars: { nutrients: ['SUGFR'], group: 'energy', kcalPerG: 4 },
  fibre: { nutrients: ['FIBT'], group: 'energy' },
  salt: { nutrients: ['NACL'], group: 'energy' },
  satFat: { nutrients: ['FASAT'], group: 'fat', kcalPerG: 9 },
  mufa: { nutrients: ['FAMS'], group: 'fat', kcalPerG: 9 },
  pufa: { nutrients: ['FAPU'], group: 'fat', kcalPerG: 9 },
  // Alpha-linolenic acid, EPA, DPA and DHA.
  omega3: { nutrients: ['F18:3', 'F20:5', 'F22:5', 'F22:6'], group: 'fat', kcalPerG: 9 },
  vitA: { nutrients: ['VITA'], group: 'vitamin' },
  vitD: { nutrients: ['VITD'], group: 'vitamin' },
  vitE: { nutrients: ['VITE'], group: 'vitamin' },
  thiamin: { nutrients: ['THIA'], group: 'vitamin' },
  riboflavin: { nutrients: ['RIBF'], group: 'vitamin' },
  niacin: { nutrients: ['NIAEQ'], group: 'vitamin' },
  vitB6: { nutrients: ['VITB6'], group: 'vitamin' },
  folate: { nutrients: ['FOL'], group: 'vitamin' },
  vitB12: { nutrients: ['VITB12'], group: 'vitamin' },
  vitC: { nutrients: ['VITC'], group: 'vitamin' },
  calcium: { nutrients: ['CA'], group: 'mineral' },
  phosphorus: { nutrients: ['P'], group: 'mineral' },
  potassium: { nutrients: ['K'], group: 'mineral' },
  magnesium: { nutrients: ['MG'], group: 'mineral' },
  iron: { nutrients: ['FE'], group: 'mineral' },
  zinc: { nutrients: ['ZN'], group: 'mineral' },
  iodine: { nutrients: ['ID'], group: 'mineral' },
  selenium: { nutrients: ['SE'], group: 'mineral' },
};

/**
 * The measures over some meals eaten on `dayCount` days: each as a daily average, against its reference, with how much
 * of the energy each is known for. Shared by the week in review (complete days) and the week so far (days with anything
 * logged), so a reference or a rule is changed in one place.
 */
function measuresOver(
  meals: readonly Meal[],
  dayCount: number,
  input: Pick<WeekSummaryInput, 'lookup' | 'sex' | 'ageYears'>,
): { readonly measures: MeasureResult[]; readonly unknown: ReviewMeasure[] } {
  const measures: MeasureResult[] = [];
  const unknown: ReviewMeasure[] = [];
  const totalKcal = meals.reduce((a, m) => a + (resolveMeal(m, input.lookup).nutrients.ENERC_KCAL ?? 0), 0);
  if (dayCount === 0 || totalKcal <= 0) return { measures, unknown };
  const kcalPerDay = totalKcal / dayCount;
  const mj = (kcalPerDay * KJ_PER_KCAL) / 1000;
  for (const id of Object.keys(SOURCES) as ReviewMeasure[]) {
    const { nutrients, group, kcalPerG } = SOURCES[id];
    // Per item, so that one food without the value does not hide it for a whole meal. A sum needs every part.
    let amount = 0;
    let knownKcal = 0;
    const byFood = new Map<string, { name: string; amount: number }>();
    for (const meal of meals)
      for (const item of meal.items) {
        const r = resolveItem(item, input.lookup);
        const vs = nutrients.map((n) => (r.incomplete.has(n) ? undefined : r.nutrients[n]));
        if (vs.some((v) => v === undefined)) continue;
        const v = vs.reduce<number>((a, x) => a + x!, 0);
        amount += v;
        knownKcal += r.nutrients.ENERC_KCAL ?? 0;
        const key = item.label.trim().toLowerCase();
        byFood.set(key, { name: byFood.get(key)?.name ?? item.label.trim(), amount: (byFood.get(key)?.amount ?? 0) + v });
      }
    const sources = amount > 0 ? [...byFood.values()].sort((a, b) => b.amount - a.amount).slice(0, 3).map((f) => ({ name: f.name, share: f.amount / amount })) : [];
    if (knownKcal < MIN_COVERAGE * totalKcal || knownKcal <= 0) {
      unknown.push(id);
      continue;
    }
    // Scaled up to all the energy, as if the foods without a value were like those with one.
    const perDay = (amount * (totalKcal / knownKcal)) / dayCount;
    const value = kcalPerG ? (100 * perDay * kcalPerG) / kcalPerDay : perDay;
    const ref = reference(id, input.sex, input.ageYears, mj);
    const status =
      ref.ar !== undefined && value < ref.ar ? 'low'
      : ref.low !== undefined && value < ref.low ? (ref.ar !== undefined ? 'under' : 'low')
      : ref.high !== undefined && value > ref.high ? 'high'
      : 'ok';
    measures.push({ id, group, value, unit: kcalPerG ? 'E%' : (NUTRIENTS.find((d) => d.id === nutrients[0])!.unit as MeasureResult['unit']), ...ref, status, sources });
  }
  return { measures, unknown };
}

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
  const { measures, unknown } =
    complete.length >= MIN_COMPLETE_DAYS ? measuresOver(onComplete.map((x) => x.meal), complete.length, input) : { measures: [], unknown: [] };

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
    unknown,
    foods: [...foods.values()].sort((a, b) => b.kcal - a.kcal).slice(0, MAX_FOODS),
  };
}

/**
 * The week so far (spec: Week in review): the same measures as the review, for the current week, counting every day with
 * anything logged, complete or not. For "is it enough" what is logged is a floor, so reaching a level counts, and falling
 * short on a day not marked complete is not yet a verdict (`provisional`). It shows from the first day; `representative`
 * says whether enough days are logged for the averages to mean much.
 */
export interface WeekToDate {
  readonly weekStart: LocalDay;
  readonly loggedDays: number;
  readonly completeDays: number;
  /** At least MIN_COMPLETE_DAYS days with anything logged. */
  readonly representative: boolean;
  readonly measures: readonly (MeasureResult & { readonly provisional: boolean })[];
  readonly unknown: readonly ReviewMeasure[];
}

export function weekToDate(input: Omit<WeekSummaryInput, 'target' | 'trend'>): WeekToDate {
  const days = input.week.filter((d) => d >= input.firstDay);
  const inWeek = input.meals.filter((m) => days.includes(m.day) && m.deletedAt === undefined);
  const kcalByDay = new Map<LocalDay, number>();
  for (const m of inWeek) kcalByDay.set(m.day, (kcalByDay.get(m.day) ?? 0) + (resolveMeal(m, input.lookup).nutrients.ENERC_KCAL ?? 0));
  const logged = [...kcalByDay].filter(([, k]) => k > 0).map(([d]) => d);
  const { measures, unknown } = measuresOver(inWeek.filter((m) => logged.includes(m.day)), logged.length, input);
  const allComplete = logged.every((d) => input.completed.has(d));
  return {
    weekStart: input.week[0]!,
    loggedDays: logged.length,
    completeDays: logged.filter((d) => input.completed.has(d)).length,
    representative: logged.length >= MIN_COMPLETE_DAYS,
    // Amounts below the recommended level are provisional while a logged day may be missing food; E% shares are not
    // lowered by missing food as such, and an amount above its upper limit stands.
    measures: measures.map((m) => ({ ...m, provisional: !allComplete && m.unit !== 'E%' && (m.status === 'low' || m.status === 'under') })),
    unknown,
  };
}

/** The model's advice on a week, in the user's language. */
export interface WeekAdvice {
  readonly wentWell: readonly string[];
  readonly consider: readonly string[];
  /**
   * For each nutrient that is too little, too much, or out of range: a concrete change, with foods and amounts. One fix
   * may cover several nutrients (fatty fish: vitamin D, omega-3, selenium). Absent in advice stored before fixes existed.
   */
  readonly fixes?: readonly WeekFix[];
}

export interface WeekFix {
  readonly nutrients: readonly ReviewMeasure[];
  readonly text: string;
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
  // The first entry is the advice's version: raising it shows advice written by an earlier prompt as out of date.
  const text = JSON.stringify([
    2,
    s.completeDays,
    s.measures.map((m) => [m.id, Number(m.value.toPrecision(2))]),
    s.foods.map((f) => [f.name, Math.round(f.grams / 10)]),
  ]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
