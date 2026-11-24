import { describe, expect, it } from 'vitest';
import { assignOneToOne, bestMatch, nameScore, toCandidate, tokens } from '../src/match';
import {
  biasCorrectedMape,
  cv,
  errorStats,
  estimateKcal,
  factorInterval,
  longRunBias,
  median,
  medianRatio,
  mulberry32,
  precisionRecall,
  quantile,
  sizeSlope,
  sumRatio,
  totalGrams,
  periodError,
} from '../src/metrics';
import type { TruthDish } from '../src/csv';

describe('matching', () => {
  it('normalises, drops filler and singularises', () => {
    expect(tokens('Boiled Potatoes, sliced')).toEqual(['potato']);
    expect(tokens('Scrambled eggs')).toEqual(['scrambled', 'egg']);
    expect(tokens('cherry tomatoes')).toEqual(['cherry', 'tomato']);
  });

  it('scores by Jaccard or containment', () => {
    expect(nameScore(tokens('egg'), tokens('eggs'))).toBe(1);
    expect(nameScore(tokens('scrambled eggs'), tokens('egg'))).toBeCloseTo(0.8);
    expect(nameScore(tokens('white rice'), tokens('white bread'))).toBeLessThan(0.5);
    expect(nameScore(tokens('rice'), tokens('bread'))).toBe(0);
  });

  it('picks the best candidate, shorter name on ties, none below threshold', () => {
    const c = ['chicken breast', 'chicken', 'chicken thigh'].map(toCandidate);
    expect(c[bestMatch('Chicken', c)!.index]!.name).toBe('chicken');
    expect(bestMatch('banana', c)).toBeUndefined();
    const t = ['rice', 'rice cake'].map(toCandidate);
    expect(t[bestMatch('white rice', t)!.index]!.name).toBe('rice');
  });

  it('assigns one-to-one', () => {
    expect(assignOneToOne(['rice', 'rice'], ['rice'])).toEqual([[0, 0]]);
    expect(assignOneToOne(['pasta', 'tomato sauce'], ['tomato', 'pasta'])).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });
});

describe('metrics', () => {
  it('errorStats: MAE, MAPE and signed bias', () => {
    const s = errorStats([
      { pred: 110, truth: 100 },
      { pred: 45, truth: 50 },
    ]);
    expect(s.n).toBe(2);
    expect(s.mae).toBeCloseTo(7.5);
    expect(s.mape).toBeCloseTo(10);
    expect(s.bias).toBeCloseTo(0);
  });

  it('errorStats skips zero truth', () => {
    expect(errorStats([{ pred: 5, truth: 0 }]).n).toBe(0);
  });

  it('a consistently biased model is nearly perfect after correction', () => {
    const truths = [100, 200, 300, 400];
    const pairs = truths.map((truth) => ({ pred: truth * 0.8, truth }));
    expect(errorStats(pairs).mape).toBeCloseTo(20);
    expect(medianRatio(pairs)).toBeCloseTo(0.8);
    expect(biasCorrectedMape(pairs)).toBeCloseTo(0, 6);
  });

  it('bias-corrected MAPE keeps the noise', () => {
    const pairs = [
      { pred: 80, truth: 100 },
      { pred: 200, truth: 200 },
      { pred: 100, truth: 100 },
    ];
    // sum ratio 380/400 = 0.95
    expect(sumRatio(pairs)).toBeCloseTo(0.95);
    expect(biasCorrectedMape(pairs)).toBeCloseTo(errorStats(pairs.map((p) => ({ pred: p.pred / 0.95, truth: p.truth }))).mape);
  });

  it('sumRatio is the ratio of sums and skips zero truth', () => {
    expect(sumRatio([{ pred: 110, truth: 100 }, { pred: 90, truth: 100 }])).toBeCloseTo(1);
    expect(sumRatio([{ pred: 300, truth: 100 }, { pred: 100, truth: 300 }])).toBeCloseTo(1);
    expect(sumRatio([{ pred: 50, truth: 0 }, { pred: 20, truth: 10 }])).toBeCloseTo(2);
    expect(sumRatio([])).toBeNaN();
    // differs from the median ratio when big dishes carry the error
    const p = [{ pred: 100, truth: 100 }, { pred: 100, truth: 100 }, { pred: 600, truth: 300 }];
    expect(medianRatio(p)).toBeCloseTo(1);
    expect(sumRatio(p)).toBeCloseTo(800 / 500);
  });

  it('sizeSlope recovers the exponent of an exact power law', () => {
    const truths = [50, 100, 200, 400, 800];
    expect(sizeSlope(truths.map((t) => ({ pred: 3 * t, truth: t })))).toBeCloseTo(1, 9);
    expect(sizeSlope(truths.map((t) => ({ pred: 2 * t ** 0.6, truth: t })))).toBeCloseTo(0.6, 9);
    expect(sizeSlope([{ pred: 1, truth: 1 }])).toBeNaN();
    expect(sizeSlope([{ pred: 1, truth: 5 }, { pred: 2, truth: 5 }])).toBeNaN();
  });

  it('mulberry32 is deterministic and in [0, 1); quantile interpolates', () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    const xs = Array.from({ length: 20 }, () => a());
    expect(xs).toEqual(Array.from({ length: 20 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(quantile([0, 10], 0.9)).toBeCloseTo(9);
    expect(quantile([], 0.5)).toBeNaN();
  });

  const noisyPairs = [90, 110, 150, 60, 210, 330, 95, 120].map((p, i) => ({ pred: p, truth: [100, 100, 140, 80, 200, 300, 100, 100][i]! }));

  it('periodError is zero for proportional predictions after correction, positive raw', () => {
    const pairs = [100, 200, 350, 500].map((truth) => ({ pred: truth * 1.25, truth }));
    const fixed = periodError(pairs, sumRatio(pairs), 21);
    expect(fixed.mean).toBeCloseTo(0, 9);
    expect(fixed.p90).toBeCloseTo(0, 9);
    expect(periodError(pairs, 1, 21).mean).toBeCloseTo(0.25, 9);
  });

  it('periodError is deterministic per seed and differs across seeds', () => {
    const f = sumRatio(noisyPairs);
    const a = periodError(noisyPairs, f, 21, 500, 3);
    expect(periodError(noisyPairs, f, 21, 500, 3)).toEqual(a);
    expect(periodError(noisyPairs, f, 21, 500, 4).mean).not.toBe(a.mean);
    expect(a.p90).toBeGreaterThanOrEqual(a.mean * 0.5);
    expect(periodError([], 1, 21).mean).toBeNaN();
  });

  it('factorInterval is deterministic, brackets the full-sample factor and is a point for proportional data', () => {
    const r = factorInterval(noisyPairs, 500, 2);
    expect(factorInterval(noisyPairs, 500, 2)).toEqual(r);
    expect(r.lo).toBeLessThanOrEqual(r.hi);
    expect(r.lo).toBeLessThan(1 / sumRatio(noisyPairs) * 1.2);
    expect(r.hi).toBeGreaterThan(1 / sumRatio(noisyPairs) / 1.2);
    const exact = factorInterval([100, 200, 300, 400].map((truth) => ({ pred: truth * 2, truth })), 100);
    expect(exact.lo).toBeCloseTo(0.5, 9);
    expect(exact.hi).toBeCloseTo(0.5, 9);
  });

  it('periodError falls with the length of the period to a floor set by the uncertainty of the factor, not to zero', () => {
    const f = sumRatio(noisyPairs);
    const at = (meals: number) => periodError(noisyPairs, f, meals, 2000, 1).mean;
    expect(at(21)).toBeLessThan(at(1));
    expect(at(2000)).toBeLessThan(at(21));
    expect(at(2000)).toBeGreaterThan(0.01);
  });

  it('longRunBias is what the total is off by, inside its interval', () => {
    const b = longRunBias(noisyPairs, 1, 1000, 1);
    expect(b.estimate).toBeCloseTo(sumRatio(noisyPairs) - 1, 9);
    expect(b.lo).toBeLessThan(b.estimate);
    expect(b.hi).toBeGreaterThan(b.estimate);
  });

  it('median and cv', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(cv([100, 100, 100])).toBe(0);
    expect(cv([90, 110])).toBeCloseTo(0.1);
    expect(cv([5])).toBeNaN();
  });

  it('estimateKcal uses matched cal/g, falls back to the median and reports unmatched grams', () => {
    const ingr = ['rice', 'chicken'].map(toCandidate);
    const est = estimateKcal(
      [
        { name: 'white rice', grams: 100 },
        { name: 'mystery goo', grams: 50 },
      ],
      ingr,
      [1.3, 1.65],
      2,
    );
    expect(est.kcal).toBeCloseTo(130 + 100);
    expect(est.unmatchedGrams).toBe(50);
    expect(est.grams).toBe(150);
    expect(totalGrams([{ name: 'a', grams: 1 }, { name: 'b', grams: 2 }])).toBe(3);
  });

  const truth: TruthDish = {
    id: 'd',
    kcal: 0,
    mass: 200,
    fat: 0,
    carb: 0,
    protein: 0,
    ingredients: [
      { id: '1', name: 'rice', grams: 120, kcal: 0, fat: 0, carb: 0, protein: 0 },
      { id: '2', name: 'broccoli', grams: 60, kcal: 0, fat: 0, carb: 0, protein: 0 },
      { id: '3', name: 'sesame seeds', grams: 4, kcal: 0, fat: 0, carb: 0, protein: 0 },
      { id: '4', name: 'olive oil', grams: 16, kcal: 0, fat: 0, carb: 0, protein: 0 },
    ],
  };

  it('precision and recall ignore near-invisible truth ingredients for recall only', () => {
    // visible truth: rice, broccoli, olive oil (16 g = 8%); sesame (4 g) ignored for recall
    const pr = precisionRecall(
      [
        { name: 'white rice', grams: 100 },
        { name: 'sesame seeds', grams: 3 },
        { name: 'steak', grams: 80 },
      ],
      truth,
    );
    expect(pr.precision).toBeCloseTo(2 / 3); // sesame counts as a correct name
    expect(pr.recall).toBeCloseTo(1 / 3);
  });

  it('precision/recall are NaN when undefined', () => {
    expect(precisionRecall([], truth).precision).toBeNaN();
  });
});
