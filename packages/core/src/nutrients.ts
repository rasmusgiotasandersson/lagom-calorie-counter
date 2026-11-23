/**
 * Nutrient catalog and vectors.
 *
 * Nutrient ids are EuroFIR component codes, the standard Livsmedelsverket uses and USDA data can be mapped to.
 * Energy is the one exception: EuroFIR uses ENERC for both kJ and kcal, so it is split into ENERC_KCAL and ENERC_KJ.
 * Each nutrient has one canonical unit; importers convert to it.
 *
 * Display names are not here: they are interface text and live in the app's translation files, keyed by id.
 */

export type NutrientUnit = 'kcal' | 'kJ' | 'g' | 'mg' | 'µg';

export type NutrientGroup = 'energy' | 'macro' | 'carbohydrate' | 'fat' | 'fattyAcid' | 'vitamin' | 'mineral' | 'other';

export interface NutrientDef {
  readonly id: string;
  readonly unit: NutrientUnit;
  readonly group: NutrientGroup;
}

const def = (id: string, unit: NutrientUnit, group: NutrientGroup): NutrientDef => ({ id, unit, group });

export const NUTRIENTS = [
  def('ENERC_KCAL', 'kcal', 'energy'),
  def('ENERC_KJ', 'kJ', 'energy'),
  def('PROT', 'g', 'macro'),
  def('FAT', 'g', 'macro'),
  def('CHO', 'g', 'macro'),
  def('FIBT', 'g', 'macro'),
  def('ALC', 'g', 'macro'),
  def('WATER', 'g', 'other'),
  def('ASH', 'g', 'other'),
  def('SUGAR', 'g', 'carbohydrate'),
  def('SUGAD', 'g', 'carbohydrate'),
  def('SUGFR', 'g', 'carbohydrate'),
  def('MNSAC', 'g', 'carbohydrate'),
  def('DISAC', 'g', 'carbohydrate'),
  def('SUCS', 'g', 'carbohydrate'),
  def('WHOLET', 'g', 'carbohydrate'),
  def('FASAT', 'g', 'fat'),
  def('FAMS', 'g', 'fat'),
  def('FAPU', 'g', 'fat'),
  def('CHORL', 'mg', 'fat'),
  def('F4-10:0', 'g', 'fattyAcid'),
  def('F12:0', 'g', 'fattyAcid'),
  def('F14:0', 'g', 'fattyAcid'),
  def('F16:0', 'g', 'fattyAcid'),
  def('F16:1', 'g', 'fattyAcid'),
  def('F18:0', 'g', 'fattyAcid'),
  def('F18:1', 'g', 'fattyAcid'),
  def('F18:2', 'g', 'fattyAcid'),
  def('F18:3', 'g', 'fattyAcid'),
  def('F20:0', 'g', 'fattyAcid'),
  def('F20:4', 'g', 'fattyAcid'),
  def('F20:5', 'g', 'fattyAcid'),
  def('F22:5', 'g', 'fattyAcid'),
  def('F22:6', 'g', 'fattyAcid'),
  def('VITA', 'µg', 'vitamin'),
  def('RETOL', 'µg', 'vitamin'),
  def('CARTBTOT', 'µg', 'vitamin'),
  def('VITD', 'µg', 'vitamin'),
  def('VITE', 'mg', 'vitamin'),
  def('THIA', 'mg', 'vitamin'),
  def('RIBF', 'mg', 'vitamin'),
  def('NIA', 'mg', 'vitamin'),
  def('NIAEQ', 'mg', 'vitamin'),
  def('VITB6', 'mg', 'vitamin'),
  def('FOL', 'µg', 'vitamin'),
  def('VITB12', 'µg', 'vitamin'),
  def('VITC', 'mg', 'vitamin'),
  def('CA', 'mg', 'mineral'),
  def('FE', 'mg', 'mineral'),
  def('K', 'mg', 'mineral'),
  def('MG', 'mg', 'mineral'),
  def('NA', 'mg', 'mineral'),
  def('NACL', 'g', 'mineral'),
  def('P', 'mg', 'mineral'),
  def('SE', 'µg', 'mineral'),
  def('ZN', 'mg', 'mineral'),
  def('ID', 'µg', 'mineral'),
] as const satisfies readonly NutrientDef[];

export type NutrientId = (typeof NUTRIENTS)[number]['id'];

export const NUTRIENT_BY_ID: ReadonlyMap<string, NutrientDef> = new Map(NUTRIENTS.map((n) => [n.id, n]));

export function isNutrientId(id: string): id is NutrientId {
  return NUTRIENT_BY_ID.has(id);
}

/**
 * Amounts per nutrient, in each nutrient's canonical unit.
 * A missing key means the amount is unknown, never zero: sources leave gaps, and treating a gap as zero would
 * silently understate intake.
 */
export type NutrientVector = Readonly<Partial<Record<NutrientId, number>>>;

/** Scale a per-100 g vector to an absolute amount for `grams` of food. */
export function scaleTo(per100g: NutrientVector, grams: number): NutrientVector {
  if (!Number.isFinite(grams) || grams < 0) throw new RangeError(`grams must be a finite non-negative number, got ${grams}`);
  const factor = grams / 100;
  const out: Partial<Record<NutrientId, number>> = {};
  for (const [id, value] of Object.entries(per100g) as [NutrientId, number][]) out[id] = value * factor;
  return out;
}

/**
 * Add vectors. A nutrient known in some inputs and unknown in others is summed over the inputs that know it;
 * `incomplete` lists those nutrients so the interface can show the total as a lower bound.
 */
export function sum(vectors: readonly NutrientVector[]): { total: NutrientVector; incomplete: Set<NutrientId> } {
  const total: Partial<Record<NutrientId, number>> = {};
  const seenIn = new Map<NutrientId, number>();
  for (const v of vectors) {
    for (const [id, value] of Object.entries(v) as [NutrientId, number][]) {
      total[id] = (total[id] ?? 0) + value;
      seenIn.set(id, (seenIn.get(id) ?? 0) + 1);
    }
  }
  const incomplete = new Set<NutrientId>();
  for (const [id, count] of seenIn) if (count < vectors.length) incomplete.add(id);
  return { total, incomplete };
}
