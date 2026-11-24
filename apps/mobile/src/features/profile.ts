/** The profile form: text fields in, a validated Profile or the first error out. Pure. */

import type { ActivityFields, ExerciseSession, FormulaSex, Intensity, Profile } from '@scc/core';
import { parseDecimal } from './number';

export interface SessionForm {
  readonly key: string;
  readonly label: string;
  readonly minutes: string;
  readonly timesPerWeek: string;
  readonly intensity: Intensity;
  readonly countedInSteps: boolean;
}

export interface ProfileForm {
  readonly sex: FormulaSex;
  readonly birthYear: string;
  readonly heightCm: string;
  readonly activityText: string;
  readonly steps: string;
  readonly work: ActivityFields['work'];
  readonly sessions: readonly SessionForm[];
}

export type ProfileError = 'birthYear' | 'height' | 'steps' | 'session';

export const emptyForm = (): ProfileForm => ({ sex: 'unspecified', birthYear: '', heightCm: '', activityText: '', steps: '', work: 'seated', sessions: [] });

export const newSession = (key: string): SessionForm => ({ key, label: '', minutes: '30', timesPerWeek: '2', intensity: 'moderate', countedInSteps: false });

export function applyActivity(form: ProfileForm, activity: ActivityFields, newKey: () => string): ProfileForm {
  return {
    ...form,
    steps: activity.stepsPerDay === undefined ? '' : String(Math.round(activity.stepsPerDay)),
    work: activity.work,
    sessions: activity.sessions.map((s) => ({ key: newKey(), label: s.label, minutes: String(s.minutes), timesPerWeek: String(s.timesPerWeek), intensity: s.intensity, countedInSteps: s.countedInSteps })),
  };
}

export function formFromProfile(p: Profile, newKey: () => string): ProfileForm {
  return applyActivity(
    { sex: p.sex, birthYear: String(p.birthYear), heightCm: String(p.heightCm), activityText: p.activityText, steps: '', work: p.activity.work, sessions: [] },
    p.activity,
    newKey,
  );
}

const whole = (text: string): number => {
  const n = parseDecimal(text);
  return Number.isInteger(n) ? n : NaN;
};

/** Birth year 1900..year, height 100..250 cm, steps 0..100000 or empty, sessions up to 600 minutes and 28 times a week, fractions allowed. */
export function parseProfile(form: ProfileForm, year: number): { ok: true; profile: Profile } | { ok: false; error: ProfileError } {
  const birthYear = whole(form.birthYear);
  if (!(birthYear >= 1900 && birthYear <= year)) return { ok: false, error: 'birthYear' };
  const heightCm = parseDecimal(form.heightCm);
  if (!(heightCm >= 100 && heightCm <= 250)) return { ok: false, error: 'height' };
  let stepsPerDay: number | undefined;
  if (form.steps.trim() !== '') {
    stepsPerDay = whole(form.steps);
    if (!(stepsPerDay >= 0 && stepsPerDay <= 100_000)) return { ok: false, error: 'steps' };
  }
  const sessions: ExerciseSession[] = [];
  for (const s of form.sessions) {
    const minutes = parseDecimal(s.minutes);
    const times = parseDecimal(s.timesPerWeek);
    if (!(minutes > 0 && minutes <= 600 && times > 0 && times <= 28)) return { ok: false, error: 'session' };
    sessions.push({ label: s.label.trim(), minutes, timesPerWeek: times, intensity: s.intensity, countedInSteps: s.countedInSteps });
  }
  return {
    ok: true,
    profile: {
      sex: form.sex,
      birthYear,
      heightCm,
      activityText: form.activityText.trim(),
      activity: { ...(stepsPerDay === undefined ? {} : { stepsPerDay }), work: form.work, sessions },
    },
  };
}
