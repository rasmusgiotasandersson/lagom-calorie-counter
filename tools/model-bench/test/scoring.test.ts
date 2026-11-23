import { describe, expect, it } from 'vitest';
import type { Manifest } from '../src/manifest';
import { renderReport } from '../src/report';
import type { StoredResult } from '../src/runner';
import { rankScores, scoreModel } from '../src/scoring';

const ingredients = [
  { id: '1', name: 'rice', kcalPerGram: 1.3 },
  { id: '2', name: 'chicken', kcalPerGram: 1.65 },
  { id: '3', name: 'broccoli', kcalPerGram: 0.34 },
];

const manifest: Manifest = {
  dataset: 'Nutrition5k test',
  license: 'CC BY 4.0',
  seed: 1,
  dishCount: 2,
  viewsDishCount: 1,
  dishes: [
    {
      id: 'd1',
      truth: {
        kcal: 200,
        mass: 100,
        fat: 0,
        carb: 0,
        protein: 0,
        ingredients: [
          { name: 'rice', grams: 60, kcal: 78 },
          { name: 'chicken', grams: 40, kcal: 66 },
        ],
      },
      images: { overhead: 'o1', A: 'a', B: 'b', C: 'c', D: 'd' },
    },
    {
      id: 'd2',
      truth: { kcal: 100, mass: 300, fat: 0, carb: 0, protein: 0, ingredients: [{ name: 'broccoli', grams: 300, kcal: 102 }] },
      images: { overhead: 'o2' },
    },
  ],
};

const ok = (modelId: string, dishId: string, view: StoredResult['view'], grams: number, name: string, cost = 0.001): StoredResult => ({
  modelId,
  dishId,
  view,
  ok: true,
  items: [{ name, grams, confidence: 1, kind: 'primitive' }],
  usage: { inputTokens: 1000, outputTokens: 100, costUsd: cost },
  latencyMs: 2000,
  attempts: 1,
});

describe('scoreModel', () => {
  // Model "steady" is 20% low everywhere; model "noisy" is right on average but varies across views.
  const steady: StoredResult[] = [
    ok('steady', 'd1', 'overhead', 80, 'rice'),
    ok('steady', 'd2', 'overhead', 240, 'broccoli'),
    ...(['A', 'B', 'C', 'D'] as const).map((v) => ok('steady', 'd1', v, 80, 'rice')),
  ];
  const noisy: StoredResult[] = [
    ok('noisy', 'd1', 'overhead', 100, 'rice', 0.01),
    ok('noisy', 'd2', 'overhead', 300, 'broccoli', 0.01),
    ok('noisy', 'd1', 'A', 60, 'rice'),
    ok('noisy', 'd1', 'B', 140, 'rice'),
    ok('noisy', 'd1', 'C', 100, 'rice'),
    ok('noisy', 'd1', 'D', 100, 'rice'),
    { modelId: 'noisy', dishId: 'd2', view: 'overhead', ok: false, latencyMs: 5, attempts: 3, error: 'boom' },
  ];

  it('computes mass metrics and the bias-corrected error', () => {
    const s = scoreModel('steady', steady, manifest, ingredients);
    expect(s.mass.n).toBe(2);
    expect(s.mass.mae).toBeCloseTo((20 + 60) / 2);
    expect(s.mass.mape).toBeCloseTo(20);
    expect(s.mass.bias).toBeCloseTo(-20);
    expect(s.mass.medianRatio).toBeCloseTo(0.8);
    expect(s.mass.sumRatio).toBeCloseTo(0.8);
    expect(s.mass.correctionFactor).toBeCloseTo(1.25);
    expect(s.mass.biasCorrectedMape).toBeCloseTo(0, 6);
    expect(s.mass.sizeSlope).toBeCloseTo(1, 6);
    expect(s.mass.weekly.corrected.mean).toBeCloseTo(0, 6);
    expect(s.mass.weekly.raw.mean).toBeCloseTo(0.2, 6);
  });

  it('computes kcal through ingredient matching', () => {
    const s = scoreModel('steady', steady, manifest, ingredients);
    // d1: 80 g rice = 104 kcal vs 200; d2: 240 g broccoli = 81.6 vs 100
    expect(s.kcal.mae).toBeCloseTo((96 + 18.4) / 2);
    expect(s.kcal.unmatchedGramShare).toBe(0);
  });

  it('consistency: zero for identical views, positive when they vary', () => {
    expect(scoreModel('steady', steady, manifest, ingredients).consistency).toMatchObject({ dishes: 1, meanCvMass: 0 });
    const n = scoreModel('noisy', noisy, manifest, ingredients).consistency;
    expect(n.meanCvMass).toBeGreaterThan(0.1);
  });

  it('reliability and cost', () => {
    const r = scoreModel('noisy', noisy, manifest, ingredients).reliability;
    expect(r.failures).toBe(1);
    expect(r.failureRate).toBeCloseTo(1 / 7);
    expect(r.totalCostUsd).toBeCloseTo(0.024);
    expect(r.costPer1000Usd).toBeCloseTo((0.024 / 6) * 1000);
    expect(r.meanLatencyMs).toBe(2000);
  });

  it('counts empty results separately and excludes them from accuracy', () => {
    const empty: StoredResult = { modelId: 'e', dishId: 'd1', view: 'overhead', ok: true, items: [], latencyMs: 1, attempts: 1, usage: { inputTokens: 1, outputTokens: 1, costUsd: 0 } };
    const s = scoreModel('e', [empty], manifest, ingredients);
    expect(s.reliability.emptyResults).toBe(1);
    expect(s.mass.n).toBe(0);
  });

  it('reports unmatched grams', () => {
    const s = scoreModel('u', [ok('u', 'd1', 'overhead', 100, 'unicorn steak')], manifest, ingredients);
    expect(s.kcal.unmatchedGramShare).toBe(1);
  });

  it('ranks by raw kcal MAPE and renders a report', () => {
    const a = scoreModel('steady', steady, manifest, ingredients);
    const b = scoreModel('noisy', noisy, manifest, ingredients);
    const ranked = rankScores([b, a]);
    expect(ranked[0]!.kcal.mape).toBeLessThanOrEqual(ranked[1]!.kcal.mape);
    const md = renderReport(ranked, manifest);
    expect(md).toContain('# Model benchmark results');
    expect(md).toContain('Paper: trained RGB-only model');
    expect(md).toContain('70.6');
    expect(md).toContain('2103.03375');
    expect(md).toContain('seed 1');
    expect(md).not.toContain('NaN');
  });
});
