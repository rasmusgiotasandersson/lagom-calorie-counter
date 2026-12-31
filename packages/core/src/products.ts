/**
 * Packaged goods (spec: Packaged goods). A package is identified and looked up, not estimated: its label gives the
 * nutrients and its printed size gives the amount. Pure functions; the product sources live behind ports.
 *
 * Products measured by volume are kept per 100 ml and their amounts in ml, carried in the same fields as grams. The
 * nutrients come out exact without knowing the drink's density.
 */

import { nameMatchScore } from './match';
import type { Food, Locale, RecordMeta } from './model';
import { NUTRIENTS, type NutrientId, type NutrientVector } from './nutrients';
import type { NutrientEstimator, PortionEstimator, StatedNutrition, TokenUsage } from './ports';

export type ProductBasis = 'g' | 'ml';

export interface Product extends RecordMeta {
  readonly name: string;
  readonly brand?: string;
  /** GTIN digits, as normalizeBarcode returns them. */
  readonly barcode?: string;
  readonly basis: ProductBasis;
  /** Net content of one package, in `basis` units. */
  readonly packageAmount?: number;
  /** One serving as the source or label states it, in `basis` units. */
  readonly servingAmount?: number;
  /** Weight in grams of one piece (biscuit, slice), as printed on the package or as the user set it. */
  readonly pieceGrams?: number;
  /** Per 100 g or 100 ml: what the label states, with the nutrients it does not state filled in by a model's estimate. */
  readonly per100g: NutrientVector;
  /**
   * The nutrients in `per100g` that are the model's estimate rather than the label's. Absent until the product has
   * been completed (`completeProducts`); empty when nothing was missing.
   */
  readonly estimated?: readonly NutrientId[];
  /** What the estimate was made from: the name alone, or the name with the printed ingredient list. Absent on products completed before this was recorded, which count as 'name'. */
  readonly completedFrom?: 'name' | 'list';
  /** web: the maker's values, found by a web search. */
  readonly source: 'off' | 'label' | 'web';
  /** The printed ingredient list, when photographed. */
  readonly ingredients?: string;
  /** What the model called it when the user confirmed it, so the same package is found again. */
  readonly aliases: readonly string[];
  /** Sold in the user's country, when the source says. Used for ranking only. */
  readonly local?: boolean;
}

/** What the model read on a package. */
export interface PackageReading {
  readonly brand?: string;
  /** Product and variant as printed, without the brand. */
  readonly product: string;
  /** Net content as printed, e.g. "33 cl". */
  readonly size?: string;
  /** A nutrition table, ingredient list or barcode of it is legible in the photos. */
  readonly showsLabel?: boolean;
  /** How many packages were eaten (0.5 is half of one). Absent when the model cannot tell. */
  readonly count?: number;
}

export const packageLabel = (p: { readonly brand?: string | undefined; readonly product: string }): string => {
  const brand = p.brand?.trim();
  const product = p.product.trim();
  return brand && !product.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${product}` : product;
};

export const productName = (p: Product): string => packageLabel({ brand: p.brand, product: p.name });

/** A product as a food, so it resolves like any other. "und" (undetermined) because a brand name has no language. */
export const productFood = (p: Product): Food => ({ id: p.id, source: 'product', names: { und: productName(p) }, per100g: p.per100g });

/** "33 cl", "6 x 330 ml", "50,5 g", "1 L ℮" → amount in g or ml. Undefined when it states no weight or volume. */
export function parseQuantity(text: string): { amount: number; basis: ProductBasis } | undefined {
  const m = /(?:(\d+)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|hg|g|gram|grams|cl|dl|ml|l|liter|litre)(?![\p{L}\d])/iu.exec(text);
  if (!m) return undefined;
  const factors: Record<string, [number, ProductBasis]> = {
    kg: [1000, 'g'], hg: [100, 'g'], g: [1, 'g'], gram: [1, 'g'], grams: [1, 'g'],
    l: [1000, 'ml'], liter: [1000, 'ml'], litre: [1000, 'ml'], dl: [100, 'ml'], cl: [10, 'ml'], ml: [1, 'ml'],
  };
  const [factor, basis] = factors[m[3]!.toLowerCase()]!;
  const amount = Number(m[1] ?? 1) * Number(m[2]!.replace(',', '.')) * factor;
  return amount > 0 && amount <= 20_000 ? { amount: Math.round(amount * 100) / 100, basis } : undefined;
}

/** Digits of a GTIN (the number under a barcode) if its check digit is right, so a misread number is not looked up. */
export function normalizeBarcode(text: string): string | undefined {
  const d = text.replace(/[\s-]/g, '');
  if (!/^(\d{8}|\d{12,14})$/.test(d)) return undefined;
  const digits = [...d].map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  if ((10 - (sum % 10)) % 10 !== check) return undefined;
  return d.length === 12 ? `0${d}` : d;
}

/**
 * Whether label values hang together: calories near what the macronutrients give (4 kcal per gram of protein and
 * carbohydrate, 9 of fat, 2 of fibre, 7 of alcohol). Catches misread digits and kJ taken for kcal. Organic acids and
 * rounding make real labels deviate somewhat, hence the tolerance. Sugar alcohols count as carbohydrate at about half
 * the calories, so carbohydrate that is not sugar may give as little as 2 kcal per gram.
 */
export function labelIsPlausible(n: NutrientVector): boolean {
  const kcal = n.ENERC_KCAL;
  if (kcal === undefined || !(kcal >= 0) || kcal > 905) return false;
  if (Object.values(n).some((v) => v !== undefined && v < 0)) return false;
  const { PROT, FAT, CHO } = n;
  if (PROT === undefined || FAT === undefined || CHO === undefined) return true;
  if (PROT + FAT + CHO > 105) return false;
  const expected = 4 * PROT + 9 * FAT + 4 * CHO + 2 * (n.FIBT ?? 0) + 7 * (n.ALC ?? 0);
  const lowest = n.SUGAR === undefined ? expected : expected - 2 * Math.max(0, CHO - n.SUGAR);
  const tolerance = Math.max(20, 0.2 * Math.max(kcal, expected));
  return kcal >= lowest - tolerance && kcal <= expected + tolerance;
}

/**
 * The vector without the values that cannot be true per 100 g or ml, which are then unknown: more than 100 g of
 * anything counted by weight, or more salt than protein, fat and carbohydrate leave room for. Open Food Facts is typed
 * in by anyone, and one such value (1,307 g of salt per 100 g) swamps a week's figure. Sodium goes with its salt.
 */
export function withoutImpossible(n: NutrientVector): NutrientVector {
  const bad = new Set<string>(NUTRIENTS.filter((d) => d.unit === 'g' && (n[d.id] ?? 0) > 100).map((d) => d.id));
  const room = 105 - (n.PROT ?? 0) - (n.FAT ?? 0) - (n.CHO ?? 0); // 5 g of slack for the label's rounding
  // Salt is sodium × 2.5, so sodium alone is judged by the salt it would make.
  const salt = n.NACL ?? (n.NA === undefined ? 0 : n.NA / 400);
  if (salt > Math.min(100, Math.max(5, room))) bad.add('NACL').add('NA');
  return bad.size ? (Object.fromEntries(Object.entries(n).filter(([id]) => !bad.has(id))) as NutrientVector) : n;
}

export interface ProductMatch {
  readonly product: Product;
  readonly score: number;
  /** The user chose it before for the same reading. */
  readonly confirmed: boolean;
}

/** Shown as an option from here up. */
const OPTION_SCORE = 0.55;
/**
 * Linked without asking from here up, if nothing as good disagrees. Close to 1 so that every word must agree both ways:
 * a variant differs by one word (Coca-Cola, Coca-Cola Zero). What is asked once is remembered as an alias.
 */
const SURE_SCORE = 0.97;
/** Products this close in calories per 100 are the same for logging; which one was meant does not matter. */
const SAME_KCAL = 0.05;

const norm = (s: string) => s.trim().toLowerCase();

function match(reading: PackageReading, product: Product): ProductMatch {
  const label = packageLabel(reading);
  if (product.aliases.some((a) => norm(a) === norm(label))) return { product, score: 1, confirmed: true };
  // Repeated words (a brand inside the product name) would weigh the brand twice.
  const unique = (s: string) => [...new Set(norm(s).split(/\s+/))].join(' ');
  return { product, score: nameMatchScore(unique(label), unique(productName(product))), confirmed: false };
}

/** Candidates, best first: by name, then by the printed size, then products sold locally, then the latest used. */
export function rankProducts(reading: PackageReading, products: readonly Product[], limit = 4): ProductMatch[] {
  const size = reading.size ? parseQuantity(reading.size) : undefined;
  const tie = (p: Product) => (size && p.packageAmount === size.amount && p.basis === size.basis ? 2 : 0) + (p.local ? 1 : 0);
  return products
    .filter((p) => p.per100g.ENERC_KCAL !== undefined && labelIsPlausible(p.per100g))
    .map((p) => match(reading, p))
    .filter((m) => m.score >= OPTION_SCORE)
    .sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || Math.round(b.score * 20) - Math.round(a.score * 20) || tie(b.product) - tie(a.product) || b.product.updatedAt - a.product.updatedAt)
    .slice(0, limit);
}

/** The product to link without asking, or undefined when the user should choose. */
export function sureProduct(matches: readonly ProductMatch[]): Product | undefined {
  const sure = matches.filter((m) => m.score >= SURE_SCORE);
  const top = sure[0];
  if (!top) return undefined;
  if (top.confirmed) return top.product;
  const kcal = top.product.per100g.ENERC_KCAL!;
  const agree = sure.every((m) => Math.abs(m.product.per100g.ENERC_KCAL! - kcal) <= Math.max(2, SAME_KCAL * kcal));
  return agree ? top.product : undefined;
}

/**
 * Amount eaten: packages times the package's size. The size printed on the photographed package wins over the
 * product's, since the same product comes in several sizes. Undefined when the count or size is unknown.
 */
/** A package this many times heavier than what the photo shows is not what was eaten. */
const SEEN_LIMIT = 3;

/**
 * The amount eaten of a package, unless the photo shows far less: a loose piece of a product the model recognized (one
 * gingerbread biscuit, the brand known from earlier meals) is not its 375 g box. Then the photo's own weight stands.
 * `seen` is that weight, corrected; absent when the amount was stated in words, which outrank the photo.
 */
export function packageAmount(reading: PackageReading, product: Product | undefined, seen?: number): number | undefined {
  const eaten = packageAmountEaten(reading, product);
  return eaten !== undefined && seen !== undefined && eaten > SEEN_LIMIT * seen ? seen : eaten;
}

export function packageAmountEaten(reading: PackageReading, product: Product | undefined): number | undefined {
  if (reading.count === undefined) return undefined;
  const printed = reading.size ? parseQuantity(reading.size) : undefined;
  const size = printed && (!product || printed.basis === product.basis) ? printed.amount : product?.packageAmount;
  return size === undefined ? undefined : Math.round(size * reading.count * 10) / 10;
}

export interface LabelReading {
  readonly brand?: string;
  readonly product?: string;
  readonly size?: string;
  readonly barcode?: string;
  readonly ingredients?: string;
  /** What the table's numbers refer to. */
  readonly per: '100g' | '100ml' | 'portion';
  /** The portion as printed, e.g. "30 g", when the numbers are per portion. */
  readonly portion?: string;
  readonly nutrients: NutrientVector;
  /** Alcohol by volume, as printed: it holds per 100 ml whatever the table's numbers refer to. */
  readonly alcoholPercent?: number;
  /** Weight of one piece (biscuit, slice) in grams, when the package prints it. */
  readonly pieceGrams?: number;
}

/** The fallback guess, used only when the model cannot be asked, holds about this much energy. Small on purpose: the user steps up. */
const GUESS_KCAL = 100;
/** No guessed helping holds more than this: better too little, which the user steps up, than too much, which they must notice. */
const GUESS_CAP_KCAL = 150;

/** The amount a package or the user states for one helping, in `basis` units: the serving, else one piece. */
export const statedPortion = (p: Pick<Product, 'servingAmount' | 'pieceGrams'>): number | undefined => p.servingAmount ?? (p.pieceGrams && p.pieceGrams > 0 ? p.pieceGrams : undefined);

/**
 * What to log for one helping of a product, in `basis` units, so a scan does not default to the whole package: the
 * stated serving, else one piece, else (when the model cannot be asked) a crude guess of about 100 kcal, to 5 g or
 * ml, never more than the package. A package that holds less than the guess is eaten whole. The crude guess knows
 * nothing of what the food is (a sauce is eaten by the spoonful), so the model's judgement comes first.
 */
export function defaultPortion(p: Pick<Product, 'servingAmount' | 'pieceGrams' | 'packageAmount' | 'per100g'>): number {
  const stated = statedPortion(p);
  const kcal = p.per100g.ENERC_KCAL;
  const guess = kcal && kcal > 0 ? Math.max(5, Math.round(((GUESS_KCAL / kcal) * 100) / 5) * 5) : 100;
  const amount = stated ?? guess;
  return p.packageAmount !== undefined ? Math.min(amount, p.packageAmount) : amount;
}

/** Salt on labels is sodium × 2.5 by definition (EU regulation 1169/2011). */
export const withSodium = (n: NutrientVector): NutrientVector => (n.NACL !== undefined && n.NA === undefined ? { ...n, NA: n.NACL * 400 } : n);

/**
 * North American labels give total carbohydrate, which includes fibre; the app stores available carbohydrate, the
 * Nordic and EU definition, with fibre apart (spec: Nutrition model). Without a fibre figure the total stands: the
 * difference is then unknown, and most such foods have little fibre.
 */
export const availableFromTotal = (n: NutrientVector): NutrientVector =>
  n.CHO !== undefined && n.FIBT !== undefined ? { ...n, CHO: Math.max(0, Math.round((n.CHO - n.FIBT) * 1000) / 1000) } : n;

/** The label's nutrients per 100 g or ml; undefined when it states no usable calories. */
export function labelPer100(r: LabelReading): { per100g: NutrientVector; basis: ProductBasis } | undefined {
  let scale = 1;
  let basis: ProductBasis = r.per === '100ml' ? 'ml' : 'g';
  if (r.per === 'portion') {
    const portion = r.portion ? parseQuantity(r.portion) : undefined;
    if (!portion) return undefined;
    scale = 100 / portion.amount;
    basis = portion.basis;
  }
  if (r.nutrients.ENERC_KCAL === undefined) return undefined;
  const scaled = Object.fromEntries(Object.entries(r.nutrients).map(([k, v]) => [k, Math.round(v! * scale * 1000) / 1000])) as NutrientVector;
  // Alcohol by volume gives grams per 100 ml (0.789 g per ml) even when the table is per portion.
  const per100g = basis === 'ml' && scaled.ALC === undefined && r.alcoholPercent !== undefined && r.alcoholPercent > 0 ? { ...scaled, ALC: Math.round(r.alcoholPercent * 0.789 * 1000) / 1000 } : scaled;
  return labelIsPlausible(per100g) ? { per100g: withSodium(withoutImpossible(per100g)), basis } : undefined;
}

/**
 * A product from the values the user gave for something they ate `grams` of, in `count` pieces. Values per piece or for
 * the whole amount are turned into values per 100 g, so the amount logged shows exactly what was given even when its
 * weight is a guess. A guess too small for its calories (nothing holds over 9 kcal a gram) is raised. `known` is an
 * earlier product of the same name, whose values these replace.
 */
export function productFromStated(name: string, stated: StatedNutrition, grams: number, count: number, known: Product | undefined, newId: () => string, now: number): { product: Product; grams: number } | undefined {
  const given = stated.nutrients.ENERC_KCAL;
  if (given === undefined) return undefined;
  const times = stated.per === 'portion' ? count : 1;
  const weight = Math.max(1, Math.round(grams), stated.per === '100g' ? 0 : Math.ceil((given * times) / 9));
  const scale = stated.per === '100g' ? 1 : (times * 100) / weight;
  const per100g = Object.fromEntries(Object.entries(stated.nutrients).map(([k, v]) => [k, Math.round(v! * scale * 1000) / 1000])) as NutrientVector;
  const piece = Math.round((weight / count) * 10) / 10;
  return {
    grams: weight,
    product: {
      id: known?.id ?? `product:${newId()}`,
      name,
      basis: 'g',
      pieceGrams: piece,
      servingAmount: piece,
      per100g: withSodium({ ENERC_KJ: Math.round(per100g.ENERC_KCAL! * 41.84) / 10, ...per100g }),
      source: 'label',
      ...((stated.ingredients ?? known?.ingredients) ? { ingredients: (stated.ingredients ?? known?.ingredients)! } : {}),
      aliases: known?.aliases ?? [],
      createdAt: known?.createdAt ?? now,
      updatedAt: now,
    },
  };
}

/**
 * A product from a label photo and, when its barcode was found, the database's record. The label in hand wins: it is
 * the current recipe of this very package. Undefined when neither gives usable nutrients.
 */
export function productFromLabel(r: LabelReading, known: Product | undefined, fallbackName: string, newId: () => string, now: number): Product | undefined {
  const label = labelPer100(r);
  if (!label) return known && r.ingredients ? { ...known, ingredients: r.ingredients, updatedAt: now } : known; // a photo of the list alone
  const size = r.size ? parseQuantity(r.size) : undefined;
  const packageAmount = size && size.basis === label.basis ? size.amount : known?.basis === label.basis ? known.packageAmount : undefined;
  const portion = r.per === 'portion' && r.portion ? parseQuantity(r.portion) : undefined;
  const servingAmount = portion && portion.basis === label.basis ? portion.amount : known?.basis === label.basis ? known.servingAmount : undefined;
  const name = r.product?.trim() || known?.name || fallbackName;
  const brand = r.product?.trim() ? r.brand?.trim() : known?.brand;
  const barcode = r.barcode ?? known?.barcode;
  return {
    id: known?.id ?? (barcode ? `product:${barcode}` : `product:${newId()}`),
    name,
    ...(brand ? { brand } : {}),
    ...(barcode ? { barcode } : {}),
    basis: label.basis,
    ...(packageAmount !== undefined ? { packageAmount } : {}),
    ...(servingAmount !== undefined ? { servingAmount } : {}),
    ...((r.pieceGrams ?? known?.pieceGrams) !== undefined ? { pieceGrams: (r.pieceGrams ?? known?.pieceGrams)! } : {}),
    per100g: label.per100g,
    source: 'label',
    ...((r.ingredients ?? known?.ingredients) ? { ingredients: (r.ingredients ?? known?.ingredients)! } : {}),
    aliases: known?.aliases ?? [],
    createdAt: known?.createdAt ?? now,
    updatedAt: now,
  };
}

/**
 * The product with a serving size, asking the model once when none is stated: a helping of the food as it is usually
 * eaten (a sauce by the spoonful, a drink by the glass), never more than the package. The answer is kept on the
 * product, so the same package is not asked about twice. Without a usable answer the product is returned as it was.
 */
export async function withEstimatedServing(
  p: Product,
  estimator: PortionEstimator | undefined,
  locale: Locale,
): Promise<{ readonly product: Product; readonly modelId?: string; readonly usage?: TokenUsage }> {
  if (!estimator || statedPortion(p) !== undefined) return { product: p };
  try {
    const r = await estimator.estimatePortion({
      name: productName(p),
      basis: p.basis,
      ...(p.per100g.ENERC_KCAL !== undefined ? { kcalPer100: p.per100g.ENERC_KCAL } : {}),
      ...(p.packageAmount !== undefined ? { packageAmount: p.packageAmount } : {}),
      locale,
    });
    const kcal = p.per100g.ENERC_KCAL;
    const cap = Math.min(p.packageAmount ?? Infinity, kcal && kcal > 0 ? Math.max(5, (GUESS_CAP_KCAL / kcal) * 100) : Infinity);
    const amount = r.amount !== undefined && r.amount > 0 ? Math.round(Math.min(r.amount, cap) * 10) / 10 : undefined;
    return { product: amount !== undefined ? { ...p, servingAmount: amount } : p, modelId: r.modelId, usage: r.usage };
  } catch {
    return { product: p };
  }
}

/** Characters of a printed ingredient list sent along; the first ingredients carry the weight. */
const MAX_LIST = 600;

/**
 * Products with every tracked nutrient. A label states about nine, so a product's vitamins, minerals and fatty acids
 * would otherwise be unknown and every dish with it would drop out of the week's figures. The model estimates what the
 * label leaves out, per 100 g, in one call for all the products that have not been completed (`estimated` absent); the
 * label's own values always stand, and the estimated ones are listed in `estimated`. Returns only the products that
 * changed. Products stay as they were when there is no estimator or the call fails, and are tried again next time.
 */
export async function completeProducts(
  products: readonly Product[],
  estimator: NutrientEstimator | undefined,
  locale: Locale,
): Promise<{ readonly products: Product[]; readonly modelId?: string; readonly usage?: TokenUsage }> {
  // Completed before the basis was recorded, and no list to do better with: that is what it was made from.
  const marked = products.filter((p) => p.estimated !== undefined && p.completedFrom === undefined && !p.ingredients).map((p): Product => ({ ...p, completedFrom: 'name' }));
  // Not completed yet, or completed from the name and a list has turned up since: estimated again from both.
  const todo = products.filter((p) => p.estimated === undefined || (p.ingredients && p.completedFrom !== 'list'));
  if (!estimator || todo.length === 0) return { products: marked };
  try {
    // With the printed ingredient list the model sees what was added (vitamins, minerals), which a name never shows.
    const named = (p: Product) => (p.ingredients ? `${productName(p)} (ingredients, in falling order of weight: ${p.ingredients.slice(0, MAX_LIST)})` : productName(p));
    const r = await estimator.estimate({ names: todo.map(named), locale });
    const changed: Product[] = [];
    todo.forEach((p, i) => {
      const guess = r.per100g[i];
      if (!guess) return; // nothing usable: asked again another time
      // Earlier estimates are replaced; only what the label states stands.
      const stated = Object.fromEntries(Object.entries(p.per100g).filter(([id]) => !p.estimated?.includes(id as NutrientId))) as NutrientVector;
      const add = Object.entries(guess).filter(([id, v]) => stated[id as NutrientId] === undefined && v !== undefined && Number.isFinite(v) && v >= 0) as [NutrientId, number][];
      const n: Record<string, number> = { ...(stated as Record<string, number>), ...Object.fromEntries(add) };
      const derived: NutrientId[] = [];
      if (n.ENERC_KJ === undefined && n.ENERC_KCAL !== undefined) (n.ENERC_KJ = Math.round(n.ENERC_KCAL * 4.184 * 10) / 10), derived.push('ENERC_KJ');
      if (n.NA === undefined && n.NACL !== undefined) (n.NA = Math.round(n.NACL * 400 * 10) / 10), derived.push('NA');
      changed.push({ ...p, per100g: n as NutrientVector, estimated: [...new Set([...add.map(([id]) => id), ...derived])], completedFrom: p.ingredients ? 'list' : 'name' });
    });
    return { products: [...changed, ...marked], modelId: r.modelId, usage: r.usage };
  } catch {
    return { products: marked };
  }
}
