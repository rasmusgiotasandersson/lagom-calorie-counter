/**
 * Which food in the database a name from the model means. Unlike match.ts, which compares two names as equals, this
 * asks first what the food *is*: the noun of the name's first part ("nötkött, högrev" is nöt, "gul lök" is lök). A
 * candidate that is not that food is never linked, however many other words agree; one that is, always may be, and the
 * rest of the words (cut, preparation, fat content) decide which. So a cut the database lacks becomes the animal's
 * plain meat, and nothing becomes another food because both are fried.
 */

import { ANIMAL, BASE, CURED, DRY, GROUP, HEATED, OTHER_FOOD, PART, SAME, STATE, VARIED } from './food-words';
import { AUTO_MATCH_THRESHOLD, parseName, wordMatch } from './match';

interface Word {
  readonly text: string;
  /** The front of a compound ("smör" in smördeg): describes the food, is not the food. */
  readonly front: boolean;
}

interface Name {
  readonly head: readonly Word[];
  readonly side: readonly string[];
  /** The first number, nearly always a fat content. */
  readonly number: number | undefined;
  /** Still dry, not cooked from dry. */
  readonly dry: boolean;
}

/** "fläskfilé" → fläsk + filé, "rödlök" → röd + lök. Cutting off a part leaves the food; cutting off a base leaves a front. */
function split(w: string): Word[] {
  if (GROUP.has(w) || SAME[w]) return [{ text: w, front: false }];
  for (const end of PART) {
    const rest = w.slice(0, -end.length);
    if (w.endsWith(end) && (rest.length >= 3 || rest === 'ox')) return [{ text: ANIMAL[rest] ?? rest, front: false }, { text: end, front: false }];
  }
  for (const end of BASE) {
    const rest = w.slice(0, -end.length);
    if (w.endsWith(end) && rest.length >= 3) return [{ text: rest, front: true }, { text: end, front: false }];
  }
  return [{ text: w, front: false }];
}

const firstNumber = (ws: readonly Word[]): number | undefined => {
  const n = ws.find((w) => /^\d+$/.test(w.text));
  return n && Number(n.text);
};

function unique(ws: readonly Word[]): Word[] {
  const seen = new Set<string>();
  return ws.filter((w) => !seen.has(w.text) && seen.add(w.text));
}

/** What a model or user calls it, in the database's words. */
const renamedWord = (w: string): Word[] => (SAME[w] ? SAME[w].split(' ').flatMap(split) : split(w));

const parsedCandidates = new Map<string, Name>();

function parseCandidate(name: string): Name {
  const known = parsedCandidates.get(name);
  if (known) return known;
  const p = parseName(name);
  const head = unique(p.head.flatMap(split));
  const dry = head.some((w) => DRY.has(w.text)) && !head.some((w) => HEATED.has(w.text));
  const result = { head, side: p.side.flatMap((w) => split(w).map((x) => x.text)), number: firstNumber(head), dry };
  if (parsedCandidates.size < 20_000) parsedCandidates.set(name, result);
  return result;
}

interface Query extends Name {
  readonly noun: string;
  readonly heated: boolean;
  /** The number is the name's own, not a usual one filled in. */
  readonly stated: boolean;
  /** Must also match, for nouns too varied to stand alone. */
  readonly front: string | undefined;
}

/** The last name parsed, per reading: a search scores one name against every food, both ways. */
const lastQuery: { [literal: string]: { readonly name: string; readonly query: Query | undefined } | undefined } = {};

/** `literal` reads the name's own words, without the database's stand-ins (SAME). */
function parseQuery(name: string, literal = false): Query | undefined {
  const cached = lastQuery[String(literal)];
  if (cached?.name === name) return cached.query;
  const renamed = literal ? split : renamedWord;
  const segments = name.replace(/\s(i|in)\s/giu, ', ').split(/[,(]/).map((s) => parseName(s));
  let noun: string | undefined;
  let front: string | undefined;
  for (const seg of segments) {
    const last = seg.head.filter((w) => !STATE.has(w) && !PART.has(w) && !/\d/.test(w)).pop();
    if (!last) continue;
    // The food comes before its parts (gris + filé) and after its fronts (röd + lök).
    const pieces = renamed(last);
    noun = pieces.find((p) => !p.front && !PART.has(p.text))?.text;
    if (!noun) continue;
    if (VARIED.has(noun) && pieces[0]!.front) front = pieces[0]!.text;
    break;
  }
  const head = unique(segments.flatMap((s) => s.head).flatMap(renamed));
  const side = segments.flatMap((s) => s.side).flatMap((w) => renamed(w).map((x) => x.text));
  const stated = firstNumber(segments.flatMap((g) => g.head).map((text) => ({ text, front: false })));
  const query = noun ? { head, side, noun, front, number: stated ?? firstNumber(head), stated: stated !== undefined, heated: head.some((w) => HEATED.has(w.text)), dry: false } : undefined;
  lastQuery[String(literal)] = { name, query };
  return query;
}

/** A state ("stekt") is not a food or cut that resembles it ("stek"). */
const same = (a: string, b: string): number => (STATE.has(a) !== STATE.has(b) ? 0 : Math.max(wordMatch(a, b), HEATED.has(a) && HEATED.has(b) ? 0.6 : 0));
const bestWord = (w: string, pool: readonly Word[]) => pool.reduce((m, p) => Math.max(m, same(w, p.text)), 0);
const bestText = (w: string, pool: readonly string[]) => pool.reduce((m, p) => Math.max(m, same(w, p)), 0);

function queryWeight(w: Word, q: Query): number {
  if (w.text === q.noun) return 2;
  if (/\d/.test(w.text)) return q.stated ? 0.5 : 0.1;
  return w.front ? 1 : STATE.has(w.text) ? 0.6 : PART.has(w.text) ? 0.7 : 1;
}

function candidateWeight(w: Word, noun: string): number {
  if (w.front) return 1;
  if (OTHER_FOOD.has(w.text) || DRY.has(w.text)) return 2;
  if (CURED.has(w.text)) return 1;
  if (GROUP.has(w.text) && w.text !== noun) return 0.3;
  return /\d/.test(w.text) || STATE.has(w.text) ? 0.25 : PART.has(w.text) ? 0.6 : 1;
}

/** Dry pasta or beans have several times the energy of cooked ones. */
export const dryForCooked = (name: string, candidate: string): boolean => parseQuery(name)?.heated === true && parseCandidate(candidate).dry;

/**
 * 0..1. From AUTO_MATCH_THRESHOLD up it is the same kind of food. The name is read both with the database's stand-ins
 * (svartpeppar as a dried spice, spiskummin) and as written, and the better reading counts: a stand-in is for when the
 * database lacks the food, and must not hide the food itself when it is there (USDA's Svartpeppar).
 */
export function foodMatchScore(name: string, candidate: string): number {
  const c = parseCandidate(candidate);
  if (c.head.length === 0) return 0;
  const q = parseQuery(name);
  const read = q ? scoreQuery(name, q, c) : 0;
  return hasStandIn(name) ? Math.max(read, scoreQuery(name, parseQuery(name, true), c)) : read;
}

let lastStandIn: { readonly name: string; readonly has: boolean } | undefined;
/** Whether any word of the name has a stand-in; without one the name reads the same both ways. */
function hasStandIn(name: string): boolean {
  if (lastStandIn?.name === name) return lastStandIn.has;
  const p = parseName(name.replace(/[,(]/g, ' '));
  const has = [...p.head, ...p.side].some((w) => SAME[w] !== undefined);
  lastStandIn = { name, has };
  return has;
}

function scoreQuery(name: string, q: Query | undefined, c: Name): number {
  if (!q) return 0;

  // What it is, as the candidate's main food: every word before it must be accounted for or only be a group's name.
  let is = 0;
  let front: string | undefined;
  // Found only as the end of a compound whose front the name does not have: a polkagris is not ris, a bananchips not
  // the plain chips. Kept as a candidate, after the plain food.
  let compound = false;
  for (const w of c.head) {
    const before = front;
    // Kokosmjölk is not mjölk.
    if (VARIED.has(w.text) && !(q.stated && c.number !== undefined) && before !== undefined && bestWord(before, q.head) === 0) break;
    front = w.front ? w.text : undefined;
    const here = w.front ? 0 : same(q.noun, w.text);
    is = Math.max(is, here);
    if (is >= 0.7) {
      // Either split off (polka + gris) or one word ending in the name (fläskpannkaka for pannkaka).
      compound = (before !== undefined && bestWord(before, q.head) === 0) || (here < 1 && w.text.endsWith(q.noun) && w.text.length - q.noun.length >= 3);
      break;
    }
    if (!GROUP.has(w.text) && !STATE.has(w.text) && !w.front && bestWord(w.text, q.head) === 0) break;
  }
  if (q.heated && c.dry) is = 0;
  if (q.front && bestWord(q.front, c.head) === 0) is = 0;

  let sum = 0;
  let covered = 0;
  for (const w of q.head) {
    const weight = queryWeight(w, q);
    sum += weight;
    covered += weight * Math.max(bestWord(w.text, c.head), 0.5 * bestText(w.text, c.side));
  }
  for (const w of q.side) {
    sum += 0.5;
    covered += 0.5 * Math.max(bestText(w, c.side), bestWord(w, c.head));
  }
  let total = 0;
  let explained = 0;
  for (const w of c.head) {
    const weight = candidateWeight(w, q.noun);
    total += weight;
    explained += weight * Math.max(bestWord(w.text, q.head), bestText(w.text, q.side));
  }
  for (const w of c.side) {
    const weight = w === 'salt' ? 0.1 : OTHER_FOOD.has(w) ? 2 : 1.2;
    total += weight;
    explained += weight * Math.max(bestText(w, q.side), bestWord(w, q.head));
  }
  const apart = q.number !== undefined && c.number !== undefined ? Math.min(0.4, Math.abs(q.number - c.number) / (q.stated ? 50 : 200)) : 0;
  const fit = Math.max(0, (0.6 * covered) / sum + (0.4 * explained) / total - apart - (compound ? 0.15 : 0));
  return is >= 0.7 ? AUTO_MATCH_THRESHOLD + (1 - AUTO_MATCH_THRESHOLD) * fit : Math.min(AUTO_MATCH_THRESHOLD - 0.01, 0.55 * fit);
}
