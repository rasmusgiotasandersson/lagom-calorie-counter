import { describe, expect, it } from 'vitest';
import { COMPONENTS, overallScores } from '../src/composite';
import type { ModelScore } from '../src/scoring';

const model = (modelId: string, mape: number, cost: number, failures = 0): ModelScore =>
  ({
    modelId,
    kcal: { mape, weekly: { corrected: { mean: 0.1 } } },
    consistency: { meanCvMass: 0.15 },
    reliability: { calls: 100, failures, emptyResults: 0, costPer1000Usd: cost, meanLatencyMs: 2000 },
  }) as unknown as ModelScore;

describe('overallScores', () => {
  it('has weights that add up to 1', () => {
    expect(COMPONENTS.reduce((s, c) => s + c.weight, 0)).toBeCloseTo(1);
  });

  it('gives a model best on everything 100 and ranks best first', () => {
    const [a, b] = overallScores([model('worse', 60, 10, 2), model('best', 30, 1)]);
    expect(a!.modelId).toBe('best');
    expect(a!.overall).toBeCloseTo(100);
    expect(b!.parts.get('meal')).toBeCloseTo(50); // twice the best MAPE
    expect(b!.parts.get('cost')).toBeCloseTo(50); // ten times the cheapest
    expect(b!.parts.get('reliable')).toBeCloseTo(80); // 2% of photos lost
  });

  it('scores missing data as 0 instead of failing', () => {
    const [, b] = overallScores([model('a', 30, 1), model('b', NaN, 1)]);
    expect(b!.parts.get('meal')).toBe(0);
  });
});
