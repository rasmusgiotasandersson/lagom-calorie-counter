/**
 * One pass of a model over the database: what kind of bread each bread is, and the everyday names of each
 * Livsmedelsverket food. Judgements of meaning, made once; the answers are committed (data/food-tags.json) and
 * written into foods.db by apply-tags.ts. Saved after every batch, so a stop keeps what was paid for, and only
 * foods without an answer are asked about.
 *
 *   pnpm --filter @scc/food-import exec tsx src/tag-foods.ts [--cap 1.50]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { mapLimit } from './api';
import { chatJson, loadApiKey } from './openrouter';
import { TAGS_FILE, loadTags, type FoodTags } from './tags';

const here = path.dirname(fileURLToPath(import.meta.url));
const DB = path.resolve(here, '../../../apps/mobile/assets/data/foods.db');
const MODEL = 'google/gemini-3.1-flash-lite';
const BATCH = 30;

const SYSTEM = [
  'You describe foods of a food composition database, for a nutrition-tracking app used in Swedish. For each numbered food answer:',
  '- bread: true only if the food is itself a bread: a loaf, sliced bread, a roll, flatbread, tortilla, crispbread or rusk, plain or with things baked into the dough. False for sandwiches and other dishes with bread, for pastry, sweet buns, biscuits, dough and flour.',
  '- texture: for bread, "crisp" (crispbread, rusk, melba toast, crisp rolls) or "soft" (also toasted soft bread). "" when not bread or the name covers both.',
  '- grain: for bread, "white" (mainly refined wheat) or "coarse" (mainly wholemeal, wholegrain, rye or bran). "" when not bread or the name does not tell.',
  '- shape: for soft bread, "flat" (flatbread such as tunnbröd, polarbröd, pita, tortilla, naan) or "loaf" (a loaf, its slices, rolls, baguette). "" otherwise.',
  '- names: only for a food marked (names): up to 4 Swedish everyday words or phrases that a person would say or write for exactly this food and that its name does not already contain, such as "rostbröd" for a white sliced loaf of the formfranska kind. Never a broader word (bread, cheese, fish), never another food, a variety or a brand. [] when its name is what people call it. For other foods [].',
  'Answer with JSON only, matching the schema.',
].join('\n');

const word = (values: readonly string[]) => ({ type: 'string', enum: values });
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['foods'],
  properties: {
    foods: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['number', 'bread', 'texture', 'grain', 'shape', 'names'],
        properties: {
          number: { type: 'integer' },
          bread: { type: 'boolean' },
          texture: word(['crisp', 'soft', '']),
          grain: word(['white', 'coarse', '']),
          shape: word(['flat', 'loaf', '']),
          names: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
};

interface Answer {
  foods: { number: number; bread: boolean; texture: string; grain: string; shape: string; names: string[] }[];
}

interface Row {
  id: string;
  sv: string;
  en: string | null;
  category: string | null;
}

async function main() {
  const i = process.argv.indexOf('--cap');
  const cap = i >= 0 ? Number(process.argv[i + 1]) : 1.5;
  const db = new DatabaseSync(DB, { readOnly: true });
  const rows = db
    .prepare(
      `SELECT f.id AS id, sv.name AS sv, en.name AS en, sv.category AS category FROM foods f
       JOIN food_names sv ON sv.food_id = f.id AND sv.locale = 'sv'
       LEFT JOIN food_names en ON en.food_id = f.id AND en.locale = 'en'
       WHERE f.twin_of IS NULL ORDER BY f.id`,
    )
    .all() as unknown as Row[];
  db.close();
  const tags: Record<string, FoodTags> = existsSync(TAGS_FILE) ? loadTags() : {};
  const todo = rows.filter((r) => !(r.id in tags));
  const batches: Row[][] = [];
  for (let k = 0; k < todo.length; k += BATCH) batches.push(todo.slice(k, k + BATCH));
  const key = loadApiKey();
  let spent = 0;
  let done = 0;
  console.log(`${todo.length} of ${rows.length} foods to ask about, ${batches.length} calls, cap $${cap}`);
  await mapLimit(batches, 6, async (batch) => {
    if (spent >= cap) return;
    const user = batch.map((r, k) => `${k + 1}. ${r.sv}${r.en ? ` / ${r.en}` : ''}${r.category ? ` [${r.category}]` : ''}${r.id.startsWith('lmv:') ? ' (names)' : ''}`).join('\n');
    const { value, cost } = await chatJson<Answer>(key, MODEL, SYSTEM, user, 'food_tags', SCHEMA);
    spent += cost;
    for (const a of value.foods) {
      const row = batch[a.number - 1];
      if (!row) continue;
      const bread = a.bread ? { ...(a.texture ? { texture: a.texture } : {}), ...(a.grain ? { grain: a.grain } : {}), ...(a.shape ? { shape: a.shape } : {}) } : {};
      const names = row.id.startsWith('lmv:') ? a.names.map((n) => n.trim()).filter((n) => n && n.toLowerCase() !== row.sv.toLowerCase()).slice(0, 4) : [];
      tags[row.id] = { ...(Object.keys(bread).length ? { bread: bread as NonNullable<FoodTags['bread']> } : {}), ...(names.length ? { sv: names } : {}) };
    }
    writeFileSync(TAGS_FILE, `{\n${Object.keys(tags).sort().map((id) => `${JSON.stringify(id)}: ${JSON.stringify(tags[id])}`).join(',\n')}\n}\n`);
    if (++done % 25 === 0) console.log(`  ${done}/${batches.length}, $${spent.toFixed(3)}`);
  });
  console.log(`Spent $${spent.toFixed(3)}; ${Object.keys(tags).length} of ${rows.length} answered`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
