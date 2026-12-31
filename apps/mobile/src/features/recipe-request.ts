/** Turning a recipe link and screenshots into one reading request: the part of reading a recipe that needs no phone. */

import type { Locale, ProductSearcher, RecipeReadResult, RecipeReader, RecipeReading } from '@scc/core';
import { detailsOf, type PendingPhoto } from './pending-photo';
import type { RecipePage } from './recipe-page';

export interface RecipeInput {
  readonly url?: string;
  /** Words that hold the recipe, when there is no link. */
  readonly text?: string;
  readonly shots: readonly PendingPhoto[];
}

export interface RecipePages {
  page(url: string): Promise<RecipePage | null>;
  values(url: string, product: string): Promise<string | null>;
}

type Call = Pick<RecipeReadResult, 'modelId' | 'usage'>;
const callOf = ({ modelId, usage }: RecipeReadResult): Call => ({ modelId, usage });

/**
 * A finished product whose page states no values: its maker's values page is read for it, so they are logged as they
 * are. Any failure leaves the reading as it was, and the product is broken down into ingredients instead.
 */
async function makersValues(recipe: RecipeReading, url: string, reader: RecipeReader, pages: RecipePages, locale: Locale, calls: Call[]): Promise<RecipeReading> {
  try {
    const rows = await pages.values(url, recipe.title);
    if (!rows) return recipe;
    const found = await reader.readRecipe({ text: rows, product: recipe.title, locale });
    calls.push(callOf(found));
    const nutrition = found.recipe?.nutrition;
    if (nutrition?.nutrients.ENERC_KCAL === undefined) return recipe;
    const servingGrams = found.recipe?.servingGrams ?? recipe.servingGrams;
    // Without ingredients: what is logged is the maker's values at the maker's weight.
    return { ...recipe, ingredients: [], nutrition, ...(servingGrams ? { servingGrams } : {}) };
  } catch {
    return recipe;
  }
}

/** As above, searched for on the web when the maker's page did not give them; the site says whose product it is. */
async function searchedValues(recipe: RecipeReading, url: string | undefined, searcher: ProductSearcher, locale: Locale, calls: Call[]): Promise<RecipeReading> {
  try {
    const site = /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(url ?? '')?.[1];
    const r = await searcher.searchProduct({ name: site ? `${recipe.title} (${site})` : recipe.title, locale });
    calls.push({ modelId: r.modelId, usage: r.usage });
    if (!r.found) return recipe;
    const servingGrams = r.found.servingGrams ?? recipe.servingGrams;
    return { ...recipe, ingredients: [], nutrition: r.found.nutrition, ...(servingGrams ? { servingGrams } : {}) };
  } catch {
    return recipe;
  }
}

/**
 * What the model reads: the page's text (when it could be fetched) and the screenshots, in the larger size small print
 * needs. Null means there was nothing to read or no recipe in it, so the screen offers screenshots. A page that cannot
 * be fetched is not an error, only no text; errors from the first reading propagate.
 */
export async function readRecipeFrom(
  input: RecipeInput,
  reader: RecipeReader,
  pages: RecipePages,
  locale: Locale,
  searcher?: ProductSearcher,
): Promise<{ readonly recipe: RecipeReading | null; readonly shots?: readonly number[]; readonly calls: readonly Call[] }> {
  const url = input.url?.trim();
  const page = url ? await pages.page(url) : null;
  const text = url ? page?.text : input.text?.trim();
  const images = detailsOf(input.shots);
  if (!text && images.length === 0) return { recipe: null, calls: [] };
  const links = page?.links ?? [];
  const result = await reader.readRecipe({
    ...(text ? { text } : {}),
    ...(images.length ? { images } : {}),
    ...(links.length ? { links: links.map((l) => `${l.text} (${l.url})`) } : {}),
    locale,
  });
  const calls = [callOf(result)];
  let recipe = result.recipe ?? null;
  const link = result.valuesLink === undefined ? undefined : links[result.valuesLink];
  if (recipe?.readyMade && !recipe.nutrition && link) recipe = await makersValues(recipe, link.url, reader, pages, locale, calls);
  if (recipe?.readyMade && !recipe.nutrition && searcher) recipe = await searchedValues(recipe, url, searcher, locale, calls);
  return { recipe, shots: result.recipeImages ?? [], calls };
}
