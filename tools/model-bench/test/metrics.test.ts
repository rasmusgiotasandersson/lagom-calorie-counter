import { describe, expect, it } from 'vitest';
import { assignOneToOne, bestMatch, nameScore, toCandidate, tokens } from '../src/match';
import {
  biasCorrectedMape,
  cv,
  errorStats,
  estimateKcal,
  median,
  medianRatio,
  precisionRecall,
  totalGrams,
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
    // median ratio 1 -> corrected equals raw
    expect(biasCorrectedMape(pairs)).toBeCloseTo(errorStats(pairs).mape);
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
