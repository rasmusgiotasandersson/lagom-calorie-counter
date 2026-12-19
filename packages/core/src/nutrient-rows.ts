/**
 * What a meal or an item shows of its nutrients (spec: Nutrition model): the ones people read, grouped, as amounts. A
 * value no food gave is unknown (`value` undefined), never zero; a sum over only part of the inputs is a lower bound.
 * No reference values here: comparison with the recommendations belongs to the week.
 */

import type { Resolved } from './resolve';
import type { NutrientId, NutrientUnit } from './nutrients';
import { NUTRIENT_BY_ID } from './nutrients';

export type NutrientRowGroup = 'energy' | 'macro' | 'fat' | 'vitamin' | 'mineral';

export interface NutrientRow {
  /** The nutrient's id, or 'omega3' for the sum of alpha-linolenic acid, EPA, DPA and DHA. The interface text is keyed by it. */
  readonly key: string;
  readonly unit: NutrientUnit;
  /** In `unit`; undefined when unknown. */
  readonly value: number | undefined;
  /** Summed over only some of the inputs, so the real amount is higher. */
  readonly lowerBound: boolean;
}

export interface NutrientRowGroupResult {
  readonly group: NutrientRowGroup;
  readonly rows: readonly NutrientRow[];
}

const OMEGA3: readonly NutrientId[] = ['F18:3', 'F20:5', 'F22:5', 'F22:6'];

const LAYOUT: readonly { readonly group: NutrientRowGroup; readonly keys: readonly (NutrientId | 'omega3')[] }[] = [
  { group: 'energy', keys: ['ENERC_KCAL'] },
  { group: 'macro', keys: ['PROT', 'FAT', 'CHO', 'SUGFR', 'FIBT', 'ALC'] },
  { group: 'fat', keys: ['FASAT', 'FAMS', 'FAPU', 'omega3', 'CHORL'] },
  { group: 'vitamin', keys: ['VITA', 'VITD', 'VITE', 'THIA', 'RIBF', 'NIAEQ', 'VITB6', 'FOL', 'VITB12', 'VITC'] },
  { group: 'mineral', keys: ['NACL', 'CA', 'P', 'K', 'MG', 'FE', 'ZN', 'ID', 'SE'] },
];

/** The rows of a resolved meal or item, grouped. Alcohol is left out when there is none. */
export function nutrientRows(r: Resolved): readonly NutrientRowGroupResult[] {
  const row = (key: NutrientId | 'omega3'): NutrientRow => {
    const ids = key === 'omega3' ? OMEGA3 : [key];
    const unit = NUTRIENT_BY_ID.get(ids[0]!)!.unit;
    // A sum needs every part, as in the week's measures.
    const values = ids.map((id) => r.nutrients[id]);
    const known = values.every((v) => v !== undefined);
    return { key, unit, value: known ? values.reduce<number>((a, v) => a + v!, 0) : undefined, lowerBound: known && ids.some((id) => r.incomplete.has(id)) };
  };
  return LAYOUT.map(({ group, keys }) => ({
    group,
    rows: keys.map(row).filter((x) => !(x.key === 'ALC' && !(x.value && x.value > 0))),
  }));
}
