/**
 * Open Food Facts adapter for core's ProductSource: a free, crowd-sourced product database (licence ODbL).
 * Product names and barcodes are sent to it; nothing about the user is.
 *
 * Two services: full-text search finds codes by name but rarely returns nutrients, so the best hits are then read one
 * by one from the product API, which also answers barcode lookups.
 */

import { availableFromTotal, nameMatchScore, normalizeBarcode, packageLabel, parseQuantity, withoutImpossible, withSodium, type Locale, type NutrientId, type NutrientVector, type PackageReading, type Product, type ProductSource } from '@scc/core';

const FIELDS = 'code,product_name,brands,quantity,serving_size,serving_quantity,ingredients_text,nutriments,countries_tags';
const HITS = 20;
const READ = 5;

const NUTRIENTS: readonly (readonly [string, NutrientId])[] = [
  ['energy-kcal_100g', 'ENERC_KCAL'],
  ['energy-kj_100g', 'ENERC_KJ'],
  ['proteins_100g', 'PROT'],
  ['fat_100g', 'FAT'],
  ['saturated-fat_100g', 'FASAT'],
  ['carbohydrates_100g', 'CHO'],
  ['sugars_100g', 'SUGAR'],
  ['fiber_100g', 'FIBT'],
  ['salt_100g', 'NACL'],
];

/** Markets whose products are "local" for a language; other locales get no preference. */
const COUNTRY: Readonly<Record<string, string>> = { sv: 'en:sweden' };
/** Markets whose labels give total carbohydrate, fibre included. */
const NORTH_AMERICA = new Set(['en:united-states', 'en:canada', 'en:puerto-rico']);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
/** The search service prefixes brands with "xx:"; the product API gives a comma-separated string. */
const firstBrand = (v: unknown): string | undefined => {
  const b = Array.isArray(v) ? text(v[0]) : text(v)?.split(',')[0]?.trim();
  return b?.replace(/^[a-z]{2}:/, '') || undefined;
};

/** The number Open Food Facts files a product under. It is theirs, so no check digit is asked of it. */
const offCode = (v: unknown): string | undefined => {
  const t = text(v);
  return t && /^\d{6,32}$/.test(t) ? t : undefined;
};

export function parseOffProduct(p: unknown, locale: Locale, now: number): Product | undefined {
  if (!isObj(p)) return undefined;
  const code = offCode(p.code);
  // Restaurant items are filed under made-up numbers that are no barcodes: the product is kept, without one.
  const barcode = code ? normalizeBarcode(code) : undefined;
  const name = text(p[`product_name_${locale}`]) ?? text(p.product_name);
  if (!code || !name || !isObj(p.nutriments)) return undefined;
  const n: Record<string, number> = {};
  for (const [key, id] of NUTRIENTS) {
    const v = p.nutriments[key];
    const num = typeof v === 'string' && v.trim() ? Number(v) : v;
    if (typeof num === 'number' && Number.isFinite(num) && num >= 0) n[id] = Math.round(num * 1000) / 1000;
  }
  if (n.ENERC_KCAL === undefined && n.ENERC_KJ !== undefined) n.ENERC_KCAL = Math.round(n.ENERC_KJ / 4.184);
  if (n.ENERC_KCAL === undefined) return undefined;
  n.ENERC_KCAL = Math.round(n.ENERC_KCAL * 10) / 10;
  const abv = p.nutriments.alcohol_100g;
  if (typeof abv === 'number' && abv > 0 && abv <= 100) n.ALC = abv * 0.789; // percent by volume, at 0.789 g per ml
  const size = text(p.quantity) ? parseQuantity(String(p.quantity)) : undefined;
  const brand = firstBrand(p.brands);
  // The printed list, in falling order of weight (EU rules); it lets a model see what was added, such as vitamins.
  const ingredients = text(p[`ingredients_text_${locale}`]) ?? text(p.ingredients_text);
  // serving_quantity is a number in g or ml; serving_size is the printed text ("30 g", "2 dl").
  const sq = typeof p.serving_quantity === 'string' ? Number(p.serving_quantity) : p.serving_quantity;
  const printed = text(p.serving_size) ? parseQuantity(String(p.serving_size)) : undefined;
  const serving = printed ?? (typeof sq === 'number' && Number.isFinite(sq) && sq > 0 && sq <= 5000 ? { amount: sq, basis: size?.basis ?? 'g' } : undefined);
  const country = COUNTRY[locale.split('-')[0]!];
  // A product sold only in North America was entered from a label whose carbohydrate includes fibre.
  const countries = Array.isArray(p.countries_tags) ? p.countries_tags.filter((c): c is string => typeof c === 'string') : [];
  const american = countries.length > 0 && countries.every((c) => NORTH_AMERICA.has(c));
  return {
    id: `product:${barcode ?? code}`,
    name,
    ...(brand ? { brand } : {}),
    ...(barcode ? { barcode } : {}),
    basis: size?.basis ?? 'g',
    ...(size ? { packageAmount: size.amount } : {}),
    ...(serving && serving.basis === (size?.basis ?? 'g') ? { servingAmount: serving.amount } : {}),
    per100g: withSodium(withoutImpossible(american ? availableFromTotal(n as NutrientVector) : (n as NutrientVector))),
    source: 'off',
    ...(ingredients ? { ingredients } : {}),
    aliases: [],
    createdAt: now,
    updatedAt: now,
    ...(country && Array.isArray(p.countries_tags) && p.countries_tags.includes(country) ? { local: true } : {}),
  };
}

export interface OpenFoodFactsOptions {
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
  readonly now?: () => number;
}

export class OpenFoodFacts implements ProductSource {
  constructor(private readonly opts: OpenFoodFactsOptions = {}) {}

  async byBarcode(barcode: string, locale: Locale): Promise<Product | undefined> {
    const fields = `${FIELDS},product_name_${locale.split('-')[0]},ingredients_text_${locale.split('-')[0]}`;
    const body = await this.get(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}?fields=${encodeURIComponent(fields)}`, true);
    return isObj(body) ? parseOffProduct(body.product, locale.split('-')[0]!, (this.opts.now ?? Date.now)()) : undefined;
  }

  async search(reading: PackageReading, locale: Locale): Promise<readonly Product[]> {
    // The service wants every word to match, so a word it does not know hides the product: try fewer words.
    const label = packageLabel(reading);
    const words = reading.product.split(/\s+/);
    const queries = [label, reading.product, ...(words.length > 2 ? [packageLabel({ brand: reading.brand, product: words.slice(0, 2).join(' ') })] : [])];
    for (const q of new Set(queries)) {
      const hits = await this.hits(q, locale);
      const best = hits
        .map((h) => ({ code: h.code, score: nameMatchScore(label, h.name) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, READ);
      const read = await Promise.all(best.map((h) => this.byBarcode(h.code, locale).catch(() => undefined)));
      const found = read.filter((p): p is Product => p !== undefined);
      if (found.length) return found;
    }
    return [];
  }

  private async hits(query: string, locale: Locale): Promise<{ code: string; name: string }[]> {
    const lang = locale.split('-')[0]!;
    // Quotes, colons and the like are query syntax there.
    const q = query.replace(/[^\p{L}\p{N}%&'.-]+/gu, ' ').trim();
    if (!q) return [];
    const langs = [...new Set([lang, 'en'])].join(',');
    const fields = `code,product_name,product_name_${lang},brands`;
    const body = await this.get(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&langs=${langs}&page_size=${HITS}&fields=${fields}`);
    if (!isObj(body) || !Array.isArray(body.hits)) return [];
    return body.hits.flatMap((h: unknown) => {
      if (!isObj(h)) return [];
      const code = offCode(h.code);
      const name = text(h[`product_name_${lang}`]) ?? text(h.product_name);
      return code && name ? [{ code, name: packageLabel({ brand: firstBrand(h.brands), product: name }) }] : [];
    });
  }

  private async get(url: string, missingOk = false): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.opts.timeoutMs ?? 8_000);
    try {
      const res = await (this.opts.fetch ?? fetch)(url, { headers: { 'User-Agent': 'CalorieApp/0.1', Accept: 'application/json' }, signal: controller.signal });
      if (missingOk && res.status === 404) return undefined;
      if (!res.ok) throw new Error(`Open Food Facts ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }
}
