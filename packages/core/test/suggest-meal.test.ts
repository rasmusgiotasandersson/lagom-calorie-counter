import { describe, expect, it } from 'vitest';
import { nameMatchScore, suggestFromRecall, suggestMeal, type Food, type FoodDatabase, type FoodLinker, type SuggestDeps } from '../src';

const food = (id: string, sv: string): Food => ({ id, source: 'lmv', names: { sv }, per100g: { ENERC_KCAL: 100 } });
const catalog = [food('lmv:1', 'Potatis kokt'), food('lmv:2', 'Köttbullar nöt stekta'), food('lmv:3', 'Gräddsås'), food('lmv:4', 'Lingonsylt'), food('lmv:5', 'Pasta kokt'), food('lmv:6', 'Köttfärssås')];

/** A naive database: anything sharing a word; core re-ranks. */
const foods: FoodDatabase = {
  async search(q) {
    return catalog.filter((f) => nameMatchScore(q, f.names.sv!) > 0).map((f) => ({ food: f, score: 0.1 }));
  },
  async get(id) {
    return catalog.find((f) => f.id === id);
  },
  async getMany(ids) {
    return new Map(catalog.filter((f) => ids.includes(f.id)).map((f) => [f.id, f]));
  },
};

const usage = { inputTokens: 10, outputTokens: 5, costUsd: 0.0001 };

function deps(overrides: Partial<SuggestDeps> = {}): SuggestDeps {
  let n = 0;
  return {
    vision: {
      modelId: 'v',
      async recognize() {
        return {
          modelId: 'v',
          usage,
          items: [
            { name: 'kokt potatis', grams: 100, confidence: 0.9, kind: 'primitive' },
            { name: 'okänd grej', grams: 20, confidence: 0.3, kind: 'primitive' },
            { name: 'spaghetti bolognese', grams: 300, confidence: 0.8, kind: 'composite' },
          ],
        };
      },
    },
    decomposer: {
      async decompose(r) {
        expect(r.grams).toBe(336); // corrected grams are what gets decomposed
        return { modelId: 'd', usage, ingredients: [{ name: 'pasta kokt', grams: 200 }, { name: 'köttfärssås', grams: 130 }, { name: 'parmesan', grams: 6 }] };
      },
    },
    foods,
    profile: { modelId: 'v', gramsFactor: 1.12 },
    newId: () => `id${n++}`,
    now: () => 1000,
    ...overrides,
  };
}

const request = { image: { base64: 'AA', mimeType: 'image/jpeg' as const }, locale: 'sv', hints: [] };

describe('suggestMeal', () => {
  it('links confident matches, leaves weak ones to the user, and decomposes composites into recipes', async () => {
    const s = await suggestMeal(deps(), request);
    const [potato, unknown, pasta] = s.items;
    expect(potato!.item).toMatchObject({ label: 'kokt potatis', grams: 112, ref: { kind: 'food', foodId: 'lmv:1' } });
    expect(unknown!.item.ref).toBeUndefined();
    expect(pasta!.item.ref).toEqual({ kind: 'recipe', recipeId: s.recipes[0]!.id });
    expect(s.recipes[0]!.ingredients).toEqual([{ foodId: 'lmv:5', grams: 200 }, { foodId: 'lmv:6', grams: 130 }]);
    expect(s.unmatchedIngredients).toEqual(['parmesan']);
    expect(s.calls.map((c) => c.purpose)).toEqual(['recognize', 'decompose']);
  });

  it('keeps the dish as an unresolved item when decomposition fails', async () => {
    const s = await suggestMeal(
      deps({
        decomposer: {
          async decompose() {
            throw new Error('timeout');
          },
        },
      }),
      request,
    );
    expect(s.items[2]!.item.ref).toBeUndefined();
    expect(s.recipes).toEqual([]);
  });

  it('passes what the user wrote to the breakdown, and leaves amounts stated in it uncorrected', async () => {
    const seen: (string | undefined)[] = [];
    const d = deps({
      vision: {
        modelId: 'v',
        async recognize(r) {
          seen.push(r.note);
          return { modelId: 'v', usage, items: [
            { name: 'korv stroganoff', grams: 300, confidence: 0.9, kind: 'composite', amountFrom: 'photo' },
            { name: 'kokt potatis', grams: 100, confidence: 0.9, kind: 'primitive', amountFrom: 'text' },
          ] };
        },
      },
      decomposer: {
        async decompose(r) {
          seen.push(r.note);
          return { modelId: 'd', usage, ingredients: [] };
        },
      },
    });
    const s = await suggestMeal(d, { ...request, note: 'korv stroganoff, 100 g potatis' });
    expect(seen).toEqual(['korv stroganoff, 100 g potatis', 'korv stroganoff, 100 g potatis']);
    expect(s.items.map((i) => i.item.grams)).toEqual([336, 100]);
  });

  it('turns a recall into the same kind of suggestion, with stated amounts untouched', async () => {
    const recall = {
      async recall() {
        return { modelId: 'v', usage, items: [{ name: 'kokt potatis', grams: 100, confidence: 0.9, kind: 'primitive' as const, amountFrom: 'text' as const }] };
      },
    };
    const s = await suggestFromRecall({ ...deps(), recall }, { text: 'två potatisar', images: [], locale: 'sv', hints: [] });
    expect(s.items[0]!.item).toMatchObject({ grams: 100, via: 'recall', ref: { kind: 'food', foodId: 'lmv:1' } });
    expect(s.calls[0]!.purpose).toBe('recall');
  });
});

describe('linking with a model', () => {
  const asked: { name: string; options: readonly string[] }[][] = [];
  const linker = (pick: (name: string, options: readonly string[]) => number | undefined, plainer?: string): FoodLinker => ({
    async link(r) {
      asked.push([...r.items]);
      return { picks: r.items.map((i) => { const option = pick(i.name, i.options); return option === undefined ? (plainer ? { plainer } : {}) : { option }; }), modelId: 'l', usage };
    },
  });
  const request = { image: { base64: '', mimeType: 'image/jpeg' as const }, locale: 'sv', hints: [] };
  const one = (name: string): Partial<SuggestDeps> => ({ vision: { modelId: 'v', async recognize() { return { modelId: 'v', usage, items: [{ name, grams: 100, confidence: 1, kind: 'primitive' }] }; } } });

  it('takes the model\'s pick, and asks once per meal and not about exact names', async () => {
    asked.length = 0;
    const s = await suggestMeal(deps({ ...one('köttbullar, kalla'), linker: linker((_, o) => o.indexOf('Köttbullar nöt stekta')) }), request);
    expect(asked.map((a) => a.map((i) => i.name))).toEqual([['köttbullar, kalla']]);
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:2' });
    expect(s.calls.map((c) => c.purpose)).toEqual(['recognize', 'link']);
    await suggestMeal(deps({ ...one('kokt potatis'), linker: linker(() => 0) }), request);
    expect(asked).toHaveLength(1);
  });

  it('ignores a pick of another kind when the kind is known', async () => {
    const s = await suggestMeal(deps({ ...one('stekta köttbullar med lingonsylt'), linker: linker((_, o) => o.indexOf('Lingonsylt')) }), request);
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:2' });
  });

  it('looks up the plainer name when nothing listed fits', async () => {
    const s = await suggestMeal(deps({ ...one('tyttebær'), linker: linker(() => undefined, 'lingonsylt') }), request);
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:4' });
  });

  it('falls back to the matcher when the call fails or picks nothing', async () => {
    for (const l of [linker(() => undefined), { link: async () => { throw new Error('offline'); } }]) {
      const s = await suggestMeal(deps({ ...one('färsk lingonsylt'), linker: l! }), request);
      expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:4' });
    }
  });
});
