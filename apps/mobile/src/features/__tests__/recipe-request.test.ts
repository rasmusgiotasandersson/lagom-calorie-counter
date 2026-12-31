import { describe, expect, it } from 'vitest';
import type { RecipeReadRequest, RecipeReader } from '@scc/core';
import { readRecipeFrom, type RecipePages } from '../recipe-request';

const pages = (text: (url: string) => string | null, rest: { links?: { text: string; url: string }[]; rows?: string | null } = {}): RecipePages => ({
  page: async (u) => {
    const t = text(u);
    return t === null ? null : { text: t, links: rest.links ?? [] };
  },
  values: async () => rest.rows ?? null,
});

const usage = { inputTokens: 1, outputTokens: 1 };
const reading = { title: 'Pannkakor', servings: 4, ingredients: [{ name: 'mjölk', grams: 600 }] };
const shot = { base64: 'small', detail: 'large', mimeType: 'image/jpeg' as const };

const fake = (recipe?: typeof reading) => {
  const calls: RecipeReadRequest[] = [];
  const reader: RecipeReader = { readRecipe: async (r) => (calls.push(r), { ...(recipe ? { recipe } : {}), modelId: 'm', usage }) };
  return { reader, calls };
};

describe('reading a recipe', () => {
  it('sends the page text and the screenshots in their larger size', async () => {
    const { reader, calls } = fake(reading);
    const r = await readRecipeFrom({ url: ' https://x.se/r ', shots: [shot] }, reader, pages((u) => (u === 'https://x.se/r' ? 'page text' : null)), 'sv');
    expect(r.recipe).toEqual(reading);
    expect(r.calls.map((c) => c.modelId)).toEqual(['m']);
    expect(calls).toEqual([{ text: 'page text', images: [{ base64: 'large', mimeType: 'image/jpeg' }], locale: 'sv' }]);
  });

  it('goes on with the screenshots when the page cannot be fetched', async () => {
    const { reader, calls } = fake(reading);
    await readRecipeFrom({ url: 'https://x.se/r', shots: [shot] }, reader, pages(() => null), 'en');
    expect(calls[0]).not.toHaveProperty('text');
  });

  it('does not call the model with nothing to read', async () => {
    const { reader, calls } = fake(reading);
    expect((await readRecipeFrom({ url: 'https://x.se/r', shots: [] }, reader, pages(() => null), 'en')).recipe).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('is null when the model finds no recipe', async () => {
    expect((await readRecipeFrom({ url: 'u', shots: [] }, fake().reader, pages(() => 'text'), 'en')).recipe).toBeNull();
  });

  it('lets the reader\'s errors through', async () => {
    const reader: RecipeReader = { readRecipe: async () => Promise.reject(new Error('offline')) };
    await expect(readRecipeFrom({ url: 'u', shots: [] }, reader, pages(() => 'text'), 'en')).rejects.toThrow('offline');
  });
});

describe('a finished product whose page states no values', () => {
  const product = { title: 'Burger Testo Deluxe', servings: 1, readyMade: true, servingGrams: 240, ingredients: [{ name: 'patty', grams: 100 }] };
  const nutrition = { per: 'portion' as const, nutrients: { ENERC_KCAL: 700 } };
  const links = [{ text: 'Nutrition', url: 'https://food.example/values/' }];
  const two = (second: () => Promise<object>) => {
    const calls: RecipeReadRequest[] = [];
    const reader: RecipeReader = {
      readRecipe: async (r) => (calls.push(r), calls.length === 1 ? { recipe: product, valuesLink: 0, modelId: 'm', usage } : { ...(await second()), modelId: 'm', usage }),
    };
    return { reader, calls };
  };
  const read = (reader: RecipeReader, rows: string | null) => readRecipeFrom({ url: 'https://food.example/menu/', shots: [] }, reader, pages(() => 'menu', { links, rows }), 'en');

  it('gets the maker\'s values from the page its link leads to', async () => {
    const { reader, calls } = two(async () => ({ recipe: { title: 'Burger Testo Deluxe', readyMade: true, ingredients: [], servingGrams: 250, nutrition } }));
    const r = await read(reader, 'Burger Testo Deluxe | 250 | 700');
    expect(r.recipe).toMatchObject({ nutrition, servingGrams: 250, ingredients: [] });
    expect(calls[0]!.links).toEqual(['Nutrition (https://food.example/values/)']);
    expect(calls[1]).toEqual({ text: 'Burger Testo Deluxe | 250 | 700', product: 'Burger Testo Deluxe', locale: 'en' });
    expect(r.calls).toHaveLength(2);
  });

  it('keeps its ingredients when the values are not found', async () => {
    expect((await read(two(async () => ({})).reader, 'other rows')).recipe).toEqual(product);
    expect((await read(two(async () => ({})).reader, null)).recipe).toEqual(product);
    expect((await read(two(async () => Promise.reject(new Error('offline'))).reader, 'rows')).recipe).toEqual(product);
  });

  it('searches for them when the page leads nowhere', async () => {
    const asked: string[] = [];
    const searcher = { searchProduct: async ({ name }: { name: string }) => (asked.push(name), { found: { nutrition }, modelId: 'm', usage }) };
    const { reader } = two(async () => ({}));
    const r = await readRecipeFrom({ url: 'https://www.food.example/menu/', shots: [] }, reader, pages(() => 'menu', { links, rows: null }), 'en', searcher);
    expect(r.recipe).toMatchObject({ nutrition, ingredients: [] });
    expect(asked).toEqual(['Burger Testo Deluxe (food.example)']);
  });
});
