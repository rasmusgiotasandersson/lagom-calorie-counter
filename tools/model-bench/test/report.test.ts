import { describe, expect, it } from 'vitest';
import { csvField, toCsv } from '../src/analysis/csvout';
import { dishRows, paretoFront, selectGallery } from '../src/analysis/dataset';
import { boxStats, bootstrapMeanCI, spearman } from '../src/analysis/stats';
import { callColumns, dishColumns } from '../src/analysis/columns';
import { galleryEntries, galleryModels, vocabulary } from '../src/analysis/insights';
import { renderFullReport } from '../src/report-md';

import { ingredients, syntheticDataset } from './fixtures';

describe('csv output', () => {
  it('escapes commas, quotes and newlines and leaves plain fields alone', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('line\nbreak')).toBe('"line\nbreak"');
    expect(csvField(NaN)).toBe('');
    expect(csvField(undefined)).toBe('');
    expect(csvField(true)).toBe('true');
    expect(csvField(1.5)).toBe('1.5');
  });

  it('writes a header and rows and round-trips JSON in a cell', () => {
    const items = JSON.stringify([{ name: 'a, "b"', grams: 3 }]);
    const csv = toCsv([{ name: 'x', doc: '', get: (r: { x: string }) => r.x }], [{ x: items }]);
    expect(csv).toBe(`x\n"${items.replace(/"/g, '""')}"\n`);
  });
});

describe('pareto front', () => {
  it('keeps points no other point beats on both axes, sorted by x', () => {
    const pts = [
      { id: 'a', x: 1, y: 50 },
      { id: 'b', x: 2, y: 30 },
      { id: 'c', x: 3, y: 40 }, // dominated by b
      { id: 'd', x: 0.5, y: 60 },
      { id: 'e', x: 2, y: 30 }, // duplicate of b: neither dominates the other
    ];
    expect(paretoFront(pts).map((p) => p.id)).toEqual(['d', 'a', 'b', 'e']);
  });
});

describe('gallery selection', () => {
  const rows = Array.from({ length: 11 }, (_, i) => ({ dishId: `x${String(i).padStart(2, '0')}`, kcalErrPct: (i % 2 ? -1 : 1) * (i + 1) * 3, usable: true }));

  it('picks best two, middle two and worst two by absolute error', () => {
    const picks = selectGallery(rows);
    expect(picks.map((p) => p.kind)).toEqual(['best', 'best', 'median', 'median', 'worst', 'worst']);
    expect(picks.map((p) => p.dishId)).toEqual(['x00', 'x01', 'x04', 'x05', 'x09', 'x10']);
  });

  it('is independent of input order and breaks ties by id', () => {
    const tied = [...rows.slice(0, 5), { dishId: 'a', kcalErrPct: 3, usable: true }, { dishId: 'b', kcalErrPct: -3, usable: true }, ...rows.slice(5)];
    const a = selectGallery(tied);
    const b = selectGallery([...tied].reverse());
    expect(a).toEqual(b);
    expect(a[0]!.dishId).toBe('a');
    expect(a[1]!.dishId).toBe('b');
  });

  it('ignores unusable dishes', () => {
    const picks = selectGallery([{ dishId: 'z', kcalErrPct: NaN, usable: false }, ...rows]);
    expect(picks.some((p) => p.dishId === 'z')).toBe(false);
  });
});

describe('stats helpers', () => {
  it('computes box statistics with whiskers inside 1.5 IQR', () => {
    const b = boxStats([1, 2, 3, 4, 5, 6, 7, 8, 9, 100]);
    expect(b.median).toBe(5.5);
    expect(b.max).toBe(100);
    expect(b.whiskerHi).toBe(9);
  });

  it('bootstrap interval is deterministic and brackets the mean', () => {
    const xs = [10, 20, 30, 40, 50];
    const a = bootstrapMeanCI(xs, 500, 3);
    expect(a).toEqual(bootstrapMeanCI(xs, 500, 3));
    expect(a.lo).toBeLessThan(30);
    expect(a.hi).toBeGreaterThan(30);
  });

  it('spearman handles monotone and tied data', () => {
    expect(spearman([1, 2, 3, 4], [10, 20, 30, 40])).toBeCloseTo(1);
    expect(spearman([1, 2, 3, 4], [4, 3, 2, 1])).toBeCloseTo(-1);
    expect(Number.isFinite(spearman([1, 1, 2, 3], [1, 2, 2, 3]))).toBe(true);
  });
});

describe('dataset shaping', () => {
  const { manifest, ds } = syntheticDataset();

  it('ranks models and keeps one row per call', () => {
    expect(ds.models.map((m) => m.rank)).toEqual([1, 2, 3, 4, 5]);
    const m = ds.models[0]!;
    expect(m.calls).toHaveLength(10 + 4 * 4);
    expect(m.dishes).toHaveLength(10);
  });

  it('per-dish rows agree with the score and mark failed and empty calls unusable', () => {
    for (const m of ds.models) {
      const usable = m.dishes.filter((d) => d.usable);
      const mape = usable.reduce((a, d) => a + Math.abs(d.kcalErrPct), 0) / usable.length;
      expect(mape).toBeCloseTo(m.score.kcal.mape, 6);
    }
    const failed = ds.models.find((m) => m.modelId === 'e/five')!.dishes.find((d) => d.dishId === 'd05')!;
    expect(failed.usable).toBe(false);
    expect(Number.isNaN(failed.predKcal)).toBe(true);
    const empty = ds.models.find((m) => m.modelId === 'd/four')!.calls.find((c) => c.dishId === 'd06' && c.view === 'overhead')!;
    expect(empty.ok).toBe(true);
    expect(empty.usable).toBe(false);
  });

  it('prices predicted items through the matcher, with the fallback for unknown names', () => {
    const m = ds.models[0]!;
    const c = m.calls.find((x) => x.usable)!;
    expect(c.unmatchedGrams).toBe(5); // "dragonfruit"
    const row = dishRows(m.modelId, m.calls, manifest).find((d) => d.dishId === c.dishId)!;
    expect(row.predKcal).toBe(c.predKcal);
    expect(row.massRatio).toBeCloseTo(c.predGrams / c.truthGrams, 9);
  });

  it('builds consistency rows only for dishes with side views', () => {
    expect(ds.models[0]!.views).toHaveLength(4);
    expect(ds.models[0]!.views.every((v) => Number.isFinite(v.cvGrams))).toBe(true);
  });

  it('chooses gallery models: top four, chosen and cheapest, deduplicated and in rank order', () => {
    const ms = galleryModels(ds, 'e/five');
    const ids = ms.map((m) => m.modelId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('e/five');
    expect(ids).toContain('a/one'); // cheapest in this data
    expect(ms.map((m) => m.rank)).toEqual([...ms.map((m) => m.rank)].sort((a, b) => a - b));
  });

  it('exports CSV with the declared columns', () => {
    const csv = toCsv(callColumns, ds.models.flatMap((m) => m.calls.map((c) => ({ ...c, rank: m.rank }))));
    const [head, ...lines] = csv.trimEnd().split('\n');
    expect(head!.split(',')).toEqual(callColumns.map((c) => c.name));
    expect(lines.length).toBe(ds.models.reduce((a, m) => a + m.calls.length, 0));
    const d = toCsv(dishColumns, ds.models.flatMap((m) => m.dishes.map((x) => ({ ...x, rank: m.rank }))));
    expect(d.split('\n')[0]).toBe(dishColumns.map((c) => c.name).join(','));
  });
});

describe('full report', () => {
  it('renders without undefined or NaN in the text and with every chart referenced', () => {
    const { manifest, ds } = syntheticDataset();
    const chosen = 'a/one';
    const picks = selectGallery(ds.models.find((m) => m.modelId === chosen)!.dishes);
    const photos = new Map<string, string>(manifest.dishes.map((d) => [d.id, `photos/${d.id}.jpg`] as const));
    const md = renderFullReport({
      ds,
      chosenId: chosen,
      chosenFactor: 1.1,
      fallbackId: undefined,
      fallbackKcalPerGram: 1.6,
      ingredientCount: ingredients.length,
      testSplitSize: 100,
      vocab: vocabulary(ds, ingredients),
      gallery: galleryEntries(ds, picks, galleryModels(ds, chosen), manifest),
      consistencyExamples: [{ kind: 'steadiest', dishId: 'd00', cv: 0.1 }],
      photos,
      prompts: { system: 'S', userText: 'U', schemaJson: '{}', locale: 'en', temperature: 0 },
      imageSizes: { overhead: '640x480', side: '1920x1080' },
      run: { from: '2026-01-01', to: '2026-01-01' },
      charts: [],
      dataFiles: [{ path: 'data/per-call.csv', rows: 1 }],
    });
    expect(md).not.toMatch(/undefined|NaN|\[object/);
    for (const h of ['## 1. Summary', '## 2. Method', '## 3.', '## 4.', '## 5.', '## 6.', '## 7.', '## 8.', '## 9.', '## 10.', '## 11.', '## 12. Attribution']) expect(md).toContain(h);
    expect(md).toContain('CC BY 4.0');
    expect(md).toBe(
      renderFullReport({
        ds,
        chosenId: chosen,
        chosenFactor: 1.1,
        fallbackId: undefined,
        fallbackKcalPerGram: 1.6,
        ingredientCount: ingredients.length,
        testSplitSize: 100,
        vocab: vocabulary(ds, ingredients),
        gallery: galleryEntries(ds, picks, galleryModels(ds, chosen), manifest),
        consistencyExamples: [{ kind: 'steadiest', dishId: 'd00', cv: 0.1 }],
        photos,
        prompts: { system: 'S', userText: 'U', schemaJson: '{}', locale: 'en', temperature: 0 },
        imageSizes: { overhead: '640x480', side: '1920x1080' },
        run: { from: '2026-01-01', to: '2026-01-01' },
        charts: [],
        dataFiles: [{ path: 'data/per-call.csv', rows: 1 }],
      }),
    );
  });
});
