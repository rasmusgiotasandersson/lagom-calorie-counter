/**
 * USDA foods that are a Livsmedelsverket food over again ("Carrots, raw" and "Morot"), so search offers each food once,
 * with Swedish values. Which foods those are is a model's judgement, made once by find-twins.ts and cached here; this
 * module only applies it.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MappedFood } from './map';

/** The committed answers: each judged USDA id, with the Livsmedelsverket id it repeats or null. */
export const TWINS_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/usda-twins.json');

export interface TwinsFile {
  model: string;
  twins: Record<string, string | null>;
  /** Twins far apart in energy, checked again (true: confirmed; false: undone, its twins entry set to null). */
  rechecked?: Record<string, boolean>;
}

export function loadTwins(file: string = TWINS_FILE): Record<string, string | null> {
  try {
    return (JSON.parse(readFileSync(file, 'utf8')) as TwinsFile).twins;
  } catch {
    return {};
  }
}

/** Each USDA food, marked with the Livsmedelsverket food it repeats where the cached answer names one that exists. */
export function markTwins(primary: readonly MappedFood[], usda: readonly MappedFood[], twins: Readonly<Record<string, string | null>>): MappedFood[] {
  const ids = new Set(primary.map((f) => f.id));
  return usda.map((f) => {
    const twin = twins[f.id];
    return twin && ids.has(twin) ? { ...f, twinOf: twin } : f;
  });
}
