import { describe, expect, it } from 'vitest';
import type { RecipeReadRequest, RecipeReader } from '@scc/core';
import { readRecipeFrom } from '../recipe-request';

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
    const r = await readRecipeFrom({ url: ' https://x.se/r ', shots: [shot] }, reader, async (u) => (u === 'https://x.se/r' ? 'page text' : null), 'sv');
    expect(r.recipe).toEqual(reading);
    expect(r.usage?.modelId).toBe('m');
    expect(calls).toEqual([{ text: 'page text', images: [{ base64: 'large', mimeType: 'image/jpeg' }], locale: 'sv' }]);
  });

  it('goes on with the screenshots when the page cannot be fetched', async () => {
    const { reader, calls } = fake(reading);
    await readRecipeFrom({ url: 'https://x.se/r', shots: [shot] }, reader, async () => null, 'en');
    expect(calls[0]).not.toHaveProperty('text');
  });

  it('does not call the model with nothing to read', async () => {
    const { reader, calls } = fake(reading);
    expect((await readRecipeFrom({ url: 'https://x.se/r', shots: [] }, reader, async () => null, 'en')).recipe).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('is null when the model finds no recipe', async () => {
    expect((await readRecipeFrom({ url: 'u', shots: [] }, fake().reader, async () => 'text', 'en')).recipe).toBeNull();
  });

  it('lets the reader\'s errors through', async () => {
    const reader: RecipeReader = { readRecipe: async () => Promise.reject(new Error('offline')) };
    await expect(readRecipeFrom({ url: 'u', shots: [] }, reader, async () => 'text', 'en')).rejects.toThrow('offline');
  });
});
