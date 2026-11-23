/** `score`: read cached results, write bench/results.md and bench/results.json. */

import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseIngredientsMetadata } from './csv';
import { writeJson } from './download';
import { renderReport } from './report';
import { benchDir, datasetDir, resultsDir } from './paths';
import type { StoredResult } from './runner';
import { rankScores, scoreModel } from './scoring';
import { readManifest } from './run-cmd';

export async function score(): Promise<void> {
  const manifest = await readManifest();
  const ingredients = parseIngredientsMetadata(await readFile(path.join(datasetDir, 'metadata/ingredients_metadata.csv'), 'utf8'));
  const dirs = await readdir(resultsDir).catch(() => [] as string[]);
  const scores = [];
  for (const dir of dirs.sort()) {
    const files = (await readdir(path.join(resultsDir, dir))).filter((f) => f.endsWith('.json'));
    const results: StoredResult[] = [];
    for (const f of files) results.push(JSON.parse(await readFile(path.join(resultsDir, dir, f), 'utf8')) as StoredResult);
    if (results.length === 0) continue;
    scores.push(scoreModel(results[0]!.modelId, results, manifest, ingredients));
  }
  if (scores.length === 0) throw new Error(`No results in ${resultsDir}. Run the run step first.`);
  const ranked = rankScores(scores);
  await writeFile(path.join(benchDir, 'results.md'), renderReport(ranked, manifest));
  await writeJson(path.join(benchDir, 'results.json'), {
    seed: manifest.seed,
    dishCount: manifest.dishCount,
    viewsDishCount: manifest.viewsDishCount,
    models: ranked,
  });
  console.log(`Scored ${ranked.length} models. Wrote ${path.join(benchDir, 'results.md')} and results.json.`);
}
