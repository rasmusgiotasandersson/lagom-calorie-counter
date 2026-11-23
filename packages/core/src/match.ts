/**
 * Scoring how well a food name from the model matches a name in the food database, in the same language.
 *
 * Database names (Livsmedelsverket) put the main food first, then preparation, then accompaniments after "m." /
 * "w/" (with) and exclusions after "u." / "w/o" (without): "Potatis kokt", "Bakad potatis m. skagenröra sallad".
 * Model names are free word order: "kokt potatis", "boiled potatoes". So matching is by tokens, not strings:
 * - every word of the query should be found in the candidate (coverage), main-food words counting more than
 *   accompaniments, and a word the candidate explicitly excludes counting against it;
 * - the candidate should not be much more specific than the query (explained), so "Potatis kokt" beats
 *   "Potatis kokt m. smör" for "kokt potatis".
 * Word forms are matched loosely (potato/potatoes, kokt/kokta). Swedish compounds name what they are at the end:
 * "färskpotatis" is a kind of potatis, but "mjölkchoklad" is chocolate, not milk, so a compound matches a word
 * it ends with and never one it merely starts with. A compound in the query is also split against the candidate's
 * words: "kycklingfilé" covers "Kyckling bröstfilé". Words for how food is cut ("diced", "skivad") carry no
 * nutrition and are ignored. Pure and language-agnostic beyond the small word lists below.
 */

const WITH = new Set(['with', 'med', 'w']);
const WITHOUT = new Set(['without', 'utan']);
/** Words that say how food is cut or served; nutritionally irrelevant. */
const CUT = ['sliced', 'slices', 'slice', 'diced', 'chopped', 'cubed', 'pieces', 'piece', 'shredded', 'skivad', 'skivor', 'tärnad', 'hackad', 'bitar', 'strimlad'];
/** The database's word for the same preparation. */
const SYNONYMS: Readonly<Record<string, string>> = { cooked: 'boiled', tillagad: 'kokt' };
const STOP = new Set([...CUT, 'and', 'or', 'of', 'the', 'a', 'in', 'e', 'g', 'eg', 'approx', 'app', 'och', 'eller', 'el', 'ca', 'ex', 't', 'i', 'på', 'av', 'typ']);

function normalize(name: string): string {
  return name
    .toLowerCase()
    .replace(/\bw\/o\b/g, ' without ')
    .replace(/\bw\//g, ' with ')
    .replace(/(^|\s)u\.(?=\s|$)/g, ' utan ')
    .replace(/(^|\s)m\.(?=\s|$)/g, ' med ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export interface ParsedName {
  readonly head: readonly string[];
  readonly side: readonly string[];
  readonly excluded: readonly string[];
}

/** Split a name into main-food words, accompaniment words and excluded words. */
export function parseName(name: string): ParsedName {
  const head: string[] = [];
  const side: string[] = [];
  const excluded: string[] = [];
  let part: string[] = head;
  for (const tok of normalize(name).split(' ')) {
    if (!tok) continue;
    if (WITH.has(tok)) part = side;
    else if (WITHOUT.has(tok)) part = excluded;
    else if (!STOP.has(tok)) part.push(SYNONYMS[tok] ?? tok);
  }
  return { head, side, excluded };
}

const stem = (t: string) => t.replace(/(oes|es|ar|er|or|na|en|et|a|s)$/u, '');

/** 1 for the same word, a little less for related forms and compounds, 0 otherwise. */
export function wordMatch(a: string, b: string): number {
  if (a === b) return 1;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length >= 3 && stem(short) === stem(long)) return 0.95;
  // An inflection adds a short ending: potato / potatoes, kokt / kokta. A longer addition is a compound
  // ("mjölkchoklad"), whose meaning is its last part, so it does not match its first part.
  if (short.length >= 4 && long.startsWith(short) && long.length - short.length <= 3) return 0.85;
  // A compound matches the word it ends with: färskpotatis is a kind of potatis. The added part must be a real
  // word (3+ letters), which also rules out negations: "uncooked" is not "cooked", "okokt" is not "kokt".
  if (short.length >= 4 && long.endsWith(short) && long.length - short.length >= 3) return 0.8;
  return 0;
}

const best = (word: string, pool: readonly string[]) => pool.reduce((m, p) => Math.max(m, wordMatch(word, p)), 0);

/** Split a query compound against the candidate's words: "kycklingfilé" → "kyckling" + "filé" when the candidate has "kyckling". */
function splitCompounds(words: readonly string[], candidateWords: readonly string[]): string[] {
  return words.flatMap((w) => {
    for (const c of candidateWords) {
      if (c.length >= 4 && w.length - c.length >= 3 && w.startsWith(c)) return [c, w.slice(c.length)];
    }
    return [w];
  });
}

/** 0..1, higher is a better match of `query` (e.g. from the model) to `candidate` (a database name). */
export function nameMatchScore(query: string, candidate: string): number {
  const q = parseName(query);
  const c = parseName(candidate);
  const qWords = splitCompounds([...q.head, ...q.side], [...c.head, ...c.side]);
  if (qWords.length === 0 || c.head.length + c.side.length === 0) return 0;

  let covered = 0;
  for (const w of qWords) {
    const inHead = best(w, c.head);
    const inSide = 0.5 * best(w, c.side);
    const contradicted = best(w, c.excluded) > 0 ? 0.5 : 0;
    covered += Math.max(inHead, inSide) - contradicted;
  }
  const coverage = Math.max(0, covered / qWords.length);

  // How much of the candidate the query accounts for; accompaniments weigh half, so extras cost less than a
  // different main food.
  const cWeights = [...c.head.map((w) => [w, 1] as const), ...c.side.map((w) => [w, 0.5] as const)];
  const total = cWeights.reduce((s, [, wt]) => s + wt, 0);
  const explained = cWeights.reduce((s, [w, wt]) => s + wt * best(w, qWords), 0) / total;

  return 0.7 * coverage + 0.3 * explained;
}

/** Below this, a match is not trusted enough to pick automatically; the user chooses instead. */
export const AUTO_MATCH_THRESHOLD = 0.6;
