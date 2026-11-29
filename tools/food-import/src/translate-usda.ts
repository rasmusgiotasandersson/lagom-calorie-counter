/**
 * Translates the kept USDA food names and categories into Swedish through OpenRouter and caches them in
 * data/usda-sv.json (committed), so a rebuild never pays twice. Only names without a cached translation are sent.
 *
 *   pnpm --filter @scc/food-import exec tsx src/translate-usda.ts --usda <dir> [--cap 0.30]
 *
 * The key is OPENROUTER_API_KEY from the environment or the git-ignored root .env; it is never printed.
 */
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapLimit } from './api';
import { selectFoods } from './usda';
import { TRANSLATIONS_FILE, loadTranslations, loadUsda } from './usda-load';

const MODEL = 'google/gemini-3.1-flash-lite';
const BATCH = 50;
const PARALLEL = 3;
const here = path.dirname(fileURLToPath(import.meta.url));

const SYSTEM =
  'You translate USDA food names into Swedish for a calorie-counting app. Translate each name to the natural Swedish name that a Swedish food ' +
  'composition database (Livsmedelsverket) would use, with the same order: the main food first, then the form or preparation. ' +
  'Examples: "Cheese, blue" -> "Ost, blåmögel"; "Spices, pepper, black" -> "Svartpeppar"; "Noodles, japanese, soba, cooked" -> "Sobanudlar, kokta". ' +
  'Keep words about preparation, form and fat content (raw, cooked, boiled, fried, canned, dried, low fat, with salt...). Do not add brands or ' +
  'anything not in the English name. The category is given only as context for ambiguous words. The input is a JSON list of {id, name, category}; ' +
  'answer with JSON only, one {id, sv} per input item, with the id copied unchanged.';

/** The OpenRouter key: env first, then the repo-root .env. */
function loadApiKey(): string {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  const text = readFileSync(path.resolve(here, '../../../.env'), 'utf8');
  for (const raw of text.split(/\r?\n/)) {
    const m = /^(?:export\s+)?OPENROUTER_API_KEY\s*=\s*(.*)$/.exec(raw.trim());
    if (m) {
      const v = m[1]!.replace(/^(["'])(.*)\1$/, '$2').trim();
      if (v) return v;
    }
  }
  throw new Error('OPENROUTER_API_KEY not found in the environment or the root .env');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Item {
  id: string;
  name: string;
  category: string;
}

async function callModel(key: string, items: readonly Item[]): Promise<{ translations: Map<string, string>; cost: number }> {
  const body = {
    model: MODEL,
    temperature: 0,
    usage: { include: true },
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: JSON.stringify(items) },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'translations',
        strict: true,
        schema: {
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
        },
      },
    },
  };
  let paid = 0;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { cost?: number } };
      paid += json.usage?.cost ?? 0;
      const parsed = JSON.parse(json.choices?.[0]?.message?.content ?? '') as { translations: { id: string; sv: string }[] };
      return { translations: new Map(parsed.translations.map((t) => [t.id, t.sv.trim()])), cost: paid };
    } catch (e) {
      if (attempt >= 4) throw e;
      await sleep(1000 * 2 ** attempt);
    }
  }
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
