import { describe, expect, it } from 'vitest';
import { addDays, DEFAULT_DAY_PREFS, makePlan, type DayIntake, type LocalDay, type PlanInput, type Profile, type WeightEntry } from '../src';

const profile: Profile = { sex: 'male', birthYear: 1986, heightCm: 180, activityText: '', activity: { stepsPerDay: 10000, work: 'seated', sessions: [] } };
const weight = (day: LocalDay, kg = 85): WeightEntry => ({ id: day, createdAt: 0, updatedAt: 0, measuredAt: 0, day, morning: true, kg });
const base: PlanInput = { today: '2026-11-27', prefs: DEFAULT_DAY_PREFS, profile, goalRate: -0.5, weights: [weight('2026-11-27')], intake: new Map(), firstDay: undefined, savedWeekTarget: undefined };
const plan = (over: Partial<PlanInput>) => {
  const r = makePlan({ ...base, ...over });
  if (!r.ready) throw new Error('not ready');
  return r.plan;
};

describe('makePlan', () => {
  it('says what is missing', () => {
    expect(makePlan({ ...base, profile: undefined, weights: [] })).toEqual({ ready: false, missing: ['profile', 'weight'] });
  });
  it('holds maintenance during the baseline, whatever the goal', () => {
    const p = plan({});
    expect(p.baseline).toEqual({ active: true, day: 1, endsOn: '2026-12-11' });
    expect(p.rate).toBe(0);
    expect(p.weekTarget.dailyKcal).toBeCloseTo(p.estimate);
  });
  it('does not start the baseline at a weigh-in from before the first meal', () => {
    const p = plan({ firstDay: '2026-11-27', weights: [weight('2026-06-01', 120), weight('2026-11-25'), weight('2026-11-27')] });
    expect(p.baseline).toMatchObject({ active: true, day: 1 });
    expect(p.calibration.trend[0]!.day).toBe('2026-11-25');
    expect(p.estimate).toBeCloseTo(plan({}).estimate);
  });
  it('ends the baseline at a week start, at least two weeks in', () => {
    const b = (firstDay: LocalDay, today: LocalDay) => plan({ firstDay, today }).baseline;
    expect(b('2026-11-25', '2026-12-10')).toMatchObject({ active: true, endsOn: '2026-12-11' });
    expect(b('2026-11-25', '2026-12-11').active).toBe(false);
  });
  it('applies the goal after the baseline', () => {
    const p = plan({ firstDay: addDays(base.today, -14) });
    expect(p.baseline.active).toBe(false);
    expect(p.weekTarget.dailyKcal).toBeCloseTo(p.calibration.maintenance - 550);
  });
  it('keeps the week\'s goal within the week, and applies a changed goal from the next one', () => {
    const first = plan({ firstDay: '2026-11-01' });
    const intake = new Map<LocalDay, DayIntake>([['2026-11-27', { kcal: 3000, complete: true }]]);
    const later = { firstDay: '2026-11-01', today: '2026-11-28', intake, weights: [weight('2026-11-27'), weight('2026-11-28', 87)], savedWeekTarget: first.weekTarget };
    expect(plan(later)).toMatchObject({ rate: -0.5, weekTargetChanged: false });
    expect(plan({ ...later, goalRate: -0.25 }).rate).toBe(-0.5);
    expect(plan({ ...later, goalRate: -0.25, today: '2026-12-04' })).toMatchObject({ rate: -0.25, weekTargetChanged: true });
  });
  it('follows the maintenance estimate each day, and hands back today\'s target to be saved', () => {
    const first = plan({ firstDay: '2026-11-01' });
    const heavier = { firstDay: '2026-11-01', today: '2026-11-28', weights: [weight('2026-11-27'), weight('2026-11-28', 83)], savedWeekTarget: first.weekTarget };
    const p = plan(heavier);
    expect(p.weekTargetChanged).toBe(false);
    expect(p.dayTarget).toEqual({ day: '2026-11-28', dailyKcal: p.calibration.maintenance - 550, maintenance: p.calibration.maintenance });
    expect(p.dayTarget.dailyKcal).not.toBeCloseTo(first.dayTarget.dailyKcal);
    expect(p.budget.weekBudget).toBeCloseTo(7 * p.dayTarget.dailyKcal);
  });
  it('judges the earlier days by the targets saved on them', () => {
    const first = plan({ firstDay: '2026-11-01' });
    const intake = new Map<LocalDay, DayIntake>([['2026-11-27', { kcal: 3000, complete: true }]]);
    const later = { firstDay: '2026-11-01', today: '2026-11-28', intake, savedWeekTarget: first.weekTarget };
    const base1 = plan({ ...later, savedDayTargets: new Map() });
    const lower = plan({ ...later, savedDayTargets: new Map([['2026-11-27', base1.dayTarget.dailyKcal - 100]]) });
    expect(lower.budget.todayTarget).toBeCloseTo(base1.budget.todayTarget - 100 / 6);
  });
  it('never applies a rate that is not allowed', () => {
    expect(plan({ firstDay: '2026-11-01', goalRate: -1, weights: [weight('2026-11-27', 70)] }).rate).toBe(-0.5);
  });
});
