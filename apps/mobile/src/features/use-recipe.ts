/** Reading a recipe from a pasted link or screenshots, before the meal is estimated from it. */

import { useCallback } from 'react';
import type { RecipeReading } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { useData, useSecrets } from '../data';
import { currentLocale } from '../i18n';
import { NoApiKeyError } from './errors';
import { readRecipeFrom, type RecipeInput } from './recipe-request';
import { fetchRecipePage, fetchValueRows } from './recipe-page';

/** The reader for the compose screen; a missing key or a failing call throws, for the screen's error phase. */
export function useReadRecipe(): (input: RecipeInput) => Promise<{ readonly recipe: RecipeReading; readonly shots: readonly number[] } | null> {
  const data = useData();
  const secrets = useSecrets();
  return useCallback(
    async (input) => {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const { recipe, shots, calls } = await readRecipeFrom(input, model, { page: fetchRecipePage, values: fetchValueRows }, currentLocale(), model);
      if (calls.length) data.logUsage(calls.map((c) => ({ purpose: 'recipe' as const, ...c, at: Date.now(), mode: 'byok' as const }))).catch(() => undefined);
      return recipe ? { recipe, shots: shots ?? [] } : null;
    },
    [data, secrets],
  );
}
