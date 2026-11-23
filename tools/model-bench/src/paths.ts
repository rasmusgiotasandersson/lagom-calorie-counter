import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const toolDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const repoRoot = path.resolve(toolDir, '..', '..');
export const cacheDir = path.join(toolDir, '.cache');
export const benchDir = path.join(toolDir, 'bench');
export const datasetDir = path.join(cacheDir, 'dataset');
export const resultsDir = path.join(cacheDir, 'results');
export const manifestPath = path.join(benchDir, 'manifest.json');
export const modelsPath = path.join(benchDir, 'models.json');

export const DATASET_BASE = 'https://storage.googleapis.com/nutrition5k_dataset/nutrition5k_dataset/';
