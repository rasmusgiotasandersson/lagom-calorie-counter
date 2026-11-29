/**
 * Pure mapping from USDA FoodData Central (Foundation Foods and SR Legacy) to food rows. No I/O.
 *
 * USDA reports nutrients by its own nutrient numbers; they are mapped to EuroFIR ids here. Two conventions are
 * made to match the Livsmedelsverket foods so every source counts the same way:
 *  - Carbohydrate is AVAILABLE carbohydrate (fibre excluded). USDA's "by difference" figure includes fibre, so
 *    fibre is subtracted.
 *  - Energy is recomputed from the macronutrients with the EU factors instead of USDA's Atwater factors.
 */
import { NUTRIENT_BY_ID, type NutrientId, type NutrientVector } from '@scc/core';
import { convertUnit, type MappedFood } from './map';

export type UsdaDataset = 'foundation' | 'sr-legacy';

export interface UsdaNutrient {
  nutrient: { number: string; unitName: string };
  amount?: number | null;
}

/** The parts of a FoodData Central food record the import reads. */
export interface UsdaFood {
  fdcId: number;
  description: string;
  foodCategory?: { description?: string } | null;
  foodNutrients: readonly UsdaNutrient[];
}

export interface UsdaInput extends UsdaFood {
  dataset: UsdaDataset;
}

/** Why a food is not imported. */
export type LeftOutReason = 'category' | 'infant formula' | 'brand' | 'duplicate';

/** SR Legacy categories that hold branded, restaurant or baby products rather than generic foods. */
export const EXCLUDED_SR_CATEGORIES: ReadonlySet<string> = new Set(['Fast Foods', 'Restaurant Foods', 'Baby Foods']);

/** All-capital tokens that are not brands. */
const CAPS_ALLOWED: ReadonlySet<string> = new Set(['USDA', 'USA', 'NFS', 'NFSMI', 'UHT', 'TVP', 'ARA', 'DHA', 'EMI', 'TSUNOMATA']);

/** Brands SR Legacy writes in ordinary case (the capitalised ones are caught by the capitals rule). */
const MIXED_CASE_BRANDS: readonly string[] = [
  'pillsbury', 'bimbo', 'nabisco', 'goldfish', 'oscar mayer', 'goya', 'gamesa', 'moderna', 'rikis', "snackwell's",
  'ritz', 'oreo', 'krusteaz', 'brownberry', 'powerade', 'propel', 'natreon', 'spam', 'hormel', 'little debbie',
  'ricura', 'salpora', 'weight watcher', 'martha white', 'zespri', 'mcdonald', 'kraft foods', 'shake n bake', 'monster energy',
];

const MIXED_CASE_BRAND_RE = new RegExp(`(?<![A-Za-z])(?:${MIXED_CASE_BRANDS.map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![A-Za-z])`, 'i');

/** True when the description names a brand: a word of three or more capital letters that is not a known acronym, or a known mixed-case brand. */
export function hasBrand(description: string): boolean {
  for (const m of description.matchAll(/(?<![A-Za-z])[A-Z][A-Z'’&.]*(?![a-z])/g)) {
    const token = m[0].replace(/['’]S$/, '').replace(/[.]+$/, '');
    if (token.replace(/[^A-Z]/g, '').length >= 3 && !CAPS_ALLOWED.has(token)) return true;
  }
  return MIXED_CASE_BRAND_RE.test(description);
}

/** The reason a food is left out on its own merits (before looking for duplicates), or null. */
export function leftOutReason(food: UsdaInput): LeftOutReason | null {
  const category = food.foodCategory?.description?.trim() ?? '';
  if (food.dataset === 'sr-legacy' && EXCLUDED_SR_CATEGORIES.has(category)) return 'category';
  if (/^infant formula/i.test(food.description.trim())) return 'infant formula';
  if (hasBrand(food.description)) return 'brand';
  return null;
}

export interface Selection {
  kept: UsdaInput[];
  leftOut: Map<LeftOutReason, number>;
}

/**
 * Foundation Foods first, so that where both datasets describe the same food (same description, ignoring case)
 * the Foundation record wins; a repeated description within one dataset keeps the first record.
 */
export function selectFoods(foundation: readonly UsdaFood[], srLegacy: readonly UsdaFood[]): Selection {
  const leftOut = new Map<LeftOutReason, number>();
  const kept: UsdaInput[] = [];
  const seen = new Set<string>();
  const all: UsdaInput[] = [
    ...foundation.map((f) => ({ ...f, dataset: 'foundation' as const })),
    ...srLegacy.map((f) => ({ ...f, dataset: 'sr-legacy' as const })),
  ];
  for (const food of all) {
    const reason = leftOutReason(food) ?? (seen.has(food.description.trim().toLowerCase()) ? 'duplicate' : null);
    if (reason) {
      leftOut.set(reason, (leftOut.get(reason) ?? 0) + 1);
      continue;
    }
    seen.add(food.description.trim().toLowerCase());
    kept.push(food);
  }
  return { kept, leftOut };
}

/** USDA nutrient numbers per EuroFIR id, first present wins (Foundation Foods sometimes uses an alternative number). */
const DIRECT: ReadonlyArray<readonly [NutrientId, readonly string[]]> = [
  ['PROT', ['203']],
  ['FAT', ['204', '298']],
  ['FIBT', ['291', '293']],
  ['SUGAR', ['269', '269.3']],
  ['SUCS', ['210']],
  ['ALC', ['221']],
  ['WATER', ['255']],
  ['ASH', ['207']],
  ['FASAT', ['606']],
  ['FAMS', ['645']],
  ['FAPU', ['646']],
  ['CHORL', ['601']],
  ['VITA', ['320']],
  ['RETOL', ['319']],
  ['CARTBTOT', ['321']],
  ['VITD', ['328']],
  ['VITE', ['323']],
  ['THIA', ['404']],
  ['RIBF', ['405']],
  ['NIA', ['406']],
  ['VITB6', ['415']],
  ['FOL', ['417']],
  ['VITB12', ['418']],
  ['VITC', ['401']],
  ['CA', ['301']],
  ['FE', ['303']],
  ['K', ['306']],
  ['MG', ['304']],
  ['NA', ['307']],
  ['P', ['305']],
  ['SE', ['317']],
  ['ZN', ['309']],
];

/** Categories of animal foods and fats, which contain no fibre, so a missing fibre value is a true zero there. */
const FIBRE_FREE_CATEGORIES: ReadonlySet<string> = new Set([
  'Beef Products', 'Pork Products', 'Poultry Products', 'Lamb, Veal, and Game Products', 'Finfish and Shellfish Products',
  'Fats and Oils', 'Dairy and Egg Products',
]);

/** Below this amount of carbohydrate by difference, fibre cannot matter, so a missing fibre value is treated as zero. */
const NEGLIGIBLE_CARB_G = 1;

const KJ_PER_KCAL = 4.184;
const round1 = (x: number) => Math.round(x * 10) / 10;
const round3 = (x: number) => Math.round(x * 1000) / 1000;

/** Counts of values skipped, for the end-of-run summary. */
export interface UsdaStats {
  /** Nutrients whose unit could not be converted to the canonical unit, keyed by "id: unit". */
  unitSkips: Map<string, number>;
  /** Foods whose carbohydrate stayed unknown because USDA gives no fibre value for them. */
  carbUnknown: number;
  /** Foods whose energy fell back to USDA's own figure. */
  energyFromUsda: number;
  /** Foods with no energy at all. */
  energyMissing: number;
}

export const newUsdaStats = (): UsdaStats => ({ unitSkips: new Map(), carbUnknown: 0, energyFromUsda: 0, energyMissing: 0 });

/** The amounts USDA gives, by nutrient number, in USDA's own units. */
function indexByNumber(nutrients: readonly UsdaNutrient[]): Map<string, { amount: number; unit: string }> {
  const out = new Map<string, { amount: number; unit: string }>();
  for (const n of nutrients) {
    if (typeof n.amount !== 'number' || !Number.isFinite(n.amount)) continue;
    if (!out.has(n.nutrient.number)) out.set(n.nutrient.number, { amount: n.amount, unit: n.nutrient.unitName });
  }
  return out;
}

export function mapUsdaNutrients(nutrients: readonly UsdaNutrient[], categoryEn: string | null, stats: UsdaStats = newUsdaStats()): NutrientVector {
  const byNumber = indexByNumber(nutrients);
  const out: Partial<Record<NutrientId, number>> = {};

  const take = (id: NutrientId, numbers: readonly string[]): number | undefined => {
    const canonical = NUTRIENT_BY_ID.get(id)!.unit;
    for (const num of numbers) {
      const got = byNumber.get(num);
      if (!got) continue;
      try {
        return round3(convertUnit(id, got.amount, got.unit, canonical));
      } catch {
        const key = `${id}: ${got.unit}`;
        stats.unitSkips.set(key, (stats.unitSkips.get(key) ?? 0) + 1);
      }
    }
    return undefined;
  };

  for (const [id, numbers] of DIRECT) {
    const v = take(id, numbers);
    if (v !== undefined) out[id] = v;
  }
  // Vitamin D: some Foundation foods give only International Units (40 IU = 1 µg).
  if (out.VITD === undefined) {
    const iu = byNumber.get('324');
    if (iu && iu.unit === 'IU') out.VITD = round3(iu.amount / 40);
  }
  if (out.NA !== undefined) out.NACL = round3((out.NA * 2.5) / 1000);

  // Available carbohydrate.
  const byDifference = byNumber.get('205')?.amount;
  const bySummation = byNumber.get('205.2')?.amount;
  const fibre = out.FIBT;
  if (byDifference !== undefined && (fibre !== undefined || (categoryEn !== null && FIBRE_FREE_CATEGORIES.has(categoryEn)) || byDifference < NEGLIGIBLE_CARB_G)) {
    out.CHO = round3(Math.max(0, byDifference - (fibre ?? 0)));
  } else if (bySummation !== undefined) {
    // "By summation" adds up sugars and starch, so it already excludes fibre.
    out.CHO = round3(Math.max(0, bySummation));
  } else if (byDifference !== undefined) {
    stats.carbUnknown++;
  }

  // Energy with the EU factors; USDA's own figure only when a macronutrient is unknown.
  let kcal: number | undefined;
  if (out.PROT !== undefined && out.FAT !== undefined && out.CHO !== undefined) {
    kcal = 4 * out.PROT + 9 * out.FAT + 4 * out.CHO + 2 * (out.FIBT ?? 0) + 7 * (out.ALC ?? 0);
  } else {
    const own = byNumber.get('208') ?? byNumber.get('957') ?? byNumber.get('958');
    if (own && own.unit === 'kcal') {
      kcal = own.amount;
      stats.energyFromUsda++;
    } else stats.energyMissing++;
  }
  if (kcal !== undefined) {
    out.ENERC_KCAL = round1(kcal);
    out.ENERC_KJ = round1(kcal * KJ_PER_KCAL);
  }
  return out;
}

/** Swedish names and categories from the translation cache; absent entries mean no Swedish row. */
export interface UsdaTranslations {
  names: Readonly<Record<string, { en: string; sv: string }>>;
  categories: Readonly<Record<string, string>>;
}

export function mapUsdaFood(food: UsdaInput, translations: UsdaTranslations, stats: UsdaStats = newUsdaStats()): MappedFood {
  const en = food.description.trim();
  const categoryEn = food.foodCategory?.description?.trim() || null;
  const cached = translations.names[String(food.fdcId)];
  // A cached translation of an older wording of the description is not used.
  const sv = cached && cached.en === en ? cached.sv : null;
  return {
    id: `usda:${food.fdcId}`,
    source: 'usda',
    scientificName: null,
    per100g: mapUsdaNutrients(food.foodNutrients, categoryEn, stats),
    wastePercent: null,
    names: { sv, en },
    category: { sv: sv && categoryEn ? (translations.categories[categoryEn] ?? null) : null, en: categoryEn },
    origin: { sv: 'machine', en: 'source' },
  };
}
