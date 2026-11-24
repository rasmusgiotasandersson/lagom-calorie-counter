import { buildDataset, type Dataset } from '../src/analysis/dataset';
import type { Manifest } from '../src/manifest';
import type { StoredResult } from '../src/runner';

export const ingredients = [
  { id: '1', name: 'rice', kcalPerGram: 1.3 },
  { id: '2', name: 'chicken', kcalPerGram: 1.65 },
  { id: '3', name: 'broccoli', kcalPerGram: 0.34 },
  { id: '4', name: 'berries', kcalPerGram: 0.5 },
];

export function syntheticDataset(): { manifest: Manifest; ds: Dataset } {
  const dishes = Array.from({ length: 10 }, (_, i) => ({
    id: `d${String(i).padStart(2, '0')}`,
    truth: {
      kcal: 100 + i * 40,
      mass: 80 + i * 30,
      fat: 1,
      carb: 2,
      protein: 3,
      ingredients: [
        { name: 'rice', grams: 50 + i * 10, kcal: (50 + i * 10) * 1.3 },
        { name: 'chicken', grams: 30 + i * 20, kcal: (30 + i * 20) * 1.65 },
        { name: 'berries', grams: 8, kcal: 4 },
      ],
    },
    images: i < 4 ? { overhead: `images/d${i}/o.png`, A: 'a', B: 'b', C: 'c', D: 'd' } : { overhead: `images/d${i}/o.png` },
  }));
  const manifest: Manifest = { dataset: 'Synthetic', license: 'CC BY 4.0', seed: 1, dishCount: 10, viewsDishCount: 4, dishes };
  const results = new Map<string, StoredResult[]>();
  ['a/one', 'b/two', 'c/three', 'd/four', 'e/five'].forEach((modelId, mi) => {
    const rs: StoredResult[] = [];
    for (const d of dishes) {
      for (const view of ['overhead', 'A', 'B', 'C', 'D'] as const) {
        if (view !== 'overhead' && !d.images.A) continue;
        const bias = 0.7 + mi * 0.2 + (view === 'overhead' ? 0 : 0.03);
        const wobble = 1 + ((d.truth.mass % 7) - 3) / 20;
        const failed = mi === 4 && d.id === 'd05' && view === 'overhead';
        const empty = mi === 3 && d.id === 'd06' && view === 'overhead';
        rs.push(
          failed
            ? { modelId, dishId: d.id, view, ok: false, latencyMs: 900, attempts: 1, error: 'boom', status: 500 }
            : {
                modelId,
                dishId: d.id,
                view,
                ok: true,
                items: empty ? [] : [
                  { name: 'cooked rice', grams: d.truth.mass * 0.6 * bias * wobble, confidence: 0.9, kind: 'primitive' },
                  { name: 'grilled chicken, sliced', grams: d.truth.mass * 0.4 * bias * wobble, confidence: 0.9, kind: 'primitive' },
                  { name: 'dragonfruit', grams: 5, confidence: 0.5, kind: 'primitive' },
                ],
                usage: { inputTokens: 1500, outputTokens: 100, costUsd: 0.0005 * (mi + 1) },
                latencyMs: 1000 + mi * 700 + d.truth.mass,
                attempts: 1,
              },
        );
      }
    }
    results.set(modelId, rs);
  });
  return { manifest, ds: buildDataset(manifest, ingredients, results) };
}

