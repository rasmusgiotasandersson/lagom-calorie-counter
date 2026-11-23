/** `run`: estimate, then call the models through the app's own OpenRouterModel adapter. */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { OpenRouterModel } from '@scc/providers';
import { flag, loadApiKey, num, str, type Args } from './cli';
import { exists, writeJson } from './download';
import { callsPerModel, mimeOf, modelSlug, viewsOf, type Manifest } from './manifest';
import { cacheDir, manifestPath, modelsPath, repoRoot, resultsDir } from './paths';
import { buildEstimate, estimateCallCost, formatEstimate, parseModelList, type ModelInfo } from './pricing';
import { runBenchmark, type Job, type ResultStore, type StoredResult } from './runner';

export async function readManifest(): Promise<Manifest> {
  try {
    return JSON.parse(await readFile(manifestPath, 'utf8')) as Manifest;
  } catch {
    throw new Error(`No manifest at ${manifestPath}. Run the prepare step first.`);
  }
}

/** The public price list, cached in .cache/ (no key needed). */
export async function loadModelList(refresh: boolean, doFetch: typeof fetch = fetch): Promise<Map<string, ModelInfo>> {
  const file = path.join(cacheDir, 'openrouter-models.json');
  if (!refresh && (await exists(file))) return parseModelList(JSON.parse(await readFile(file, 'utf8')));
  const res = await doFetch('https://openrouter.ai/api/v1/models');
  if (!res.ok) throw new Error(`GET /models failed: HTTP ${res.status}`);
  const json: unknown = await res.json();
  await writeJson(file, json);
  return parseModelList(json);
}

export const resultFile = (job: Pick<Job, 'modelId' | 'dishId' | 'view'>) =>
  path.join(resultsDir, modelSlug(job.modelId), `${job.dishId}__${job.view}.json`);

export function fileStore(): ResultStore {
  return {
    async hasOk(job) {
      try {
        return (JSON.parse(await readFile(resultFile(job), 'utf8')) as StoredResult).ok === true;
      } catch {
        return false;
      }
    },
    async save(result) {
      await writeJson(resultFile(result), result);
    },
  };
}

export function buildJobs(models: readonly string[], manifest: Manifest): Job[] {
  return manifest.dishes.flatMap((d) =>
    viewsOf(d).flatMap(({ view, path: imagePath }) => models.map((modelId) => ({ modelId, dishId: d.id, view, imagePath }))),
  );
}

export async function run(args: Args): Promise<void> {
  const manifest = await readManifest();
  const models = (str(args, 'models') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const modelIds = models.length ? models : (JSON.parse(await readFile(modelsPath, 'utf8')) as string[]);
  const budgetUsd = num(args, 'budget', 10);
  const concurrency = num(args, 'concurrency', 4);
  const locale = str(args, 'locale') ?? 'en';
  const estimateOnly = flag(args, 'estimate-only');

  const list = await loadModelList(flag(args, 'refresh-prices'));
  const rows = buildEstimate(modelIds, callsPerModel(manifest), list);
  console.log(`${manifest.dishCount} dishes, ${callsPerModel(manifest)} images per model.`);
  console.log(formatEstimate(rows, budgetUsd));
  if (estimateOnly) return;

  if (!(budgetUsd > 0)) throw new Error('--budget must be greater than 0 (USD).');
  const apiKey = await loadApiKey(path.join(repoRoot, '.env'));
  if (!apiKey) throw new Error('No API key. Set OPENROUTER_API_KEY in the environment or in a .env file at the repo root.');

  const summary = await runBenchmark(buildJobs(modelIds, manifest), {
    makeModel: (modelId) => new OpenRouterModel({ apiKey, modelId }),
    async loadImage(rel) {
      const full = path.join(cacheDir, rel);
      return { base64: (await readFile(full)).toString('base64'), mimeType: mimeOf(full) };
    },
    store: fileStore(),
    estimateCallUsd: (modelId) => estimateCallCost(list.get(modelId)),
    locale,
    concurrency,
    budgetUsd,
    log: console.log,
  });
  console.log(
    `\nDone: ${summary.completed} calls ok, ${summary.failed} failed, ${summary.skipped} already cached, ${summary.notStarted} not started. Spent $${summary.spentUsd.toFixed(4)} of $${budgetUsd.toFixed(2)}.`,
  );
  if (summary.stoppedForBudget) console.log('Stopped because the next call could exceed the budget. Raise --budget and run again to resume.');
}
