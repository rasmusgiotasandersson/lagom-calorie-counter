/** Parsing of the Nutrition5k metadata CSVs. Pure: takes text, returns records. */

export interface TruthIngredient {
  readonly id: string;
  readonly name: string;
  readonly grams: number;
  readonly kcal: number;
  readonly fat: number;
  readonly carb: number;
  readonly protein: number;
}

export interface TruthDish {
  readonly id: string;
  readonly kcal: number;
  readonly mass: number;
  readonly fat: number;
  readonly carb: number;
  readonly protein: number;
  readonly ingredients: readonly TruthIngredient[];
}

export interface IngredientInfo {
  readonly id: string;
  readonly name: string;
  readonly kcalPerGram: number;
}

/** Split one CSV line, honouring double quotes (the dataset rarely uses them, but names are free text). */
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

const lines = (text: string) => text.split(/\r?\n/).filter((l) => l.trim() !== '');

/**
 * dish_metadata_*.csv has no header: dish_id, total_calories, total_mass, total_fat, total_carb, total_protein,
 * then repeating groups of 7: ingr_id, ingr_name, grams, calories, fat, carb, protein. The group count comes from
 * the row length. Rows that do not parse are skipped.
 */
export function parseDishMetadata(text: string): TruthDish[] {
  const dishes: TruthDish[] = [];
  for (const line of lines(text)) {
    const f = parseCsvLine(line).map((s) => s.trim());
    if (f.length < 6) continue;
    const num = (i: number) => Number(f[i]);
    const head = [1, 2, 3, 4, 5].map(num);
    if (head.some((n) => !Number.isFinite(n))) continue;
    const ingredients: TruthIngredient[] = [];
    for (let i = 6; i + 6 < f.length; i += 7) {
      const g = [2, 3, 4, 5, 6].map((k) => num(i + k));
      if (g.some((n) => !Number.isFinite(n))) continue;
      ingredients.push({ id: f[i]!, name: f[i + 1]!, grams: g[0]!, kcal: g[1]!, fat: g[2]!, carb: g[3]!, protein: g[4]! });
    }
    dishes.push({ id: f[0]!, kcal: head[0]!, mass: head[1]!, fat: head[2]!, carb: head[3]!, protein: head[4]!, ingredients });
  }
  return dishes;
}

/** ingredients_metadata.csv, header `ingr,id,cal/g,fat(g),carb(g),protein(g)`. */
export function parseIngredientsMetadata(text: string): IngredientInfo[] {
  const out: IngredientInfo[] = [];
  const rows = lines(text);
  for (const line of rows.slice(1)) {
    const f = parseCsvLine(line).map((s) => s.trim());
    const kcalPerGram = Number(f[2]);
    if (f.length < 3 || f[0] === '' || !Number.isFinite(kcalPerGram)) continue;
    out.push({ id: f[1] ?? '', name: f[0]!, kcalPerGram });
  }
  return out;
}

export function parseIdList(text: string): string[] {
  return lines(text).map((l) => l.trim());
}
