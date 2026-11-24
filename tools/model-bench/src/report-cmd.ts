/**
 * `report`: build bench/report/ (report.md, charts, photos, CSV data) from the cached results. No network, no key.
 * Pure shaping lives in analysis/, rendering in charts/ and report-md.ts; this file is the I/O.
 */

import { termsSection } from './terms';
import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { FALLBACK_MODEL, DEFAULT_MODEL, RECOGNITION_SCHEMA, recognitionSystemPrompt, recognitionUserText } from '@scc/providers';
import { buildDataset, selectGallery, type Dataset } from './analysis/dataset';
import { describeColumns, toCsv } from './analysis/csvout';
import { callColumns, dishColumns, modelColumns, truthColumns, truthRows } from './analysis/columns';
import { galleryEntries, galleryModels, vocabulary } from './analysis/insights';
import { buildCharts } from './charts/index';
import { parseIngredientsMetadata } from './csv';
import { benchDir, cacheDir, datasetDir, resultsDir } from './paths';
import { median } from './metrics';
import { renderFullReport, type ConsistencyExample } from './report-md';
import { readManifest } from './run-cmd';
import type { StoredResult } from './runner';
import type { Manifest } from './manifest';

export const reportDir = path.join(benchDir, 'report');
const MAX_PHOTO_WIDTH = 640;
const JPEG_QUALITY = 80;
const LOCALE = 'en';
/** The adapter's default (`temperature ?? 0`); the benchmark does not override it. */
const TEMPERATURE = 0;

async function loadResults(): Promise<Map<string, StoredResult[]>> {
  const out = new Map<string, StoredResult[]>();
  const dirs = await readdir(resultsDir).catch(() => [] as string[]);
  for (const dir of dirs.sort()) {
    const files = (await readdir(path.join(resultsDir, dir))).filter((f) => f.endsWith('.json')).sort();
    const rs: StoredResult[] = [];
    for (const f of files) rs.push(JSON.parse(await readFile(path.join(resultsDir, dir, f), 'utf8')) as StoredResult);
    if (rs.length) out.set(rs[0]!.modelId, rs);
  }
  return out;
}

/** Earliest and latest modification date (local time of the machine that generates the report) of the result files. */
async function runDates(): Promise<{ from: string | undefined; to: string | undefined }> {
  let min = Infinity;
  let max = -Infinity;
  for (const dir of await readdir(resultsDir).catch(() => [] as string[])) {
    for (const f of await readdir(path.join(resultsDir, dir))) {
      const t = statSync(path.join(resultsDir, dir, f)).mtimeMs;
      min = Math.min(min, t);
      max = Math.max(max, t);
    }
  }
  const p2 = (n: number) => String(n).padStart(2, '0');
  const d = (t: number) => {
    if (!Number.isFinite(t)) return undefined;
    const x = new Date(t);
    return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`;
  };
  return { from: d(min), to: d(max) };
}

const sips = (args: string[]): string => execFileSync('sips', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

function pixelSize(file: string): { w: number; h: number } | undefined {
  try {
    const out = sips(['-g', 'pixelWidth', '-g', 'pixelHeight', file]);
    const w = /pixelWidth: (\d+)/.exec(out)?.[1];
    const h = /pixelHeight: (\d+)/.exec(out)?.[1];
    return w && h ? { w: Number(w), h: Number(h) } : undefined;
  } catch {
    return undefined;
  }
}

/** Photos to publish: dish gallery overheads and all five photos of the consistency examples. */
export function photoPlan(manifest: Manifest, dishIds: readonly string[], viewDishIds: readonly string[]): { key: string; src: string }[] {
  const byId = new Map(manifest.dishes.map((d) => [d.id, d]));
  const plan = new Map<string, string>();
  for (const id of dishIds) plan.set(id, byId.get(id)!.images.overhead);
  for (const id of viewDishIds) {
    const d = byId.get(id)!;
    plan.set(id, d.images.overhead);
    for (const v of ['A', 'B', 'C', 'D'] as const) if (d.images[v]) plan.set(`${id}_${v}`, d.images[v]!);
  }
  return [...plan].map(([key, src]) => ({ key, src })).sort((a, b) => a.key.localeCompare(b.key));
}

async function publishPhotos(plan: readonly { key: string; src: string }[]): Promise<Map<string, string>> {
  const dir = path.join(reportDir, 'photos');
  await mkdir(dir, { recursive: true });
  const photos = new Map<string, string>();
  for (const { key, src } of plan) {
    const from = path.join(cacheDir, src);
    const rel = `photos/${key}.jpg`;
    const to = path.join(reportDir, rel);
    if (existsSync(from) && !(existsSync(to) && statSync(to).mtimeMs >= statSync(from).mtimeMs)) {
      const size = pixelSize(from);
      const args = ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(JPEG_QUALITY)];
      if (size && size.w > MAX_PHOTO_WIDTH) args.push('--resampleWidth', String(MAX_PHOTO_WIDTH));
      sips([...args, from, '--out', to]);
    }
    if (existsSync(to)) photos.set(key, rel);
    else console.warn(`No photo for ${key}: ${from} is missing and nothing is committed.`);
  }
  for (const f of await readdir(dir)) if (f.endsWith('.jpg') && !plan.some((p) => `${p.key}.jpg` === f)) await unlink(path.join(dir, f));
  return photos;
}

async function writeCharts(svgs: Readonly<Record<string, string>>): Promise<void> {
  const dir = path.join(reportDir, 'charts');
  await mkdir(dir, { recursive: true });
  for (const [name, svg] of Object.entries(svgs)) await writeFile(path.join(dir, `${name}.svg`), svg);
  for (const f of await readdir(dir)) if (f.endsWith('.svg') && !(f.slice(0, -4) in svgs)) await unlink(path.join(dir, f));
}

const dataReadme = (): string =>
  [
    '# Benchmark data',
    '',
    'Machine-readable copy of the benchmark, generated by `pnpm bench:report` from `.cache/results/`. UTF-8 CSV with a header row, comma-separated, fields quoted when they contain a comma, quote or newline (quotes doubled). Empty cells mean not applicable (for example no prediction for a failed call). Models are in ranking order (raw per-dish kcal MAPE), dishes in manifest order, views in the order overhead, A, B, C, D.',
    '',
    'Dataset: Nutrition5k (Google Research), CC BY 4.0; the truth columns are derived from it. Predicted kcal is not asked of the models: each predicted item is priced at the kcal/g of its fuzzy-matched Nutrition5k ingredient (see `src/match.ts`), with the median kcal/g for unmatched items.',
    '',
    termsSection('## Terms', ['kcal', 'nutrition5k', 'error', 'signed', 'mape', 'mae', 'corrected', 'factor', 'factorrange', 'weekly', 'percentile', 'bootstrap', 'nested', 'longrun', 'cv', 'matching', 'precision', 'failed', 'latency']),
    '## per-call.csv',
    '',
    'One row per call (model, dish, view), including failed and empty calls.',
    '',
    describeColumns(callColumns),
    '',
    '## per-dish.csv',
    '',
    'One row per model and dish for the overhead photo, which is what the accuracy figures use.',
    '',
    describeColumns(dishColumns),
    '',
    '## dishes.csv',
    '',
    'The 80 sampled dishes with their ground truth.',
    '',
    describeColumns(truthColumns),
    '',
    '## models.csv',
    '',
    'One row per model with the headline metrics, as in `bench/results.json`, flattened.',
    '',
    describeColumns(modelColumns),
    '',
  ].join('\n');

export async function report(): Promise<void> {
  const manifest = await readManifest();
  const ingredients = parseIngredientsMetadata(await readFile(path.join(datasetDir, 'metadata/ingredients_metadata.csv'), 'utf8'));
  const resultsByModel = await loadResults();
  if (resultsByModel.size === 0) throw new Error(`No results in ${resultsDir}. Run the run step first.`);
  const ds: Dataset = buildDataset(manifest, ingredients, resultsByModel);
  const chosenId = DEFAULT_MODEL.modelId;
  const chosen = ds.models.find((m) => m.modelId === chosenId);
  if (!chosen) throw new Error(`The default model ${chosenId} has no results.`);

  // charts
  const charts = buildCharts(ds, chosenId);
  await writeCharts(charts.svgs);

  // data
  const dataDir = path.join(reportDir, 'data');
  await mkdir(dataDir, { recursive: true });
  const callRows = ds.models.flatMap((m) => m.calls.map((c) => ({ ...c, rank: m.rank })));
  const dishRows = ds.models.flatMap((m) => m.dishes.map((d) => ({ ...d, rank: m.rank })));
  const truth = truthRows(manifest);
  const files = [
    { path: 'data/per-call.csv', text: toCsv(callColumns, callRows), rows: callRows.length },
    { path: 'data/per-dish.csv', text: toCsv(dishColumns, dishRows), rows: dishRows.length },
    { path: 'data/dishes.csv', text: toCsv(truthColumns, truth), rows: truth.length },
    { path: 'data/models.csv', text: toCsv(modelColumns, ds.models), rows: ds.models.length },
  ];
  for (const f of files) await writeFile(path.join(reportDir, f.path), f.text);
  await writeFile(path.join(dataDir, 'README.md'), dataReadme());

  // gallery, consistency examples, photos
  const picks = selectGallery(chosen.dishes);
  const gallery = galleryEntries(ds, picks, galleryModels(ds, chosenId), manifest);
  const viewCvs = chosen.views.filter((v) => Number.isFinite(v.cvGrams)).sort((a, b) => a.cvGrams - b.cvGrams || a.dishId.localeCompare(b.dishId));
  const consistencyExamples: ConsistencyExample[] =
    viewCvs.length >= 2
      ? [
          { kind: 'steadiest', dishId: viewCvs[0]!.dishId, cv: viewCvs[0]!.cvGrams },
          { kind: 'least steady', dishId: viewCvs[viewCvs.length - 1]!.dishId, cv: viewCvs[viewCvs.length - 1]!.cvGrams },
        ]
      : [];
  const photos = await publishPhotos(photoPlan(manifest, picks.map((p) => p.dishId), consistencyExamples.map((e) => e.dishId)));

  const firstDish = manifest.dishes[0];
  const sideDish = manifest.dishes.find((d) => d.images.A);
  const sz = (rel: string | undefined) => {
    const s = rel ? pixelSize(path.join(cacheDir, rel)) : undefined;
    return s ? `${s.w}x${s.h}` : undefined;
  };
  let testSplitSize: number | undefined;
  try {
    testSplitSize = (await readFile(path.join(datasetDir, 'dish_ids/splits/depth_test_ids.txt'), 'utf8')).split('\n').filter((l) => l.trim()).length;
  } catch {
    testSplitSize = undefined;
  }

  const md = renderFullReport({
    ds,
    chosenId,
    chosenFactor: DEFAULT_MODEL.gramsFactor,
    fallbackId: FALLBACK_MODEL.modelId,
    fallbackKcalPerGram: median(ingredients.map((i) => i.kcalPerGram)),
    ingredientCount: ingredients.length,
    testSplitSize,
    vocab: vocabulary(ds, ingredients),
    gallery,
    consistencyExamples,
    photos,
    prompts: {
      system: recognitionSystemPrompt(LOCALE),
      userText: recognitionUserText([]),
      schemaJson: JSON.stringify(RECOGNITION_SCHEMA, null, 2),
      locale: LOCALE,
      temperature: TEMPERATURE,
    },
    imageSizes: { overhead: sz(firstDish?.images.overhead), side: sz(sideDish?.images.A) },
    run: await runDates(),
    charts: Object.keys(charts.svgs),
    dataFiles: files.map((f) => ({ path: f.path, rows: f.rows })),
  });
  await writeFile(path.join(reportDir, 'report.md'), md);
  console.log(`Wrote ${path.relative(process.cwd(), path.join(reportDir, 'report.md'))}, ${Object.keys(charts.svgs).length} charts, ${photos.size} photos and ${files.length} CSV files.`);
}
