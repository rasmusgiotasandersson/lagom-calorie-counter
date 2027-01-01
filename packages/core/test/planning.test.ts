import { describe, expect, it } from 'vitest';
import {
  addDays,
  allowedRates,
  alternativeDay,
  addSquares,
  amountSource,
  amountSquares,
  blockVariance,
  calibrate,
  DEFAULT_CALIBRATION_SETTINGS,
  questionableWeighIn,
  dailyTarget,
  dayOf,
  daysBetween,
  maintenanceEstimate,
  restingKcal,
  weekdayOf,
  weeklyBudget,
  weekOf,
  type ActivityFields,
  type BudgetInput,
  type DayIntake,
  type Food,
  type LocalDay,
  type Lookup,
  type MealItem,
  type WeighIn,
  weekClose,
} from '../src';
import { mean, rng, score, simulate, type Sim } from './sim/simulate';

const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe('days', () => {
  it('gives late nights to the day before and carries the date of waking up', () => {
    expect(dayOf(at(2026, 11, 29, 2), 240)).toBe('2026-11-28');
    expect(dayOf(at(2026, 11, 29, 3, 59), 240)).toBe('2026-11-28');
    expect(dayOf(at(2026, 11, 29, 4), 240)).toBe('2026-11-29');
    expect(dayOf(at(2026, 1, 1, 1), 240)).toBe('2025-12-31');
  });
  it('offers the other day only near the switch', () => {
    expect(alternativeDay(at(2026, 11, 29, 3), 240)).toBe('2026-11-29');
    expect(alternativeDay(at(2026, 11, 29, 5), 240)).toBe('2026-11-28');
    expect(alternativeDay(at(2026, 11, 29, 12), 240)).toBeUndefined();
    expect(alternativeDay(at(2026, 11, 28, 23, 30), 0)).toBe('2026-11-29');
  });
  it('does date arithmetic across month ends and daylight saving', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
  });
  it('builds weeks from Friday to Thursday', () => {
    expect(weekdayOf('2026-11-27')).toBe(5);
    expect(weekOf('2026-11-26', 5)).toEqual(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']);
    expect(weekOf('2026-11-27', 5)[0]).toBe('2026-11-27');
  });
});

describe('profile', () => {
  const activity = (over: Partial<ActivityFields> = {}): ActivityFields => ({ work: 'seated', sessions: [], ...over });
  const person = (a: ActivityFields) => ({ sex: 'male' as const, birthYear: 1986, heightCm: 180, activity: a });
  it('uses Mifflin-St Jeor', () => {
    expect(restingKcal('male', 40, 180, 80)).toBe(1730);
    expect(restingKcal('female', 40, 180, 80)).toBe(1564);
  });
  it('puts 10k steps with a desk job and no exercise at a low-active level', () => {
    const pal = maintenanceEstimate(person(activity({ stepsPerDay: 10000 })), 80, 2026) / 1730;
    expect(pal).toBeGreaterThan(1.38);
    expect(pal).toBeLessThan(1.5);
  });
  it('does not count walking twice', () => {
    const walk = { label: 'walk', minutes: 60, timesPerWeek: 7, intensity: 'light' as const, countedInSteps: true };
    const base = maintenanceEstimate(person(activity({ stepsPerDay: 10000 })), 80, 2026);
    expect(maintenanceEstimate(person(activity({ stepsPerDay: 10000, sessions: [walk] })), 80, 2026)).toBe(base);
    expect(maintenanceEstimate(person(activity({ stepsPerDay: 10000, sessions: [{ ...walk, countedInSteps: false }] })), 80, 2026)).toBeGreaterThan(base);
  });
  it('offers no weight loss to minors or the underweight, and at most 1% a week', () => {
    expect(allowedRates({ birthYear: 1986, heightCm: 180 }, 80, 2026)[0]).toBe(-0.75);
    expect(allowedRates({ birthYear: 1986, heightCm: 180 }, 58, 2026)[0]).toBe(0);
    expect(allowedRates({ birthYear: 2012, heightCm: 170 }, 80, 2026)[0]).toBe(0);
  });
  it('never sets a target below the floor, and says so', () => {
    expect(dailyTarget(2400, -0.5, 1500)).toEqual({ kcal: 1850, atFloor: false });
    expect(dailyTarget(1900, -1, 1500)).toEqual({ kcal: 1500, atFloor: true });
  });
});

describe('weekly budget', () => {
  const week = weekOf('2026-11-27', 5);
  const input = (over: Partial<BudgetInput>, days: DayIntake[]): BudgetInput => ({
    week,
    today: week[days.length]!,
    firstDay: '2026-11-01',
    intake: new Map(days.map((d, i) => [week[i]!, d])),
    target: 2000,
    floor: 1500,
    ...over,
  });
  const done = (kcal: number): DayIntake => ({ kcal, complete: true });

  it('spreads a feast over the rest of the week', () => {
    const b = weeklyBudget(input({}, [done(2600), done(2600), done(2400)]));
    expect(b.todayTarget).toBeCloseTo((14000 - 7600) / 4);
    expect(b.endsOverKcal).toBeUndefined();
  });
  it('gives the later days what today leaves, counting today as at least its target', () => {
    const today = week[1]!;
    const withToday = (kcal: number) =>
      weeklyBudget(input({ today, intake: new Map([[week[0]!, done(2600)], [today, { kcal, complete: false }]]) }, []));
    expect(withToday(300).perDayAfterToday).toBeCloseTo(withToday(300).todayTarget);
    expect(withToday(2900).perDayAfterToday).toBeCloseTo((14000 - 2600 - 2900) / 5);
  });
  it('puts the pace at the end of today on each day\'s plain target, whatever was eaten', () => {
    expect(weeklyBudget(input({}, [])).paceKcal).toBe(2000);
    expect(weeklyBudget(input({}, [done(2600), done(900), done(3000)])).paceKcal).toBe(8000);
    expect(weeklyBudget(input({}, [done(2600), done(2600), done(2600)])).paceKcal).toBe(8000);
    expect(weeklyBudget(input({ today: week[6]! }, [1, 2, 3, 4, 5, 6].map(() => done(2000)))).paceKcal).toBe(14000);
  });
  it('uses the target each past day was saved with in the pace', () => {
    const b = weeklyBudget(input({ dayTargets: new Map([[week[0]!, 1800], [week[1]!, 2200]]) }, [done(2000), done(2000)]));
    expect(b.paceKcal).toBe(1800 + 2200 + 2000);
  });
  it('starts the pace at the first day of use', () => {
    expect(weeklyBudget(input({ firstDay: week[2]! }, [{ kcal: 0, complete: false }, { kcal: 0, complete: false }, done(1800)])).paceKcal).toBe(4000);
  });
  it('stops at the floor and says the week ends over budget', () => {
    const b = weeklyBudget(input({}, [done(4000), done(4000), done(3000)]));
    expect(b.todayTarget).toBe(1500);
    expect(b.endsOverKcal).toBeGreaterThan(0);
  });
  it('does not raise later targets because a day was not logged', () => {
    const b = weeklyBudget(input({}, [{ kcal: 300, complete: false }]));
    expect(b.todayTarget).toBeCloseTo(2000);
    expect(b.weekEaten).toBe(300);
  });
  it('raises targets after light complete days, up to the cap', () => {
    expect(weeklyBudget(input({}, [done(1500)])).todayTarget).toBeCloseTo(12500 / 6);
    expect(weeklyBudget(input({}, [1, 2, 3, 4, 5, 6].map(() => done(1500)))).todayTarget).toBe(2600);
  });
  it('averages the logged days before today, leaving out days with nothing logged', () => {
    const b = weeklyBudget(input({}, [done(2600), { kcal: 0, complete: false }, { kcal: 1800, complete: false }]));
    expect(b.averageSoFar).toBeCloseTo(2200);
    expect(weeklyBudget(input({}, [])).averageSoFar).toBeUndefined();
  });
  it('averages the energy need over the same days, each at the need it had', () => {
    const intake = [done(2600), { kcal: 0, complete: false }, { kcal: 1800, complete: false }];
    const b = weeklyBudget(input({ need: 2500, dayNeeds: new Map([[week[0]!, 2300], [week[1]!, 9000]]) }, intake));
    expect(b.averageNeedSoFar).toBeCloseTo(2400);
    expect(weeklyBudget(input({}, intake)).averageNeedSoFar).toBeUndefined();
  });
  it('sums the week energy need: each past day at the need it had, the rest at today\'s', () => {
    const b = weeklyBudget(input({ need: 2500, dayNeeds: new Map([[week[0]!, 2300]]) }, [done(2600), done(2000)]));
    expect(b.weekNeed).toBe(2300 + 2500 * 6);
    expect(weeklyBudget(input({}, [])).weekNeed).toBeUndefined();
  });
  it('judges past days by the target they had, and plans today and later days at the current one', () => {
    // 14 Dec 2026: Friday to Sunday ran against 2,402.5 a day; the best estimate has since risen to 2,512.5.
    const dayTargets = new Map(week.slice(0, 3).map((d) => [d, 2402.5] as const));
    const b = weeklyBudget(input({ target: 2512.5, dayTargets }, [done(2798), done(3748), done(2101)]));
    expect(b.weekBudget).toBeCloseTo(3 * 2402.5 + 4 * 2512.5);
    expect(b.todayTarget).toBeCloseTo((3 * 2402.5 + 4 * 2512.5 - 8647) / 4);
    // The same days without saved targets are measured against the current one, as before targets were saved per day.
    expect(weeklyBudget(input({ target: 2512.5 }, [done(2798), done(3748), done(2101)])).todayTarget).toBeCloseTo((7 * 2512.5 - 8647) / 4);
  });
  it('lets a later estimate move only the days from today on', () => {
    const dayTargets = new Map(week.slice(0, 6).map((d) => [d, 2000] as const));
    const eaten = [done(2000), done(2000), done(2000)];
    const at = (target: number) => weeklyBudget(input({ target, dayTargets }, eaten));
    expect(at(2000).todayTarget).toBeCloseTo(2000);
    // A 50 kcal move in the estimate moves the last days by the same 50, not by 7/4 of it.
    expect(at(2050).todayTarget).toBeCloseTo(2050);
    const lastDay = weeklyBudget(input({ target: 2050, dayTargets }, [...eaten, ...eaten]));
    expect(lastDay.todayTarget).toBeCloseTo(2050);
  });
  it('counts a day that is not complete as at least its own target', () => {
    const dayTargets = new Map([[week[0]!, 2400]]);
    const b = weeklyBudget(input({ target: 2000, dayTargets }, [{ kcal: 500, complete: false }]));
    expect(b.todayTarget).toBeCloseTo(2000);
  });
  it('covers only the days since the first use', () => {
    const b = weeklyBudget(input({ firstDay: week[4]!, today: week[4]! }, []));
    expect(b.weekBudget).toBe(6000);
    expect(b.todayTarget).toBeCloseTo(2000);
  });
});

describe('calibration', () => {
  const runs = (s: Sim, n = 200) => Array.from({ length: n }, (_, i) => simulate(s, i + 1));
  const rmse = (rs: { maintenance: number }[], truth: number) => Math.sqrt(mean(rs.map((r) => (r.maintenance - truth) ** 2)));

  it('returns the formula with no weigh-ins', () => {
    const r = simulate({ days: 20, truth: 2500, prior: 2300, weigh: () => false }, 1);
    expect(r).toMatchObject({ maintenance: 2300, dataShare: 0, trend: [] });
    expect(r.fit).toBeUndefined();
  });

  it('moves from a wrong formula toward the truth as weeks pass, and knows how sure it is', () => {
    const errs = [14, 28, 56].map((days) => rmse(runs({ days, truth: 2500, prior: 2200 }), 2500));
    expect(errs[0]!).toBeLessThan(300);
    expect(errs[1]!).toBeLessThan(errs[0]!);
    expect(errs[2]!).toBeLessThan(120);
    for (const days of [7, 14, 28]) expect(score({ days, truth: 2500, prior: 2300 }, 150).coverage).toBeGreaterThan(0.9);
  });

  it('learns more slowly from fewer weigh-ins', () => {
    // Every third day against weekly is too close to order on four weeks: with four weigh-ins the fitted scatter comes
    // out low, as maximum likelihood does on few points, which narrows the range about as much as the missing days widen it.
    const sd = (every: number) => mean(runs({ days: 28, truth: 2500, prior: 2300, weigh: (i) => i % every === 0 }, 100).map((x) => x.sd));
    expect(sd(1)).toBeLessThan(sd(3));
    expect(sd(1)).toBeLessThan(sd(7));
  });

  it('learns almost nothing from days that are not complete', () => {
    const r = runs({ days: 60, truth: 2500, prior: 2500, complete: () => false }, 50);
    expect(mean(r.map((x) => x.dataShare))).toBeLessThan(0.3);
  });

  it('is not fooled when the incomplete days are the big ones', () => {
    const feast = (i: number) => i % 7 === 1;
    expect(score({ days: 56, truth: 2500, prior: 2500, eat: (i) => (feast(i) ? 3500 : 2300), complete: (i) => !feast(i) }, 150).coverage).toBeGreaterThan(0.9);
  });

  it('follows maintenance down as weight falls, by the formula\'s slope', () => {
    const r = score({ days: 120, truth: 2500, prior: 2500, eat: () => 2000, perKg: 20 }, 50);
    expect(Math.abs(r.bias)).toBeLessThan(50);
    expect(r.coverage).toBeGreaterThan(0.9);
  });

  it('stays honest when maintenance drifts for months, and starts to follow a new habit', () => {
    expect(score({ days: 112, truth: 2500, prior: 2500, driftSd: 15 }, 100).coverage).toBeGreaterThan(0.9);
    const step = mean(Array.from({ length: 40 }, (_, i) => simulate({ days: 146, truth: 2500, prior: 2500, shift: (d) => (d < 90 ? 0 : 170) }, i + 1).maintenance - 2500));
    expect(step).toBeGreaterThan(170 * 0.4);
  });

  describe('glycogen water', () => {
    const diet: Sim = { days: 35, truth: 2500, prior: 2500, eat: (i) => (i < 14 ? 2500 : 1900), waterKg: 2 };
    const lowCarb: Sim = { ...diet, carbShare: (i) => (i < 14 ? 0.45 : 0.1) };
    const off = { ...DEFAULT_CALIBRATION_SETTINGS, waterKg: 0, waterSdKg: 0 };

    it('changes nothing when no carbohydrate is logged', () => {
      for (let seed = 1; seed <= 5; seed++) {
        const r = simulate({ ...lowCarb, logCarbs: false }, seed);
        expect(r.maintenance).toBeCloseTo(simulate({ ...lowCarb, logCarbs: false }, seed, off).maintenance, 6);
        expect(r.fit!.water).toBeUndefined();
      }
    });

    it('reads the water lost at a diet start as water, not as fat', () => {
      for (const s of [diet, lowCarb]) {
        const r = score(s, 100);
        expect(r.coverage).toBeGreaterThan(0.9);
        expect(r.rmse).toBeLessThan(225);
      }
      expect(score(lowCarb, 100, off).rmse).toBeGreaterThan(1.3 * score(lowCarb, 100).rmse);
    });

    it('learns a larger store from a person who has one', () => {
      const learnt = (waterKg: number) => mean(Array.from({ length: 30 }, (_, i) => simulate({ ...lowCarb, waterKg }, i + 1).fit!.water!.kg));
      expect(learnt(3) - learnt(1)).toBeGreaterThan(0.4);
    });
  });

  describe('meal error by where the amount came from', () => {
    const food = (id: string, source: Food['source']): Food => ({ id, source, names: { en: id }, per100g: { ENERC_KCAL: 100 } });
    const lookup: Lookup = { foods: new Map([['f', food('f', 'lmv')], ['p', food('p', 'product')]]), recipes: new Map() };
    const item = (foodId: string, grams: number, extra: Partial<MealItem> = {}): MealItem => ({ id: foodId + grams, label: 'x', grams, via: 'manual', loggedAt: 1, ref: { kind: 'food', foodId }, ...extra });
    const suggested = (from?: 'photo' | 'words' | 'stated') => ({ suggested: { label: 'x', grams: 100, confidence: 0.8, ...(from ? { from } : {}) } });

    it('reads the source off each item', () => {
      expect(amountSource(item('f', 100, { via: 'live', ...suggested('photo') }), lookup)).toBe('photo');
      expect(amountSource(item('f', 100, { via: 'live', ...suggested() }), lookup)).toBe('photo');
      expect(amountSource(item('f', 100, { via: 'recall', ...suggested('words') }), lookup)).toBe('words');
      expect(amountSource(item('f', 100, { via: 'live', ...suggested('stated') }), lookup)).toBe('weighed');
      expect(amountSource(item('f', 100), lookup)).toBe('weighed');
      expect(amountSource(item('p', 100), lookup)).toBe('packaged');
    });

    it('squares each source\'s kcal within a meal, and adds meals', () => {
      const meal = { id: 'm', createdAt: 1, updatedAt: 1, eatenAt: 1, day: '2026-12-01', items: [item('f', 200, { via: 'live', ...suggested('photo') }), item('f', 100, { via: 'live', ...suggested('photo') }), item('p', 50)] };
      expect(amountSquares(meal, lookup)).toEqual({ photo: 300 ** 2, packaged: 50 ** 2 });
      expect(addSquares({ photo: 1, words: 2 }, { photo: 3 })).toEqual({ photo: 4, words: 2 });
    });

    it('learns faster from weighed meals, and stays honest', () => {
      const photo = score({ days: 28, truth: 2500, prior: 2200 }, 100);
      const weighed = score({ days: 28, truth: 2500, prior: 2200, amountSource: 'weighed' }, 100);
      expect(weighed.sd).toBeLessThan(photo.sd);
      expect(weighed.coverage).toBeGreaterThan(0.9);
    });
  });

  describe('lingering weigh-in deviations', () => {
    const drifting: Sim = { days: 112, truth: 2500, prior: 2500, driftSd: 15 };
    const lingering: Sim = { ...drifting, weighSd: 0.1, lingerKg: 0.7, lingerPersistence: 0.9 };

    it('stays honest when the scale stays high or low for days, and costs nothing when it does not', () => {
      const r = score(lingering, 100);
      expect(r.coverage).toBeGreaterThan(0.92);
      expect(r.rmse).toBeLessThan(125);
      expect(score(drifting, 100).coverage).toBeGreaterThan(0.9);
    });

    it('finds the persistence when there is some', () => {
      const fits = Array.from({ length: 20 }, (_, i) => simulate({ ...lingering, days: 84 }, i + 1).fit!.lingering);
      expect(mean(fits.map((f) => f.persistence))).toBeGreaterThan(0.6);
    });

    it('block averages stay near 1 for independent values and rise for lingering ones', () => {
      const gauss = rng(7);
      const iid = Array.from({ length: 4000 }, () => gauss(1));
      let e = 0;
      const ar = iid.map((v) => (e = 0.8 * e + Math.sqrt(1 - 0.64) * v));
      for (const b of [1, 7, 28]) expect(blockVariance(iid, b)).toBeGreaterThan(0.8);
      for (const b of [1, 7, 28]) expect(blockVariance(iid, b)).toBeLessThan(1.2);
      // For φ = 0.8 the limit is (1 + φ)/(1 − φ) = 9.
      expect(blockVariance(ar, 7)).toBeGreaterThan(4);
      expect(blockVariance(ar, 28)).toBeGreaterThan(blockVariance(ar, 7));
    });

    it('leaves the innovations without lingering once it models it', () => {
      const at7 = mean(Array.from({ length: 20 }, (_, i) => blockVariance(simulate({ ...lingering, days: 84 }, i + 1).fit!.innovations, 7)));
      expect(at7).toBeLessThan(1.4);
    });
  });

  it('gives days that are not complete the spread of the complete ones', () => {
    const r = simulate({ days: 42, truth: 2500, prior: 2300, complete: (i) => i % 3 !== 0 }, 3);
    expect(r.fit!.incompleteDaySdKcal!).toBeGreaterThan(200);
    expect(r.fit!.incompleteDaySdKcal!).toBeLessThan(800);
  });

  describe('fits the noise to the person', () => {
    const base: Sim = { days: 42, truth: 2500, prior: 2300 };

    it('finds the weigh-in scatter, morning and other, and stays honest about its uncertainty', () => {
      for (const weighSd of [0.3, 0.7, 1.2]) {
        const r = score({ ...base, weighSd }, 100);
        expect(r.scatter).toBeGreaterThan(weighSd * 0.85);
        expect(r.scatter).toBeLessThan(weighSd * 1.15);
        expect(r.coverage).toBeGreaterThan(0.93);
      }
      const mixed = simulate({ ...base, days: 84, morning: (i) => i % 2 === 0, otherWeighSd: 1.5 }, 1).fit!;
      expect(mixed.otherSdKg!).toBeGreaterThan(mixed.morningSdKg);
    });

    it('never rests on the edge of its search range for ordinary data', () => {
      for (let seed = 1; seed <= 30; seed++) {
        const f = simulate({ ...base, complete: (i) => i % 4 !== 0 }, seed).fit!;
        expect(f.morningSdKg).toBeGreaterThan(0.05);
        expect(f.morningSdKg).toBeLessThan(5);
      }
    });

    it('is not thrown by larger meal errors, a steady under-estimate of what was eaten, or a messy life', () => {
      for (const s of [
        { ...base, mealErrorShare: 0.7, eatSd: 600 },
        { ...base, logFactor: 0.85 },
        { ...base, driftSd: 15 },
        { ...base, weighSd: 1.2, eatSd: 600, mealErrorShare: 0.6, driftSd: 10, complete: (i: number) => i % 3 !== 0 },
      ] satisfies Sim[]) {
        const r = score(s, 100);
        expect(r.coverage).toBeGreaterThan(0.9);
        expect(r.rmse).toBeLessThan(250);
      }
    });
  });

  it('questions a weigh-in far from what the data expects, and not an ordinary one', () => {
    const r = simulate({ days: 28, truth: 2500, prior: 2500 }, 1);
    const kg = r.expected!.kg;
    expect(questionableWeighIn(r, kg + 0.8)).toBe(false);
    expect(questionableWeighIn(r, kg - 27)).toBe(true);
    expect(questionableWeighIn(calibrate({ from: '2026-11-27', today: '2026-11-27', intake: new Map(), weighIns: [], priorMaintenance: 2300 }), 58)).toBe(false);
    let alarms = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = simulate({ days: 28, truth: 2500, prior: 2500 }, seed);
      const honest = simulate({ days: 29, truth: 2500, prior: 2500 }, seed).trend.at(-1)!.kg + (seed % 2 ? 1 : -1) * 0.7 * 1.5;
      if (questionableWeighIn(s, honest)) alarms++;
    }
    expect(alarms).toBe(0);
  });
});

describe('the floor that follows the need, and the close of a week', () => {
  const week = ['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];
  const eaten = (kcal: number) => ({ kcal, complete: true });
  const over = { week, today: '2026-12-20', firstDay: '2026-12-18', floor: 1500, need: 3200, intake: new Map([['2026-12-18', eaten(6000)], ['2026-12-19', eaten(6000)]]) };

  it('lowers a day to three quarters of the need at most, and says how far over that leaves the week', () => {
    const b = weeklyBudget({ ...over, target: 2900 });
    expect(b.todayTarget).toBe(2400);
    // 12,000 eaten and five days at 2,400, against seven at 2,900.
    expect(b.endsOverKcal).toBeCloseTo(3700);
  });

  it('leaves a plain target below that share as it is', () => {
    expect(weeklyBudget({ ...over, target: 2000 }).todayTarget).toBe(2000);
  });

  it('closes a week over its complete days', () => {
    const intake = new Map([['2026-12-18', eaten(3000)], ['2026-12-19', { kcal: 500, complete: false }], ['2026-12-20', eaten(2000)]]);
    expect(weekClose(week, '2026-12-18', intake, () => 2400)).toEqual({ overKcal: 200, counted: 2, days: 7 });
    expect(weekClose(week, '2026-12-18', new Map(), () => 2400)).toBeUndefined();
  });
});
