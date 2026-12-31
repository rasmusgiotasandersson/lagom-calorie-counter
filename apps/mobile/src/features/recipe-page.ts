/** Fetching a recipe page and reducing it to the text a model reads (the cut itself is core's `recipeTextFromHtml`). */

import { isHttpUrl, pageLinks, recipeTextFromHtml, valueRowsFromHtml, type PageLink } from '@scc/core';

const MAX_HTML_CHARS = 3_000_000;
/** Less than this is the empty shell of a page that draws itself with JavaScript, so there is nothing to read. */
const MIN_TEXT_CHARS = 80;

interface FetchOptions {
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
}

/** A page's HTML, or null when it cannot be fetched or is not a web page. */
async function fetchHtml(url: string, opts: FetchOptions): Promise<string | null> {
  if (!isHttpUrl(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 15_000);
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, { headers: { Accept: 'text/html,application/xhtml+xml' }, signal: controller.signal });
    if (!res.ok) return null;
    const type = res.headers.get('content-type');
    if (type && !/html/i.test(type)) return null;
    return (await res.text()).slice(0, MAX_HTML_CHARS);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface RecipePage {
  readonly text: string;
  readonly links: readonly PageLink[];
}

/** The page's readable text and its links, or null when it cannot be fetched or holds no text: the caller then offers screenshots. */
export async function fetchRecipePage(url: string, opts: FetchOptions = {}): Promise<RecipePage | null> {
  const target = url.trim();
  const html = await fetchHtml(target, opts);
  if (html === null) return null;
  const hash = target.indexOf('#');
  const text = recipeTextFromHtml(html, undefined, hash < 0 ? undefined : target.slice(hash + 1));
  return text.length < MIN_TEXT_CHARS ? null : { text, links: pageLinks(html, target) };
}

/** The rows of a maker's values page that may be about the product, or null. */
export async function fetchValueRows(url: string, product: string, opts: FetchOptions = {}): Promise<string | null> {
  const html = await fetchHtml(url, opts);
  return html === null ? null : valueRowsFromHtml(html, product) || null;
}
