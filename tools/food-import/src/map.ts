/**
 * Pure mapping from Livsmedelsverket API JSON to food rows. No I/O.
 */
import { NUTRIENT_BY_ID, isNutrientId, type NutrientId, type NutrientVector } from '@scc/core';

export interface ApiFoodSummary {
  nummer: number;
  namn: string;
  vetenskapligtNamn?: string | null;
}

export interface ApiNutrientValue {
  euroFIRkod: string;
  enhet: string;
  varde?: number | null;
  vardetyp?: string;
  vardetypkod?: string;
}

export interface ApiClassification {
  typ: string;
  kod?: string;
}

/** A food ready to write to foods.db, whichever source it came from. A missing Swedish name means no `sv` row. */
export interface MappedFood {
  id: string;
  source: 'lmv' | 'usda';
  scientificName: string | null;
  per100g: NutrientVector;
  wastePercent: number | null;
  names: { sv: string | null; en: string };
  category: { sv: string | null; en: string | null };
  /** Where each language's name and category came from; Livsmedelsverket's are published, USDA's Swedish ones are machine translations. */
  origin: { sv: 'source' | 'machine'; en: 'source' | 'machine' };
  /** The Livsmedelsverket food this USDA food repeats; such a food is kept for old meals but not searched. */
  twinOf?: string;
}

/** Skipped or dropped entries, keyed by a description, for the end-of-run summary. */
export interface MapStats {
  skippedCodes: Map<string, number>;
  unknownValues: Map<string, number>;
  valueTypes: Map<string, number>;
}

export const newStats = (): MapStats => ({ skippedCodes: new Map(), unknownValues: new Map(), valueTypes: new Map() });

const bump = (m: Map<string, number>, key: string) => m.set(key, (m.get(key) ?? 0) + 1);

/** API codes whose id differs from the NutrientId. */
const CODE_ALIASES: Record<string, string> = { THIACLHCL: 'THIA' };

/**
 * Conversions from an API unit to the canonical unit, per (code, unit). The API reports vitamin A as retinol
 * equivalents and niacin as niacin equivalents; both are already expressed in the canonical mass units, the
 * unit label only names the equivalence.
 */
const UNIT_FACTORS: Record<string, number> = {
  g: 1,
  mg: 1,
  'µg': 1,
  kcal: 1,
  kJ: 1,
  'RE/µg': 1,
  'NE/mg': 1,
};

const MASS_TO_G: Record<string, number> = { g: 1, mg: 1e-3, 'µg': 1e-6 };

/** Convert `value` in `unit` to `canonical`; throws when no clean conversion exists. */
export function convertUnit(code: string, value: number, unit: string, canonical: string): number {
  if (unit === canonical) return value;
  if (unit === 'RE/µg' && canonical === 'µg') return value * (UNIT_FACTORS[unit] ?? 1);
  if (unit === 'NE/mg' && canonical === 'mg') return value * (UNIT_FACTORS[unit] ?? 1);
  const from = MASS_TO_G[unit];
  const to = MASS_TO_G[canonical];
  if (from !== undefined && to !== undefined) return (value * from) / to;
  throw new Error(`No conversion for ${code}: ${unit} -> ${canonical}`);
}

/**
 * Value types N ("Unknown") and X ("Value type not known") say nothing about how the number arose. A nonzero
 * number is still a usable estimate, but a zero of unknown provenance may be a placeholder for a gap, so it is
 * treated as unknown. Explicit zeros (BL below detection, BQ below quantification, LZ logical zero, TR trace,
 * BE best estimate and the analytical types) are kept as measured zeros.
 */
export function isUnverifiedZero(v: ApiNutrientValue): boolean {
  return v.varde === 0 && (v.vardetypkod === 'N' || v.vardetypkod === 'X');
}

export interface MappedNutrients {
  per100g: NutrientVector;
  wastePercent: number | null;
}

export function mapNutrients(values: readonly ApiNutrientValue[], stats: MapStats = newStats()): MappedNutrients {
  const out: Partial<Record<NutrientId, number>> = {};
  let wastePercent: number | null = null;
  for (const v of values) {
    const code = v.euroFIRkod;
    if (v.vardetyp) bump(stats.valueTypes, v.vardetyp);

    let id: string | undefined;
    if (code === 'WASTE') {
      if (v.enhet !== '%') throw new Error(`WASTE has unit ${v.enhet}, expected %`);
    } else if (code === 'ENERC') {
      if (v.enhet === 'kcal') id = 'ENERC_KCAL';
      else if (v.enhet === 'kJ') id = 'ENERC_KJ';
      else throw new Error(`ENERC has unexpected unit ${v.enhet}`);
    } else {
      const aliased = CODE_ALIASES[code] ?? code;
      if (isNutrientId(aliased)) id = aliased;
      else {
        bump(stats.skippedCodes, code);
        continue;
      }
    }

    // A missing value is unknown, not zero: omit the key. "Below limit of detection" and logical zeros carry a
    // numeric 0 and are kept as measured zeros.
    if (typeof v.varde !== 'number' || !Number.isFinite(v.varde) || isUnverifiedZero(v)) {
      bump(stats.unknownValues, code);
      continue;
    }

    if (code === 'WASTE') {
      wastePercent = v.varde;
      continue;
    }
    const canonical = NUTRIENT_BY_ID.get(id as string)!.unit;
    out[id as NutrientId] = convertUnit(code, v.varde, v.enhet, canonical);
  }
  return { per100g: out, wastePercent };
}

/** The "Huvudgrupp" / "Main group" classification is the app-facing category; LanguaL facets are too technical. */
export function mapCategory(classifications: readonly ApiClassification[]): string | null {
  const main = classifications.find((c) => c.typ === 'Huvudgrupp' || c.typ === 'Main group');
  return main?.kod?.trim() || null;
}

export interface FoodInputs {
  summary: ApiFoodSummary;
  nameEn: string;
  nutrients: readonly ApiNutrientValue[];
  classSv: readonly ApiClassification[];
  classEn: readonly ApiClassification[];
}

export function mapFood(input: FoodInputs, stats: MapStats = newStats()): MappedFood {
  const { per100g, wastePercent } = mapNutrients(input.nutrients, stats);
  return {
    id: `lmv:${input.summary.nummer}`,
    source: 'lmv',
    scientificName: input.summary.vetenskapligtNamn?.trim() || null,
    per100g,
    wastePercent,
    names: { sv: input.summary.namn.trim(), en: input.nameEn.trim() },
    category: { sv: mapCategory(input.classSv), en: mapCategory(input.classEn) },
    origin: { sv: 'source', en: 'source' },
  };
}
