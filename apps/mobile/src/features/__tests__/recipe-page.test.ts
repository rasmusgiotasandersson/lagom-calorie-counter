import { describe, expect, it } from 'vitest';
import { fetchRecipePage, fetchValueRows } from '../recipe-page';

const page = (body: string, type = 'text/html; charset=utf-8', status = 200): typeof fetch =>
  (async () => new Response(body, { status, headers: { 'content-type': type } })) as unknown as typeof fetch;

const recipe = { '@context': 'https://schema.org', '@type': 'Recipe', name: 'Pannkakor', recipeYield: '4', recipeIngredient: ['3 dl vetemjöl', '6 dl mjölk', '3 ägg', '1 krm salt'] };
const html = `<html><head><script type="application/ld+json">${JSON.stringify(recipe)}</script></head><body><p>Pannkakor</p></body></html>`;

const textOf = async (...args: Parameters<typeof fetchRecipePage>) => (await fetchRecipePage(...args))?.text ?? null;

describe('fetching a recipe page', () => {
  it('reads the recipe data of a page', async () => {
    const text = await textOf(' https://example.com/r ', { fetchImpl: page(html) });
    expect(text).toContain('Pannkakor');
    expect(text).toContain('vetemjöl');
  });

  it('only fetches web links', async () => {
    let called = false;
    const fetchImpl = (async () => ((called = true), new Response(html))) as unknown as typeof fetch;
    expect(await textOf('file:///etc/passwd', { fetchImpl })).toBeNull();
    expect(await textOf('pannkakor', { fetchImpl })).toBeNull();
    expect(called).toBe(false);
  });

  it('gives null when the network fails', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await textOf('https://example.com/r', { fetchImpl })).toBeNull();
  });

  it('gives null on a refusal', async () => {
    expect(await textOf('https://example.com/r', { fetchImpl: page(html, 'text/html', 403) })).toBeNull();
  });

  it('gives null for something that is not a web page', async () => {
    expect(await textOf('https://example.com/r.pdf', { fetchImpl: page(html, 'application/pdf') })).toBeNull();
  });

  it('gives null for a page with nothing to read', async () => {
    expect(await textOf('https://example.com/r', { fetchImpl: page('<html><body><div id="app"></div></body></html>') })).toBeNull();
  });

  it('gives up on a page that does not answer', async () => {
    const fetchImpl = ((_: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;
    expect(await textOf('https://example.com/r', { fetchImpl, timeoutMs: 20 })).toBeNull();
  });
});

describe('a long page of products', () => {
  const menu = `<html><body><nav><a href="/values/">Nutrition</a><a href="https://elsewhere.example/">Ad</a></nav>${'<p>Another product on the menu</p>'.repeat(600)}
    <div id="ab-12"><h3>Burger Testo Deluxe</h3><p>Beef, a sesame bun, cheddar, pickled onion, shredded lettuce and the house sauce.</p></div></body></html>`;

  it('is read from the part the link names, with its links', async () => {
    const found = await fetchRecipePage('https://food.example/menu/#ab-12', { fetchImpl: page(menu) });
    expect(found!.text.startsWith('Burger Testo Deluxe')).toBe(true);
    expect(found!.links).toEqual([{ text: 'Nutrition', url: 'https://food.example/values/' }]);
  });

  it('is read from the top when the page has no such part', async () => {
    expect(await textOf('https://food.example/menu/#nothing', { fetchImpl: page(menu) })).toContain('Another product');
  });

  it('gives the rows of a values table that may be the product, with their columns', async () => {
    const row = (name: string, g: number, kcal: number) => `<tr><th>${name}</th><td>${g}</td><td>${kcal}</td></tr>`;
    const values = `<h2>Per serving</h2><table><thead><tr><th>Product</th><th>Weight (g)</th><th>Kcal</th></tr></thead><tbody>${row('Plain salad', 100, 50)}${row('Burger Testo', 200, 500)}${row('Burger Testo Deluxe', 250, 700)}</tbody></table>`;
    const rows = await fetchValueRows('https://food.example/values/', 'Burger Testo Deluxe', { fetchImpl: page(values) });
    expect(rows).toBe('Per serving\nProduct | Weight (g) | Kcal |\nBurger Testo | 200 | 500 |\nBurger Testo Deluxe | 250 | 700 |');
  });
});
