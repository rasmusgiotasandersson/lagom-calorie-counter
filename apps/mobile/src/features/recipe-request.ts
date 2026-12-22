/** Turning a recipe link and screenshots into one reading request: the part of reading a recipe that needs no phone. */

import type { Locale, RecipeReadResult, RecipeReader, RecipeReading } from '@scc/core';
import { detailsOf, type PendingPhoto } from './pending-photo';

export interface RecipeInput {
  readonly url?: string;
  /** Words that hold the recipe, when there is no link. */
  readonly text?: string;
  readonly shots: readonly PendingPhoto[];
}

/**
 * What the model reads: the page's text (when it could be fetched) and the screenshots, in the larger size small print
 * needs. Null means there was nothing to read or no recipe in it, so the screen offers screenshots. A page that cannot
 * be fetched is not an error, only no text; errors from the reader itself propagate.
 */
export async function readRecipeFrom(
  input: RecipeInput,
  reader: RecipeReader,
  fetchText: (url: string) => Promise<string | null>,
  locale: Locale,
): Promise<{ readonly recipe: RecipeReading | null; readonly shots?: readonly number[]; readonly usage?: Pick<RecipeReadResult, 'modelId' | 'usage'> }> {
  const url = input.url?.trim();
  const text = url ? await fetchText(url) : (input.text?.trim() || null);
  const images = detailsOf(input.shots);
  if (!text && images.length === 0) return { recipe: null };
  const result = await reader.readRecipe({ ...(text ? { text } : {}), ...(images.length ? { images } : {}), locale });
  return { recipe: result.recipe ?? null, shots: result.recipeImages ?? [], usage: { modelId: result.modelId, usage: result.usage } };
}
