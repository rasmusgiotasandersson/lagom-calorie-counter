/**
 * Which USDA foods are a Livsmedelsverket food over again, decided by a model once and cached in data/usda-twins.json
 * (committed), which the import applies (`twin_of`). Code only fetches candidates: the Livsmedelsverket foods closest in
 * meaning to each USDA food, by embeddings of the English name and category (both sources publish English names). The
 * model judges sameness, which no rule over the words can do.
 *
 *   pnpm --filter @scc/food-import exec tsx src/find-twins.ts [--model <id>] [--effort low] [--cap 1.0] [--sample 200 --out <file>]
 *   pnpm --filter @scc/food-import exec tsx src/find-twins.ts --recheck [--cap 0.3]
 *
 * Reads the built foods.db. Only USDA foods without a cached answer are sent. The key is never printed.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { mapLimit } from './api';
import { chatJson, embed, loadApiKey } from './openrouter';
import { TWINS_FILE, type TwinsFile } from './twins';

const here = path.dirname(fileURLToPath(import.meta.url));
const DB = path.resolve(here, '../../../apps/mobile/assets/data/foods.db');
const CACHE = path.resolve(here, '../.cache');
const EMBED_MODEL = 'openai/text-embedding-3-small';
const CANDIDATES = 8;
const BATCH = 20;
const PARALLEL = 2;

export const TWIN_SYSTEM = `You deduplicate the food database of a calorie-counting app. It holds Swedish foods (Livsmedelsverket) and, to fill the gaps, US foods (USDA). For each US food, decide whether one of its Swedish candidates is the same food, so the app should offer only the Swedish one.

The same food means a person logging what they ate would not care which of the two they picked: the same food or dish, the same species or variety where varieties differ in nutrients, the same part or cut, the same state (raw, boiled, fried, roasted, dried, canned, frozen, cooked from dry), and the same fat, sugar or salt level where either name states one.
- Words that do not change what the food is do not stop a match: "raw" where the Swedish name leaves it unsaid, "mature seeds" for dried beans, "all varieties", "fresh".
- A broader or different Swedish food is not a twin. Keep the US food when it names a specific variety, cut, organ or product that the Swedish one does not: cheddar is not a generic hard cheese, capon is not chicken, pig liver is not pork, roasted cashews are not raw ones, blue cornmeal is not yellow.
- Different countries' analyses of the same food give somewhat different values; that is no reason to keep both. Very different values usually mean the foods differ, but similar values never make two foods the same.
- When unsure, answer null.

The input is a JSON list of US foods, each with its candidates. Values are per 100 g: kcal, protein, fat, available carbohydrate, fibre. Answer with JSON only: one {id, twin} per US food, the id copied unchanged, twin the id of the Swedish food it is, or null.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['answers'],
  properties: {
    answers: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'twin'],
        properties: { id: { type: 'string' }, twin: { type: ['string', 'null'] } },
      },
    },
  },
};

interface Row {
  id: string;
  source: string;
  per100g: string;
  en: string | null;
  en_category: string | null;
  sv: string | null;
}

interface Food {
  id: string;
  en: string;
  sv: string;
  category: string;
  values: string;
}

const round = (x: number | undefined) => (x === undefined ? '?' : x >= 10 ? Math.round(x).toString() : x.toFixed(1));

function readFoods(): { lmv: Food[]; usda: Food[] } {
  const db = new DatabaseSync(DB, { readOnly: true });
  const rows = db
    .prepare(
      `SELECT f.id, f.source, f.per100g, en.name AS en, en.category AS en_category, sv.name AS sv FROM foods f
       LEFT JOIN food_names en ON en.food_id = f.id AND en.locale = 'en' LEFT JOIN food_names sv ON sv.food_id = f.id AND sv.locale = 'sv'`,
    )
    .all() as unknown as Row[];
  db.close();
  const foods = rows.map((r) => {
    const n = JSON.parse(r.per100g) as Record<string, number>;
    const values = [n.ENERC_KCAL, n.PROT, n.FAT, n.CHO, n.FIBT].map(round).join(' / ');
    return { id: r.id, source: r.source, food: { id: r.id, en: r.en ?? '', sv: r.sv ?? '', category: r.en_category ?? '', values } };
  });
  return { lmv: foods.filter((f) => f.source === 'lmv').map((f) => f.food), usda: foods.filter((f) => f.source === 'usda').map((f) => f.food) };
}

/** Vectors for the foods, cached by id and text in the git-ignored .cache, so a rerun pays only for what is new. */
async function vectors(key: string, foods: readonly Food[]): Promise<{ byId: Map<string, Float32Array>; cost: number }> {
  mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, `embeddings-${EMBED_MODEL.replace(/\W/g, '_')}.json`);
  const cached: Record<string, { text: string; v: number[] }> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const text = (f: Food) => `${f.en} (${f.category})`;
  const todo = foods.filter((f) => cached[f.id]?.text !== text(f));
  let cost = 0;
  for (let i = 0; i < todo.length; i += 500) {
    const chunk = todo.slice(i, i + 500);
    const r = await embed(key, EMBED_MODEL, chunk.map(text));
    cost += r.cost;
    chunk.forEach((f, j) => (cached[f.id] = { text: text(f), v: r.value[j]! }));
  }
  if (todo.length) writeFileSync(file, JSON.stringify(cached));
  const byId = new Map<string, Float32Array>();
  for (const f of foods) {
    const v = Float32Array.from(cached[f.id]!.v);
    let norm = 0;
    for (const x of v) norm += x * x;
    norm = Math.sqrt(norm);
    byId.set(f.id, v.map((x) => x / norm));
  }
  return { byId, cost };
}

function nearest(v: Float32Array, lmv: readonly Food[], vs: Map<string, Float32Array>, k: number): Food[] {
  const scored = lmv.map((f) => {
    const w = vs.get(f.id)!;
    let dot = 0;
    for (let i = 0; i < v.length; i++) dot += v[i]! * w[i]!;
    return { f, dot };
  });
  return scored.sort((a, b) => b.dot - a.dot).slice(0, k).map((s) => s.f);
}

/** A fixed pseudo-random sample, the same on every run, so two models can be compared on the same foods. */
function sample<T>(xs: readonly T[], n: number): T[] {
  let seed = 7;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  return [...xs].map((x) => ({ x, r: rand() })).sort((a, b) => a.r - b.r).slice(0, n).map((s) => s.x);
}

async function main() {
  const argv = process.argv;
  const arg = (n: string) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : undefined);
  const model = arg('--model') ?? 'google/gemini-3.8-flash';
  const effort = arg('--effort') ?? 'low';
  const cap = Number(arg('--cap') ?? '1.0');
  const sampleSize = arg('--sample') ? Number(arg('--sample')) : undefined;
  const out = arg('--out') ? path.resolve(arg('--out')!) : TWINS_FILE;

  const { lmv, usda } = readFoods();
  const key = loadApiKey();
  const { byId, cost: embedCost } = await vectors(key, [...lmv, ...usda]);
  let spent = embedCost;

  // The file records who judged, effort included, so answers of two settings are never mixed.
  const label = effort ? `${model}, reasoning ${effort}` : model;
  const cache: TwinsFile = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : { model: label, twins: {} };
  if (cache.model !== label) throw new Error(`${out} holds answers from ${cache.model}; pass that model or another --out`);
  const save = () => {
    const sort = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })));
    const file: TwinsFile = { model: label, twins: sort(cache.twins), ...(cache.rechecked ? { rechecked: sort(cache.rechecked) } : {}) };
    writeFileSync(`${out}.tmp`, JSON.stringify(file, null, 1) + '\n');
    renameSync(`${out}.tmp`, out);
  };

  if (argv.includes('--recheck')) return recheck(key, model, cap, lmv, usda, cache, save);

  const pool = sampleSize ? sample(usda, sampleSize) : usda;
  const todo = pool.filter((f) => !(f.id in cache.twins));
  console.log(`${pool.length} USDA foods, ${todo.length} to judge with ${model}; embeddings $${embedCost.toFixed(4)}`);
  const lmvIds = new Set(lmv.map((f) => f.id));

  const batches: Food[][] = [];
  for (let i = 0; i < todo.length; i += BATCH) batches.push(todo.slice(i, i + BATCH));
  let done = 0;
  let stopped = false;
  await mapLimit(batches, PARALLEL, async (batch) => {
    if (spent >= cap) return void (stopped = true);
    const items = batch.map((f) => ({
      id: f.id,
      name: f.en,
      sv: f.sv,
      category: f.category,
      per100g: f.values,
      candidates: nearest(byId.get(f.id)!, lmv, byId, CANDIDATES).map((c) => ({ id: c.id, name: c.en, sv: c.sv, per100g: c.values })),
    }));
    const r = await chatJson<{ answers: { id: string; twin: string | null }[] }>(key, model, TWIN_SYSTEM, JSON.stringify(items), 'twins', SCHEMA, { reasoning: { effort } });
    spent += r.cost;
    const allowed = new Map(items.map((i) => [i.id, new Set(i.candidates.map((c) => c.id))]));
    for (const a of r.value.answers) {
      if (!allowed.has(a.id)) continue;
      // Only one of the offered candidates counts; anything else is the model making up an id.
      cache.twins[a.id] = a.twin && allowed.get(a.id)!.has(a.twin) && lmvIds.has(a.twin) ? a.twin : null;
    }
    save();
    if (++done % 10 === 0) console.log(`  ${done}/${batches.length} batches, spent $${spent.toFixed(4)}`);
  });
  const twins = Object.values(cache.twins).filter((t) => t !== null).length;
  console.log(`Spent $${spent.toFixed(4)} (cap $${cap})${stopped ? ', stopped at the cap' : ''}; ${twins} twins of ${Object.keys(cache.twins).length} judged`);
}

export const RECHECK_SYSTEM = `You check a food database's deduplication for a calorie-counting app. Each pair is a US food (USDA) and the Swedish food (Livsmedelsverket) it was judged to repeat, so the app would offer only the Swedish one. Their energy differs by more than 30%. Decide whether they really are the same food, and the difference only comes from two countries' analyses, or whether it shows they differ in what the food is: the part or cut, fat left on ("separable lean and fat" against lean only), fat, sugar or salt level, variety, state (raw, cooked, dried, concentrate), or recipe. Values are per 100 g: kcal, protein, fat, available carbohydrate, fibre. Answer with JSON only: one {id, same} per pair, the id copied unchanged, same true only when a person logging the US food would get a fair value from the Swedish one.`;

const RECHECK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['answers'],
  properties: {
    answers: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['id', 'same'], properties: { id: { type: 'string' }, same: { type: 'boolean' } } },
    },
  },
};

/** Energy more than 30% (and 10 kcal) apart: the pairs worth a second, closer look. */
const farApart = (a: number, b: number) => Math.abs(a - b) > 10 && Math.max(a, b) > 1.3 * Math.min(a, b);

/**
 * `--recheck`: every twin whose energy is far from its Swedish food's goes back to the model at full reasoning, ten
 * pairs a call; a pair it does not confirm stops being a twin. Code only picks which pairs to ask.
 */
async function recheck(key: string, model: string, cap: number, lmv: readonly Food[], usda: readonly Food[], cache: TwinsFile, save: () => void) {
  const byId = new Map([...lmv, ...usda].map((f) => [f.id, f]));
  const kcal = (f: Food) => Number(f.values.split(' / ')[0]) || 0;
  const rechecked: Record<string, boolean> = (cache.rechecked ??= {});
  const todo = Object.entries(cache.twins).filter(
    (e): e is [string, string] => !!e[1] && !(e[0] in rechecked) && byId.has(e[0]) && byId.has(e[1]) && farApart(kcal(byId.get(e[0])!), kcal(byId.get(e[1])!)),
  );
  console.log(`${todo.length} twins far apart in energy to recheck with ${model}`);
  let spent = 0;
  let stopped = false;
  const batches: [string, string][][] = [];
  for (let i = 0; i < todo.length; i += 10) batches.push(todo.slice(i, i + 10));
  await mapLimit(batches, PARALLEL, async (batch) => {
    if (spent >= cap) return void (stopped = true);
    const items = batch.map(([u, l]) => {
      const us = byId.get(u)!;
      const sv = byId.get(l)!;
      return { id: u, us: { name: us.en, category: us.category, per100g: us.values }, swedish: { name: sv.en, sv: sv.sv, per100g: sv.values } };
    });
    const r = await chatJson<{ answers: { id: string; same: boolean }[] }>(key, model, RECHECK_SYSTEM, JSON.stringify(items), 'recheck', RECHECK_SCHEMA);
    spent += r.cost;
    for (const a of r.value.answers) {
      if (!(a.id in cache.twins)) continue;
      rechecked[a.id] = a.same;
      if (!a.same) cache.twins[a.id] = null;
    }
    save();
  });
  const undone = Object.values(rechecked).filter((v) => !v).length;
  console.log(`Spent $${spent.toFixed(4)} (cap $${cap})${stopped ? ', stopped at the cap' : ''}; ${undone} of ${Object.keys(rechecked).length} rechecked twins undone`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
