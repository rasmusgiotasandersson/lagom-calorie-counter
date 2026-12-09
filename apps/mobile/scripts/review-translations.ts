// CLI: pnpm --filter @scc/mobile i18n:review [--apply] [--all] [--cap <usd>] [--model <id>] [--dry]
// Has a model review the Swedish (and any other) interface text and records what passed in reviewed.json.
// Paid: one OpenRouter call per batch of 40 strings. Stops before a batch once the spend has reached the cap.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import glossary from '../src/i18n/glossary.json';
import { source } from '../src/i18n/source';
import type { ReviewedRecord } from '../src/i18n/checks';
import {
  batch,
  judge,
  pruneRecord,
  recordReviewed,
  selectItems,
  serializeLocale,
  type ModelAnswer,
  type ReviewItem,
} from './review-lib';

const here = dirname(fileURLToPath(import.meta.url));
const i18nDir = join(here, '..', 'src', 'i18n');
const localesDir = join(i18nDir, 'locales');
const reviewedPath = join(i18nDir, 'reviewed.json');
const envPath = join(here, '..', '..', '..', '.env');
const BATCH_SIZE = 40;
const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

const LANGUAGE_NAMES: Record<string, string> = { sv: 'Swedish' };

export function systemPrompt(language: string): string {
  return `You review the ${language} interface text of a calorie and nutrition tracking phone app. The ${language} was written by translators from the English source.

For each string, check:
1. Spelling and typos. A form a dictionary may allow but that a native reader would take for a mistake (a rare inflection such as Swedish "minimet" for "minimum") counts as an error.
2. Grammar: gender and agreement (for Swedish en/ett), definite and plural forms, verb forms, word order, and compound words written together as the language requires (writing a compound as separate words, "särskrivning" in Swedish, is an error).
3. That it reads as natural, idiomatic app text a native speaker would write: sentence case, the app addresses the user as "du" (Swedish), and the usual UI conventions of the language (for Swedish, for example "Spara", "Avbryt").
4. That the meaning matches the English, given the note. The note says where the string appears and what it refers to.
5. That glossary terms use their fixed translation.
6. That {{placeholders}} are kept exactly as in the English, with the same names.
7. That any length limit stated in the note is respected.

Report only real errors and clearly unnatural wording, not matters of taste. If a string is acceptable, mark it ok even if you would have phrased it differently. When there is a problem, describe it briefly in English in "problem" and give a corrected string in "suggestion" that changes as little as possible. Keep {{placeholders}} unchanged in the suggestion. When a string is ok, leave "problem" and "suggestion" empty.

Answer with one entry per input item, using the same key, in the same order.`;
}

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'ok', 'problem', 'suggestion'],
        properties: {
          key: { type: 'string' },
          ok: { type: 'boolean' },
          problem: { type: 'string' },
          suggestion: { type: 'string' },
        },
      },
    },
  },
};

function parseEnvValue(text: string, name: string): string | undefined {
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m || m[1] !== name) continue;
    return m[2]!.replace(/^(["'])(.*)\1$/, '$2').trim() || undefined;
  }
  return undefined;
}

function loadApiKey(): string | undefined {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  try {
    return parseEnvValue(readFileSync(envPath, 'utf8'), 'OPENROUTER_API_KEY');
  } catch {
    return undefined;
  }
}

function parseArgs(argv: string[]) {
  const opts = { apply: false, all: false, dry: false, cap: 0.3, model: 'anthropic/claude-sonnet-5.5' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--apply') opts.apply = true;
    else if (a === '--all') opts.all = true;
    else if (a === '--dry') opts.dry = true;
    else if (a === '--cap') opts.cap = Number(argv[++i]);
    else if (a === '--model') opts.model = argv[++i] ?? '';
    else throw new Error(`unknown argument ${a}`);
  }
  if (!Number.isFinite(opts.cap) || opts.cap <= 0) throw new Error('--cap needs a positive number of USD');
  if (!opts.model) throw new Error('--model needs a model id');
  return opts;
}

async function review(
  apiKey: string,
  model: string,
  locale: string,
  items: ReviewItem[],
): Promise<{ answers: ModelAnswer[]; cost: number }> {
  const terms = Object.entries(glossary).map(([term, g]) => ({
    term,
    note: g.note,
    translation: (g.translations as Record<string, string>)[locale],
  }));
  const user = `Glossary (term, note, fixed ${locale} translation):\n${JSON.stringify(terms, null, 2)}\n\nStrings to review:\n${JSON.stringify(items, null, 2)}`;
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      temperature: 0,
      usage: { include: true },
      messages: [
        { role: 'system', content: systemPrompt(LANGUAGE_NAMES[locale] ?? locale) },
        { role: 'user', content: user },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'translation_review', strict: true, schema } },
    }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    choices?: { message?: { content?: string } }[];
    usage?: { cost?: number };
    error?: { message?: string };
  };
  const cost = body.usage?.cost ?? 0;
  if (!res.ok) {
    throw Object.assign(new Error(`OpenRouter ${res.status}: ${body.error?.message ?? 'request failed'}`), { cost });
  }
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw Object.assign(new Error('OpenRouter returned no content'), { cost });
  try {
    return { answers: (JSON.parse(content) as { items: ModelAnswer[] }).items, cost };
  } catch {
    throw Object.assign(new Error('OpenRouter returned unparseable JSON'), { cost });
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const locales = readdirSync(localesDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .sort();
  const files: Record<string, Record<string, string>> = {};
  for (const l of locales) files[l] = JSON.parse(readFileSync(join(localesDir, `${l}.json`), 'utf8'));
  let reviewed: ReviewedRecord = JSON.parse(readFileSync(reviewedPath, 'utf8'));
  const saveReviewed = () => writeFileSync(reviewedPath, JSON.stringify(pruneRecord(reviewed, source), null, 2) + '\n');

  const plans = locales.map((l) => ({ locale: l, items: selectItems(source, files[l]!, reviewed[l], opts.all) }));
  const total = plans.reduce((n, p) => n + p.items.length, 0);

  if (opts.dry) {
    for (const p of plans) {
      console.log(`${p.locale}: ${p.items.length} string(s) would be reviewed in ${batch(p.items, BATCH_SIZE).length} batch(es)`);
      for (const i of p.items) console.log(`  ${i.key}`);
    }
    return;
  }
  if (total === 0) {
    saveReviewed();
    console.log('Nothing to review.');
    return;
  }
  const apiKey = loadApiKey();
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is not set (environment or repo-root .env)');

  let spent = 0;
  let unresolved = 0;
  let stopped = false;
  for (const { locale, items } of plans) {
    if (stopped) break;
    const batches = batch(items, BATCH_SIZE);
    for (const [n, group] of batches.entries()) {
      if (spent >= opts.cap) {
        console.log(`Spend $${spent.toFixed(4)} reached the cap $${opts.cap.toFixed(2)}; stopping before ${locale} batch ${n + 1}.`);
        unresolved += batches.slice(n).reduce((s, b) => s + b.length, 0);
        stopped = true;
        break;
      }
      let answers: ModelAnswer[];
      try {
        const r = await review(apiKey, opts.model, locale, group);
        answers = r.answers;
        spent += r.cost;
        console.log(`${locale} batch ${n + 1}/${batches.length}: $${r.cost.toFixed(4)} (total $${spent.toFixed(4)})`);
      } catch (e) {
        spent += (e as { cost?: number }).cost ?? 0;
        console.error(`${locale} batch ${n + 1}/${batches.length} failed: ${(e as Error).message}`);
        unresolved += group.length;
        continue;
      }
      const byKey = new Map(answers.map((a) => [a.key, a]));
      let changed = false;
      for (const item of group) {
        const out = judge(item, byKey.get(item.key), opts.apply);
        if (out.kind === 'ok') {
          reviewed = recordReviewed(reviewed, locale, source, item.key, item.translation);
        } else if (out.kind === 'fixed') {
          console.log(`${locale} "${item.key}" corrected:\n  was: ${item.translation}\n  now: ${out.text}\n  why: ${byKey.get(item.key)!.problem}`);
          files[locale]![item.key] = out.text;
          reviewed = recordReviewed(reviewed, locale, source, item.key, out.text);
          changed = true;
        } else if (out.kind === 'problem') {
          unresolved++;
          const why = out.reason ? `\n  not applied: ${out.reason}` : '';
          console.log(`${locale} "${item.key}" has a problem:\n  text:       ${item.translation}\n  problem:    ${out.problem}\n  suggestion: ${out.suggestion || '(none)'}${why}`);
        } else {
          unresolved++;
          console.log(`${locale} "${item.key}" was left out of the model's answer; not recorded.`);
        }
      }
      if (changed) writeFileSync(join(localesDir, `${locale}.json`), serializeLocale(files[locale]!));
      saveReviewed();
    }
  }
  console.log(`Total spend $${spent.toFixed(4)} (cap $${opts.cap.toFixed(2)}), ${unresolved} string(s) still unreviewed or with problems.`);
  if (unresolved > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
