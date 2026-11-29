/**
 * Translates the kept USDA food names and categories into Swedish through OpenRouter and caches them in
 * data/usda-sv.json (committed), so a rebuild never pays twice. Only names without a cached translation are sent.
 *
 *   pnpm --filter @scc/food-import exec tsx src/translate-usda.ts --usda <dir> [--cap 0.30]
 *
 * The key is OPENROUTER_API_KEY from the environment or the git-ignored root .env; it is never printed.
 */
import { renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { mapLimit } from './api';
import { chatJson, loadApiKey } from './openrouter';
import { selectFoods } from './usda';
import { TRANSLATIONS_FILE, loadTranslations, loadUsda } from './usda-load';

const MODEL = 'google/gemini-3.1-flash-lite';
const BATCH = 50;
const PARALLEL = 3;

const SYSTEM =
  'You translate USDA food names into Swedish for a calorie-counting app. Translate each name to the natural Swedish name that a Swedish food ' +
  'composition database (Livsmedelsverket) would use, with the same order: the main food first, then the form or preparation. ' +
  'Examples: "Cheese, blue" -> "Ost, blåmögel"; "Spices, pepper, black" -> "Svartpeppar"; "Noodles, japanese, soba, cooked" -> "Sobanudlar, kokta". ' +
  'Keep words about preparation, form and fat content (raw, cooked, boiled, fried, canned, dried, low fat, with salt...). Do not add brands or ' +
  'anything not in the English name. The category is given only as context for ambiguous words. The input is a JSON list of {id, name, category}; ' +
  'answer with JSON only, one {id, sv} per input item, with the id copied unchanged.';

interface Item {
  id: string;
  name: string;
  category: string;
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['translations'],
  properties: {
    translations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'sv'],
        properties: { id: { type: 'string' }, sv: { type: 'string' } },
      },
    },
  },
};

async function callModel(key: string, items: readonly Item[]): Promise<{ translations: Map<string, string>; cost: number }> {
  const r = await chatJson<{ translations: { id: string; sv: string }[] }>(key, MODEL, SYSTEM, JSON.stringify(items), 'translations', SCHEMA);
  return { translations: new Map(r.value.translations.map((t) => [t.id, t.sv.trim()])), cost: r.cost };
}

async function main() {
  const argv = process.argv;
  const arg = (n: string) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : undefined);
  const usdaDir = arg('--usda');
  if (!usdaDir) throw new Error('Pass --usda <dir>');
  const cap = Number(arg('--cap') ?? '0.30');

  const { foundation, srLegacy } = loadUsda(path.resolve(usdaDir));
  const { kept } = selectFoods(foundation, srLegacy);
  const loaded = loadTranslations(TRANSLATIONS_FILE);
  const cache = { names: { ...loaded.names }, categories: { ...loaded.categories } };

  const save = () => {
    const sorted = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })));
    const tmp = `${TRANSLATIONS_FILE}.tmp`;
    writeFileSync(tmp, JSON.stringify({ model: MODEL, names: sorted(cache.names), categories: sorted(cache.categories) }, null, 1) + '\n');
    renameSync(tmp, TRANSLATIONS_FILE);
  };

  const categories = [...new Set(kept.map((f) => f.foodCategory?.description?.trim()).filter((c): c is string => !!c))];
  const todoCategories = categories.filter((c) => !cache.categories[c]);
  const todo: Item[] = kept
    .filter((f) => cache.names[String(f.fdcId)]?.en !== f.description.trim())
    .map((f) => ({ id: String(f.fdcId), name: f.description.trim(), category: f.foodCategory?.description?.trim() ?? '' }));
  console.log(`${kept.length} foods, ${todo.length} names and ${todoCategories.length} categories to translate`);

  const key = loadApiKey();
  let spent = 0;
  let stopped = false;

  if (todoCategories.length > 0) {
    const r = await callModel(key, todoCategories.map((c) => ({ id: c, name: c, category: 'food category' })));
    spent += r.cost;
    for (const c of todoCategories) {
      const sv = r.translations.get(c);
      if (sv) cache.categories[c] = sv;
    }
    save();
  }

  const batches: Item[][] = [];
  for (let i = 0; i < todo.length; i += BATCH) batches.push(todo.slice(i, i + BATCH));
  let done = 0;
  await mapLimit(batches, PARALLEL, async (batch) => {
    if (spent >= cap) {
      stopped = true;
      return;
    }
    const r = await callModel(key, batch);
    spent += r.cost;
    for (const item of batch) {
      const sv = r.translations.get(item.id);
      if (sv) cache.names[item.id] = { en: item.name, sv };
    }
    save();
    if (++done % 10 === 0) console.log(`  ${done}/${batches.length} batches, spent $${spent.toFixed(4)}`);
  });
  const missing = kept.filter((f) => cache.names[String(f.fdcId)]?.en !== f.description.trim()).length;
  console.log(`Spent $${spent.toFixed(4)} (cap $${cap})${stopped ? ', stopped at the cap' : ''}; ${missing} names still untranslated`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
