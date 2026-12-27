/** The committed answers of tag-foods.ts, and writing them into a foods.db. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { FOODS_MIGRATIONS, type BreadKind } from '@scc/core';

export const TAGS_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/food-tags.json');

/** What a model said of one food: its kind of bread, and Swedish everyday names. */
export interface FoodTags {
  readonly bread?: BreadKind;
  readonly sv?: readonly string[];
}

export const loadTags = (file = TAGS_FILE): Record<string, FoodTags> => JSON.parse(readFileSync(file, 'utf8'));

/**
 * Brings the database to the current schema and writes the tags into it, replacing any before. The data version gets a
 * fingerprint of the tags, so the app installs the new copy; applying the same tags again changes nothing.
 */
export function applyTags(target: string, tags: Readonly<Record<string, FoodTags>>): string {
  const db = new DatabaseSync(target);
  try {
    const at = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    FOODS_MIGRATIONS.slice(at).forEach((sql, i) => {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${at + i + 1}`);
    });
    db.exec('BEGIN');
    db.exec('UPDATE foods SET bread = NULL; DELETE FROM food_everyday_names');
    const bread = db.prepare('UPDATE foods SET bread = ? WHERE id = ?');
    const name = db.prepare("INSERT OR IGNORE INTO food_everyday_names (food_id, locale, name) SELECT id, 'sv', ? FROM foods WHERE id = ?");
    for (const [id, t] of Object.entries(tags)) {
      if (t.bread) bread.run(JSON.stringify(t.bread), id);
      for (const n of t.sv ?? []) name.run(n, id);
    }
    const was = (db.prepare("SELECT value FROM meta WHERE key = 'data_version'").get() as { value: string }).value;
    const fingerprint = createHash('sha256').update(JSON.stringify(tags)).digest('hex').slice(0, 8);
    const version = `${was.split('~')[0]}~${fingerprint}`;
    db.prepare("UPDATE meta SET value = ? WHERE key = 'data_version'").run(version);
    db.exec('COMMIT');
    db.exec('VACUUM');
    return version;
  } finally {
    db.close();
  }
}
