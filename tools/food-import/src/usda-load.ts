/** Reads the two FoodData Central JSON downloads. The files are large (SR Legacy is about 210 MB), so each is parsed once. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { UsdaFood, UsdaTranslations } from './usda';

/** The committed cache of machine-translated Swedish names, so a rebuild never pays for a translation twice. */
export const TRANSLATIONS_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/usda-sv.json');

export const FOUNDATION_FILE = 'FoodData_Central_foundation_food_json_2026-10-29.json';
export const SR_LEGACY_FILE = 'FoodData_Central_sr_legacy_food_json_2018-04.json';

export function loadUsda(dir: string): { foundation: UsdaFood[]; srLegacy: UsdaFood[] } {
  const read = (file: string, key: string): UsdaFood[] => {
    const json = JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as Record<string, UsdaFood[]>;
    const foods = json[key];
    if (!Array.isArray(foods)) throw new Error(`${file} has no ${key} list`);
    return foods;
  };
  return { foundation: read(FOUNDATION_FILE, 'FoundationFoods'), srLegacy: read(SR_LEGACY_FILE, 'SRLegacyFoods') };
}

export function loadTranslations(file: string): UsdaTranslations {
  try {
    const j = JSON.parse(readFileSync(file, 'utf8')) as Partial<UsdaTranslations>;
    return { names: j.names ?? {}, categories: j.categories ?? {} };
  } catch {
    return { names: {}, categories: {} };
  }
}
