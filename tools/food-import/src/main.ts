import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { createFetcher, mapLimit } from './api';
import { ATTRIBUTION_USDA, writeFoodsDb } from './db';
import { mapFood, newStats, type ApiClassification, type ApiFoodSummary, type ApiNutrientValue, type MappedFood } from './map';
import { mapUsdaFood, newUsdaStats, selectFoods } from './usda';
import { TRANSLATIONS_FILE, loadTranslations, loadUsda } from './usda-load';
import { applyTags, loadTags } from './tags';
import { loadTwins, markTwins } from './twins';

const here = path.dirname(fileURLToPath(import.meta.url));
const toolDir = path.resolve(here, '..');
const OUT = path.resolve(toolDir, '../../apps/mobile/assets/data/foods.db');
/** The data version again, as JSON the app bundles in its code, so it knows the bundled version without opening the file. */
const VERSION_OUT = path.resolve(toolDir, '../../apps/mobile/assets/data/foods-version.json');
const RETIRED = path.resolve(toolDir, '../../apps/mobile/src/data/retired-foods.json');
const CONCURRENCY = 4;

interface FoodList {
  _meta: { totalRecords: number };
  livsmedel: ApiFoodSummary[];
}

/** `--usda <dir>`: the folder holding the FoodData Central JSON downloads. */
function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** Meals on phones point at foods by id: one that goes away would count as nothing, so it needs a stand-in first. */
function assertNothingDropped(ids: readonly string[]) {
  if (!existsSync(OUT)) return;
  const db = new DatabaseSync(OUT, { readOnly: true });
  const keep = new Set([...ids, ...Object.keys(JSON.parse(readFileSync(RETIRED, 'utf8')) as object)]);
  const dropped = (db.prepare('SELECT id FROM foods').all() as { id: string }[]).filter((f) => !keep.has(f.id));
  db.close();
  if (dropped.length) throw new Error(`${dropped.length} foods would be dropped (${dropped.slice(0, 5).map((f) => f.id).join(', ')}, …): give each a stand-in in ${RETIRED}`);
}

async function main() {
  const usdaDir = argValue('--usda');
  const refresh = process.argv.includes('--refresh');
  const fetcher = createFetcher({ cacheDir: path.join(toolDir, '.cache'), refresh });
  const stats = newStats();

  const svList = await fetcher.json<FoodList>('/livsmedel?offset=0&limit=5000&sprak=1');
  const enList = await fetcher.json<FoodList>('/livsmedel?offset=0&limit=5000&sprak=2');
  const total = svList._meta.totalRecords;
  if (svList.livsmedel.length !== total || enList.livsmedel.length !== total) {
    throw new Error(`Expected ${total} foods, got sv=${svList.livsmedel.length} en=${enList.livsmedel.length}`);
  }
  const enNames = new Map(enList.livsmedel.map((f) => [f.nummer, f.namn]));

  let done = 0;
  const foods = await mapLimit(svList.livsmedel, CONCURRENCY, async (summary) => {
    const n = summary.nummer;
    const [nutrients, classSv, classEn] = await Promise.all([
      fetcher.json<ApiNutrientValue[]>(`/livsmedel/${n}/naringsvarden?sprak=2`),
      fetcher.json<ApiClassification[]>(`/livsmedel/${n}/klassificeringar?sprak=1`),
      fetcher.json<ApiClassification[]>(`/livsmedel/${n}/klassificeringar?sprak=2`),
    ]);
    const nameEn = enNames.get(n);
    if (!nameEn) throw new Error(`No English name for food ${n}`);
    if (++done % 200 === 0) console.log(`  ${done}/${total}`);
    return { summary, nameEn, nutrients, classSv, classEn };
  });

  const mapped: MappedFood[] = foods.map((f) => mapFood(f, stats));
  const lmvCount = mapped.length;

  if (usdaDir) {
    const { foundation, srLegacy } = loadUsda(path.resolve(usdaDir));
    const { kept, leftOut } = selectFoods(foundation, srLegacy);
    const translations = loadTranslations(TRANSLATIONS_FILE);
    const usdaStats = newUsdaStats();
    // A food without energy would count as nothing once linked (a Foundation mayonnaise lists only its fatty acids), so it is left out.
    const withEnergy = kept.map((f) => mapUsdaFood(f, translations, usdaStats)).filter((f) => f.per100g.ENERC_KCAL !== undefined);
    // A USDA food that a model judged to be a Livsmedelsverket food over again (find-twins.ts) is marked as its twin:
    // search offers each food once, with Swedish values, and a meal that already linked the USDA food keeps it.
    const twins = loadTwins();
    const usda = markTwins(mapped, withEnergy, twins);
    mapped.push(...usda);
    const unjudged = usda.filter((f) => !(f.id in twins)).length;
    console.log(`USDA: ${usda.filter((f) => f.twinOf).length} marked as twins of Livsmedelsverket foods${unjudged ? `, ${unjudged} not yet judged (run find-twins.ts)` : ''}`);
    const left = [...leftOut].map(([k, v]) => `${k}=${v}`).join(', ') || '(none)';
    console.log(`USDA: ${foundation.length} Foundation + ${srLegacy.length} SR Legacy read, ${kept.length} kept, left out: ${left}`);
    console.log(`USDA: Swedish name missing for ${usda.filter((f) => f.names.sv === null).length}, Swedish category missing for ${usda.filter((f) => f.names.sv !== null && !f.category.sv).length}`);
    console.log(`USDA: carbohydrate unknown (no fibre value) for ${usdaStats.carbUnknown}, energy from USDA's own figure for ${usdaStats.energyFromUsda}, no energy (left out) for ${usdaStats.energyMissing}, unit skips: ${[...usdaStats.unitSkips].map(([k, v]) => `${k}=${v}`).join(', ') || '(none)'}`);
  }
  // The date, plus a fingerprint of the content: the app replaces its copy whenever the version differs, so a second
  // build on the same day with other data must get another version, and an unchanged rebuild the same one.
  const fingerprint = createHash('sha256').update(JSON.stringify(mapped)).digest('hex').slice(0, 8);
  const dataVersion = `${new Date().toISOString().slice(0, 10)}+${fingerprint}`;
  assertNothingDropped(mapped.map((f) => f.id));
  writeFoodsDb(OUT, mapped, dataVersion, usdaDir ? { usdaAttribution: ATTRIBUTION_USDA } : {});
  // Bread kinds and everyday names, which a model gave once (tag-foods.ts, which also asks about new foods).
  writeFileSync(VERSION_OUT, JSON.stringify({ dataVersion: applyTags(OUT, loadTags()) }, null, 2) + '\n');

  const fmt = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v}`).join(', ') || '(none)';
  console.log(`Wrote ${OUT}: ${mapped.length} foods (${lmvCount} lmv), data_version ${dataVersion}`);
  console.log(`Skipped codes (no NutrientId): ${fmt(stats.skippedCodes)}`);
  console.log(`Unknown values omitted: ${fmt(stats.unknownValues)}`);
  console.log(`Value types seen: ${fmt(stats.valueTypes)}`);
  console.log(`Foods without sv category: ${mapped.slice(0, lmvCount).filter((f) => !f.category.sv).length}, en: ${mapped.slice(0, lmvCount).filter((f) => !f.category.en).length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
