/** Fetching a recipe page and reducing it to the text a model reads (the cut itself is core's `recipeTextFromHtml`). */

import { isHttpUrl, recipeTextFromHtml } from '@scc/core';

const MAX_HTML_CHARS = 3_000_000;
/** Less than this is the empty shell of a page that draws itself with JavaScript, so there is nothing to read. */
const MIN_TEXT_CHARS = 80;

/** The page's readable text, or null when it cannot be fetched or holds none: the caller then offers screenshots. */
export async function fetchRecipeText(url: string, opts: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}): Promise<string | null> {
  const target = url.trim();
  if (!isHttpUrl(target)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 15_000);
  try {
    const res = await (opts.fetchImpl ?? fetch)(target, { headers: { Accept: 'text/html,application/xhtml+xml' }, signal: controller.signal });
    if (!res.ok) return null;
    const type = res.headers.get('content-type');
    if (type && !/html/i.test(type)) return null;
    const text = recipeTextFromHtml((await res.text()).slice(0, MAX_HTML_CHARS));
    return text.length < MIN_TEXT_CHARS ? null : text;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
