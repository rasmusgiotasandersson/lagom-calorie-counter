import { describe, expect, it } from 'vitest';
import { applyActivity, emptyForm, formFromProfile, newSession, parseProfile } from '../profile';

const ok = { ...emptyForm(), birthYear: '1985', heightCm: '180' };
let n = 0;
const key = () => `k${n++}`;

describe('parseProfile', () => {
  it('accepts a minimal form', () => {
    const r = parseProfile(ok, 2026);
    expect(r).toMatchObject({ ok: true, profile: { sex: 'unspecified', birthYear: 1985, heightCm: 180, activity: { work: 'seated', sessions: [] } } });
    if (r.ok) expect(r.profile.activity.stepsPerDay).toBeUndefined();
  });
  it('checks birth year and height ranges', () => {
    expect(parseProfile({ ...ok, birthYear: '1899' }, 2026)).toEqual({ ok: false, error: 'birthYear' });
    expect(parseProfile({ ...ok, birthYear: '2027' }, 2026)).toEqual({ ok: false, error: 'birthYear' });
    expect(parseProfile({ ...ok, birthYear: '2026' }, 2026).ok).toBe(true);
    expect(parseProfile({ ...ok, heightCm: '99' }, 2026)).toEqual({ ok: false, error: 'height' });
    expect(parseProfile({ ...ok, heightCm: '251' }, 2026)).toEqual({ ok: false, error: 'height' });
    expect(parseProfile({ ...ok, heightCm: '172,5' }, 2026).ok).toBe(true);
  });
  it('steps are optional but must be whole', () => {
    expect(parseProfile({ ...ok, steps: '8000' }, 2026)).toMatchObject({ ok: true, profile: { activity: { stepsPerDay: 8000 } } });
    expect(parseProfile({ ...ok, steps: '80.5' }, 2026)).toEqual({ ok: false, error: 'steps' });
  });
  it('checks sessions', () => {
    const s = { ...newSession('a'), label: ' gym ' };
    expect(parseProfile({ ...ok, sessions: [s] }, 2026)).toMatchObject({ ok: true, profile: { activity: { sessions: [{ label: 'gym', minutes: 30, timesPerWeek: 2 }] } } });
    expect(parseProfile({ ...ok, sessions: [{ ...s, timesPerWeek: '1,5' }] }, 2026)).toMatchObject({ ok: true, profile: { activity: { sessions: [{ timesPerWeek: 1.5 }] } } });
    expect(parseProfile({ ...ok, sessions: [{ ...s, minutes: '0' }] }, 2026)).toEqual({ ok: false, error: 'session' });
    expect(parseProfile({ ...ok, sessions: [{ ...s, timesPerWeek: '29' }] }, 2026)).toEqual({ ok: false, error: 'session' });
  });
  it('round-trips a profile through the form', () => {
    const p = { sex: 'female' as const, birthYear: 1990, heightCm: 165, activityText: 'walk', activity: { stepsPerDay: 9000, work: 'standing' as const, sessions: [{ label: 'run', minutes: 40, timesPerWeek: 3, intensity: 'vigorous' as const, countedInSteps: true }] } };
    const r = parseProfile(formFromProfile(p, key), 2026);
    expect(r).toEqual({ ok: true, profile: p });
  });
  it('applies a read activity over the structured fields only', () => {
    const f = applyActivity({ ...ok, activityText: 'text' }, { work: 'physical', sessions: [] }, key);
    expect(f).toMatchObject({ activityText: 'text', steps: '', work: 'physical', birthYear: '1985' });
  });
});
