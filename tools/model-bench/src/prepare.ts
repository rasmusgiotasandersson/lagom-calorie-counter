/** `prepare`: download metadata, draw the sample, fetch images, write the manifest. */

import { rm } from 'node:fs/promises';
import path from 'node:path';
import { num, type Args } from './cli';
import { parseDishMetadata, parseIdList, type TruthDish } from './csv';
import { downloadFile, datasetUrl, exists, extractMiddleFrame, readDatasetText, writeJson } from './download';
import type { Manifest, ManifestDish } from './manifest';
import { cacheDir, datasetDir, manifestPath } from './paths';
import { pickSubset, stratifiedOrder } from './sample';

export const DATASET_NAME = 'Nutrition5k (Google Research), official depth_test split';
export const DATASET_LICENSE = 'CC BY 4.0';

export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!);
      }
    }),
  );
  return out;
}

const CAMERAS = ['A', 'B', 'C', 'D'] as const;

export async function prepare(args: Args): Promise<void> {
  const seed = num(args, 'seed', 1);
  const want = num(args, 'dishes', 80);
  const viewsWant = Math.min(num(args, 'views-dishes', 20), want);
  const concurrency = num(args, 'concurrency', 4);

  console.log('Fetching metadata...');
  const [cafe1, cafe2, splitText] = await Promise.all([
    readDatasetText(datasetDir, 'metadata/dish_metadata_cafe1.csv'),
    readDatasetText(datasetDir, 'metadata/dish_metadata_cafe2.csv'),
    readDatasetText(datasetDir, 'dish_ids/splits/depth_test_ids.txt'),
    readDatasetText(datasetDir, 'metadata/ingredients_metadata.csv'),
  ]);
  const testIds = new Set(parseIdList(splitText));
  const byId = new Map<string, TruthDish>();
  for (const d of [...parseDishMetadata(cafe1), ...parseDishMetadata(cafe2)]) if (testIds.has(d.id)) byId.set(d.id, d);
  console.log(`Test split: ${testIds.size} ids, ${byId.size} with metadata.`);

  const order = stratifiedOrder([...byId.values()], seed);
  const imageDir = (id: string) => path.join(cacheDir, 'images', id);
  const chosen: TruthDish[] = [];
  let cursor = 0;
  let missing = 0;
  while (chosen.length < want && cursor < order.length) {
    const batch = order.slice(cursor, cursor + (want - chosen.length));
    cursor += batch.length;
    const got = await mapLimit(batch, concurrency, (d) =>
      downloadFile(datasetUrl(`imagery/realsense_overhead/${d.id}/rgb.png`), path.join(imageDir(d.id), 'overhead.png')),
    );
    batch.forEach((d, i) => (got[i] ? chosen.push(d) : missing++));
  }
  if (missing) console.log(`Skipped ${missing} dishes without an overhead image.`);
  console.log(`Overhead images ready for ${chosen.length} dishes.`);
  if (chosen.length < want) console.warn(`Only ${chosen.length} of ${want} dishes available.`);

  // Not every dish has side videos, so walk a seeded shuffle of the sample until enough dishes have all four views.
  const candidates = pickSubset(chosen.map((d) => d.id), chosen.length, seed);
  const views = new Map<string, Partial<Record<(typeof CAMERAS)[number], string>>>();
  const extract = async (id: string, cam: (typeof CAMERAS)[number]): Promise<string | undefined> => {
    const rel = `images/${id}/view_${cam}.jpg`;
    const out = path.join(cacheDir, rel);
    if (await exists(out)) return rel;
    const video = path.join(cacheDir, 'tmp', `${id}_${cam}.h264`);
    try {
      if (!(await downloadFile(datasetUrl(`imagery/side_angles/${id}/camera_${cam}.h264`), video))) return undefined;
      await extractMiddleFrame(video, out);
      return rel;
    } catch (e) {
      console.warn(`  ${id} camera ${cam}: ${(e as Error).message}`);
      return undefined;
    } finally {
      await rm(video, { force: true }); // videos are ~20 MB each; keep only the frame
    }
  };
  for (const id of candidates) {
    if (views.size >= viewsWant) break;
    const first = await extract(id, 'A');
    if (!first) {
      console.log(`  ${id}: no side videos, skipped`);
      continue;
    }
    const rest = await mapLimit(CAMERAS.slice(1), 3, (cam) => extract(id, cam));
    if (rest.some((r) => !r)) {
      console.log(`  ${id}: incomplete side videos, skipped`);
      continue;
    }
    views.set(id, Object.fromEntries(CAMERAS.map((cam, i) => [cam, i === 0 ? first : rest[i - 1]])));
    console.log(`Side views ${views.size}/${viewsWant}: ${id}`);
  }
  const viewDishes = new Set(views.keys());
  if (viewDishes.size < viewsWant) console.warn(`Only ${viewDishes.size} of ${viewsWant} dishes have all four side views.`);
  await rm(path.join(cacheDir, 'tmp'), { recursive: true, force: true });

  const dishes: ManifestDish[] = chosen.map((d) => ({
    id: d.id,
    truth: {
      kcal: d.kcal,
      mass: d.mass,
      fat: d.fat,
      carb: d.carb,
      protein: d.protein,
      ingredients: d.ingredients.map((i) => ({ name: i.name, grams: i.grams, kcal: i.kcal })),
    },
    images: { overhead: `images/${d.id}/overhead.png`, ...(views.get(d.id) ?? {}) },
  }));
  const manifest: Manifest = {
    dataset: DATASET_NAME,
    license: DATASET_LICENSE,
    seed,
    dishCount: dishes.length,
    viewsDishCount: viewDishes.size,
    dishes,
  };
  await writeJson(manifestPath, manifest);
  console.log(`Wrote ${path.relative(process.cwd(), manifestPath)}: ${dishes.length} dishes, ${viewDishes.size} with side views.`);
}
