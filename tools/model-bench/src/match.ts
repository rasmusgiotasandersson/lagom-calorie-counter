/**
 * Fuzzy matching of free-text food names (the model's items) against Nutrition5k ingredient names.
 *
 * Method: lowercase, keep letters, split into tokens, drop cooking/filler words (cooked, fried, with...), naively
 * singularise (eggs -> egg, tomatoes -> tomato). Score of two names = max(Jaccard(tokens), 0.8 * containment) where
 * containment = |A and B| / min(|A|, |B|), so "scrambled eggs" still reaches "egg" but "white rice" does not reach
 * "white bread". A match needs score >= MATCH_THRESHOLD. The best candidate wins; ties go to the shorter name, then
 * alphabetically, so results are deterministic.
 */

export const MATCH_THRESHOLD = 0.5;

const STOP = new Set([
  'a', 'an', 'the', 'of', 'and', 'with', 'in', 'on', 'or', 'for', 'style',
  'cooked', 'boiled', 'fried', 'raw', 'fresh', 'sliced', 'chopped', 'diced', 'steamed', 'baked', 'roasted',
  'grilled', 'pan', 'deep', 'plain', 'mixed',
]);

function singular(t: string): string {
  if (t.length > 4 && t.endsWith('ies')) return t.slice(0, -3) + 'y';
  if (t.length > 4 && /(oes|ches|shes|sses|xes)$/.test(t)) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

export function tokens(name: string): string[] {
  const out = name
    .toLowerCase()
    .replace(/[^\p{L}]+/gu, ' ')
    .split(' ')
    .filter((t) => t !== '' && !STOP.has(t))
    .map(singular);
  return [...new Set(out)];
}

export function nameScore(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  const inter = a.filter((t) => setB.has(t)).length;
  if (inter === 0) return 0;
  const union = a.length + b.length - inter;
  return Math.max(inter / union, (0.8 * inter) / Math.min(a.length, b.length));
}

export interface Candidate {
  readonly name: string;
  readonly toks: readonly string[];
}

export const toCandidate = (name: string): Candidate => ({ name, toks: tokens(name) });

export interface Match {
  readonly index: number;
  readonly score: number;
}

/** Best candidate for `name`, or undefined below the threshold. */
export function bestMatch(name: string, candidates: readonly Candidate[], threshold = MATCH_THRESHOLD): Match | undefined {
  const toks = tokens(name);
  let best: Match | undefined;
  candidates.forEach((c, index) => {
    const score = nameScore(toks, c.toks);
    if (score < threshold) return;
    if (!best) return void (best = { index, score });
    const cur = candidates[best.index]!;
    const better =
      score > best.score ||
      (score === best.score && (c.name.length < cur.name.length || (c.name.length === cur.name.length && c.name < cur.name)));
    if (better) best = { index, score };
  });
  return best;
}

/** One-to-one greedy assignment between predicted and truth names by descending score. Returns [predIdx, truthIdx] pairs. */
export function assignOneToOne(pred: readonly string[], truth: readonly string[], threshold = MATCH_THRESHOLD): [number, number][] {
  const pt = pred.map(tokens);
  const tt = truth.map(tokens);
  const pairs: { p: number; t: number; s: number }[] = [];
  pt.forEach((a, p) => tt.forEach((b, t) => {
    const s = nameScore(a, b);
    if (s >= threshold) pairs.push({ p, t, s });
  }));
  pairs.sort((x, y) => y.s - x.s || x.p - y.p || x.t - y.t);
  const usedP = new Set<number>();
  const usedT = new Set<number>();
  const out: [number, number][] = [];
  for (const { p, t } of pairs) {
    if (usedP.has(p) || usedT.has(t)) continue;
    usedP.add(p);
    usedT.add(t);
    out.push([p, t]);
  }
  return out;
}
