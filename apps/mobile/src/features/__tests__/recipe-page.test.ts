import { describe, expect, it } from 'vitest';
import { fetchRecipeText } from '../recipe-page';

const page = (body: string, type = 'text/html; charset=utf-8', status = 200): typeof fetch =>
  (async () => new Response(body, { status, headers: { 'content-type': type } })) as unknown as typeof fetch;

const recipe = { '@context': 'https://schema.org', '@type': 'Recipe', name: 'Pannkakor', recipeYield: '4', recipeIngredient: ['3 dl vetemjöl', '6 dl mjölk', '3 ägg', '1 krm salt'] };
const html = `<html><head><script type="application/ld+json">${JSON.stringify(recipe)}</script></head><body><p>Pannkakor</p></body></html>`;

describe('fetching a recipe page', () => {
  it('reads the recipe data of a page', async () => {
    const text = await fetchRecipeText(' https://example.com/r ', { fetchImpl: page(html) });
    expect(text).toContain('Pannkakor');
    expect(text).toContain('vetemjöl');
  });

  it('only fetches web links', async () => {
    let called = false;
    const fetchImpl = (async () => ((called = true), new Response(html))) as unknown as typeof fetch;
    expect(await fetchRecipeText('file:///etc/passwd', { fetchImpl })).toBeNull();
    expect(await fetchRecipeText('pannkakor', { fetchImpl })).toBeNull();
    expect(called).toBe(false);
  });

  it('gives null when the network fails', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await fetchRecipeText('https://example.com/r', { fetchImpl })).toBeNull();
  });

  it('gives null on a refusal', async () => {
    expect(await fetchRecipeText('https://example.com/r', { fetchImpl: page(html, 'text/html', 403) })).toBeNull();
  });

  it('gives null for something that is not a web page', async () => {
    expect(await fetchRecipeText('https://example.com/r.pdf', { fetchImpl: page(html, 'application/pdf') })).toBeNull();
  });

  it('gives null for a page with nothing to read', async () => {
    expect(await fetchRecipeText('https://example.com/r', { fetchImpl: page('<html><body><div id="app"></div></body></html>') })).toBeNull();
  });

  it('gives up on a page that does not answer', async () => {
    const fetchImpl = ((_: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;
    expect(await fetchRecipeText('https://example.com/r', { fetchImpl, timeoutMs: 20 })).toBeNull();
  });
});
