/**
 * USDA foods that are a Livsmedelsverket food over again ("Morot, rå" and "Morot"), so the database holds each food once
 * and a Swedish user gets the Swedish values. Only names with the same words count: the nearest Swedish food is often a
 * different one (roasted cashews for raw, pig shoulder for pig liver), and USDA is there for exactly those differences.
 */

import type { MappedFood } from './map';

/** Words that only say the food is raw, which Livsmedelsverket mostly leaves unsaid. */
const RAW: ReadonlySet<string> = new Set(['rå', 'råa', 'rått']);

/** A twin's energy may differ by up to this factor; beyond it the names agree but the foods do not (a mistranslation). */
const ENERGY_FACTOR = 1.5;

/**
 * A name's words in any order, commas and "rå" aside. "med" and "utan" stay bound to the word after them, so "med skal,
 * utan salt" is not "utan skal, med salt".
 */
export function twinKey(name: string): string {
  const words = name
    .toLowerCase()
    .replace(/\bm\./g, 'med')
    .replace(/\bu\./g, 'utan')
    .replace(/\b(med|utan)[^\p{L}\d%]+/gu, '$1_')
    .split(/[^\p{L}\d%_]+/u)
    .filter((w) => w && !RAW.has(w));
  return [...new Set(words)].sort().join(' ');
}

function closeEnergy(a: MappedFood, b: MappedFood): boolean {
  const x = a.per100g.ENERC_KCAL ?? 0;
  const y = b.per100g.ENERC_KCAL ?? 0;
  return Math.max(x, y) <= ENERGY_FACTOR * Math.min(x, y) || Math.abs(x - y) <= 10;
}

/** The USDA foods kept, and each one dropped with the Livsmedelsverket food it repeats. */
export function dropTwins(
  primary: readonly MappedFood[],
  usda: readonly MappedFood[],
): { kept: MappedFood[]; dropped: { usda: MappedFood; twin: MappedFood }[] } {
  const byKey = new Map<string, MappedFood>();
  for (const f of primary) if (f.names.sv) byKey.set(twinKey(f.names.sv), f);
  const kept: MappedFood[] = [];
  const dropped: { usda: MappedFood; twin: MappedFood }[] = [];
  for (const f of usda) {
    const twin = f.names.sv ? byKey.get(twinKey(f.names.sv)) : undefined;
    if (twin && closeEnergy(f, twin)) dropped.push({ usda: f, twin });
    else kept.push(f);
  }
  return { kept, dropped };
}
