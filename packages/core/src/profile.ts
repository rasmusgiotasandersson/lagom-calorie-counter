/**
 * The starting estimate of maintenance, and the goal (spec: Profile and starting estimate). Only a first guess:
 * calibration replaces it as weight data comes in. A model reads the user's own words into ActivityFields; the
 * arithmetic here is fixed, so the same fields always give the same number.
 */

/** Which version of the resting-energy formula to use; "unspecified" takes the midpoint. */
export type FormulaSex = 'male' | 'female' | 'unspecified';
export type Intensity = 'light' | 'moderate' | 'vigorous';

export interface ExerciseSession {
  /** In the user's words, e.g. "cycling to work". */
  readonly label: string;
  readonly minutes: number;
  readonly timesPerWeek: number;
  readonly intensity: Intensity;
  /** Walking and running that the step count already includes. */
  readonly countedInSteps: boolean;
}

export interface ActivityFields {
  /** Undefined when the user did not say. */
  readonly stepsPerDay?: number;
  /** What most of the waking day is like, apart from steps and exercise. */
  readonly work: 'seated' | 'standing' | 'physical';
  readonly sessions: readonly ExerciseSession[];
}

export interface Profile {
  readonly sex: FormulaSex;
  readonly birthYear: number;
  readonly heightCm: number;
  /** The user's own words, kept so they can be edited. */
  readonly activityText: string;
  readonly activity: ActivityFields;
}

/** Resting energy, kcal/day (Mifflin-St Jeor). */
export function restingKcal(sex: FormulaSex, ageYears: number, heightCm: number, kg: number): number {
  const offset = sex === 'male' ? 5 : sex === 'female' ? -161 : -78;
  return 10 * kg + 6.25 * heightCm - 5 * ageYears + offset;
}

/**
 * Multiples of resting energy for a day with few steps and no exercise, digestion included. The step allowance is
 * the walking such a day already contains.
 */
const BASE = { seated: 1.3, standing: 1.4, physical: 1.6 } as const;
const STEPS_IN_BASE = { seated: 3000, standing: 5000, physical: 8000 } as const;
const DEFAULT_STEPS = 5000;
/** Net cost of a step per kg of body weight: about 0.5 kcal/kg/km at about 0.75 m a step. */
const KCAL_PER_STEP_KG = 0.0004;
/** Energy above rest, in multiples of 1 kcal per kg per hour. */
const NET_MET = { light: 2, moderate: 4, vigorous: 7 } as const;

export function maintenanceEstimate(profile: Pick<Profile, 'sex' | 'birthYear' | 'heightCm' | 'activity'>, kg: number, year: number): number {
  const { activity } = profile;
  const rest = restingKcal(profile.sex, year - profile.birthYear, profile.heightCm, kg);
  const steps = Math.max(0, (activity.stepsPerDay ?? DEFAULT_STEPS) - STEPS_IN_BASE[activity.work]) * KCAL_PER_STEP_KG * kg;
  const exercise = activity.sessions
    .filter((s) => !(s.countedInSteps && activity.stepsPerDay !== undefined))
    .reduce((a, s) => a + (NET_MET[s.intensity] * kg * (s.minutes / 60) * s.timesPerWeek) / 7, 0);
  const total = rest * BASE[activity.work] + steps + exercise;
  // Outside these bounds the input is more likely wrong than the person unusual.
  return Math.min(Math.max(total, rest * 1.2), rest * 2.5);
}

/** Energy of a kilogram of body-mass change. */
export const KCAL_PER_KG = 7700;

/** Goal grid in kg/week (to be confirmed, spec: Open questions). */
export const GOAL_RATES = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5] as const;

/** At most this share of body weight may be lost per week. */
const MAX_WEEKLY_LOSS = 0.01;
const MIN_BMI_FOR_LOSS = 18.5;
const ADULT = 18;

/** The rates offered to this person: no weight loss for minors or the underweight, and never above 1% a week. */
export function allowedRates(profile: Pick<Profile, 'birthYear' | 'heightCm'>, kg: number, year: number): number[] {
  const bmi = kg / (profile.heightCm / 100) ** 2;
  const mayLose = year - profile.birthYear >= ADULT && bmi >= MIN_BMI_FOR_LOSS;
  return GOAL_RATES.filter((r) => r >= 0 || (mayLose && -r <= kg * MAX_WEEKLY_LOSS));
}

/** No target goes below this, kcal/day (provisional values, spec: Open questions). */
export const calorieFloor = (sex: FormulaSex): number => (sex === 'male' ? 1500 : sex === 'female' ? 1200 : 1350);

export interface DailyTarget {
  readonly kcal: number;
  /** The goal would have needed less than the floor, so progress will be slower than the chosen rate. */
  readonly atFloor: boolean;
}

export function dailyTarget(maintenance: number, rateKgPerWeek: number, floor: number): DailyTarget {
  const wanted = maintenance + (rateKgPerWeek * KCAL_PER_KG) / 7;
  return { kcal: Math.max(floor, wanted), atFloor: wanted < floor };
}
