/**
 * Once: the salt in dishes broken down before the instructions said how to give it is corrected (core's
 * withCorrectedSalt), so that history is right without anything to do by hand. Platform-free but for the model.
 */

import { withCorrectedSalt, type ModelCall, type Recipe, type SaltDeps } from '@scc/core';
import { type AppData } from '../data';

/** A dish made within this long of a recipe being read may hold the recipe's own salt. */
const AFTER_READING_MS = 10 * 60_000;

/** Corrects every stored dish that needs it, and remembers when all have been seen. A dish that fails is tried again next time. */
export async function correctStoredSalt(data: AppData, deps: SaltDeps, locale: string): Promise<void> {
  if (await data.getSetting('saltCorrected')) return;
  const read = await data.recipeReadTimes();
  const recipes = (await data.recentRecipes(10_000)).filter((r) => !read.some((at) => r.createdAt >= at && r.createdAt - at < AFTER_READING_MS));
  const corrected: Recipe[] = [];
  const calls: ModelCall[] = [];
  let failed = false;
  for (const r of recipes) {
    try {
      const x = await withCorrectedSalt(deps, r, locale);
      calls.push(...x.calls);
      if (x.recipe) corrected.push(x.recipe);
    } catch {
      failed = true;
    }
  }
  if (corrected.length) await data.saveRecipes(corrected);
  await data.logUsage(calls.map((c) => ({ ...c, at: deps.now(), mode: 'byok' as const })));
  if (!failed) await data.setSetting('saltCorrected', true);
}
