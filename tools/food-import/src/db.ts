/** Writes foods.db atomically: build in a temp file next to the target, then rename. */
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { FOODS_MIGRATIONS } from '@scc/core';
import type { MappedFood } from './map';

export const ATTRIBUTION =
  'Food data: Livsmedelsverket (Swedish Food Agency), Livsmedelsdatabasen, licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). ' +
  'Source: https://www.livsmedelsverket.se/livsmedelsdatabasen. Values were converted to canonical units; names and categories are as published.';

export const ATTRIBUTION_USDA =
  'Food data: U.S. Department of Agriculture, Agricultural Research Service, FoodData Central (https://fdc.nal.usda.gov), public domain (CC0 1.0). ' +
  'Datasets: Foundation Foods (October 2026) and SR Legacy (April 2018). Values were converted to canonical units, carbohydrate is available carbohydrate ' +
  '(fibre subtracted) and energy is recomputed with EU factors; Swedish names are machine translations.';

export function writeFoodsDb(target: string, foods: readonly MappedFood[], dataVersion: string, opts: { usdaAttribution?: string } = {}): void {
  mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.tmp`;
  rmSync(tmp, { force: true });
  const db = new DatabaseSync(tmp);
  try {
    FOODS_MIGRATIONS.forEach((sql, i) => {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${i + 1}`);
    });
    db.exec('BEGIN');
    const food = db.prepare('INSERT INTO foods (id, source, scientific_name, per100g, waste_percent, twin_of) VALUES (?, ?, ?, ?, ?, ?)');
    const name = db.prepare('INSERT INTO food_names (food_id, locale, name, category, origin) VALUES (?, ?, ?, ?, ?)');
    for (const f of foods) {
      food.run(f.id, f.source, f.scientificName, JSON.stringify(f.per100g), f.wastePercent, f.twinOf ?? null);
      for (const locale of ['sv', 'en'] as const) {
        const text = f.names[locale];
        if (text !== null) name.run(f.id, locale, text, f.category[locale], f.origin[locale]);
      }
    }
    const meta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
    meta.run('data_version', dataVersion);
    meta.run('attribution', ATTRIBUTION);
    if (opts.usdaAttribution) meta.run('attribution_usda', opts.usdaAttribution);
    db.exec('COMMIT');
    db.exec('VACUUM');
  } finally {
    db.close();
  }
  renameSync(tmp, target);
}
