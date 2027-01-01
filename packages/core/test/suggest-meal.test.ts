import { describe, expect, it } from 'vitest';
import { nameMatchScore, suggestFromRecall, suggestFromRecipe, type RecipeReading, type RecognitionRequest, suggestMeal, suggestNamed, unitFor, type Food, type FoodDatabase, type FoodLinker, type Product, type SuggestDeps } from '../src';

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
            { name: 'kokt potatis', grams: 100, confidence: 0.9, kind: 'primitive', amountFrom: 'stated' },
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
        return { modelId: 'v', usage, items: [{ name: 'kokt potatis', grams: 100, confidence: 0.9, kind: 'primitive' as const, amountFrom: 'stated' as const }] };
      },
    };
    const s = await suggestFromRecall({ ...deps(), recall }, { text: 'två potatisar', images: [], locale: 'sv', hints: [] });
    expect(s.items[0]!.item).toMatchObject({ grams: 100, via: 'live', ref: { kind: 'food', foodId: 'lmv:1' } });
    expect(s.calls[0]!.purpose).toBe('recall');
  });
});

describe('suggestNamed', () => {
  it('links one renamed item alone, keeps its amount, and reports no recognition call', async () => {
    const s = await suggestNamed(deps(), { name: 'kokt potatis', grams: 140, kind: 'primitive' }, 'sv');
    expect(s.items).toHaveLength(1);
    expect(s.items[0]!.item).toMatchObject({ label: 'kokt potatis', grams: 140, ref: { kind: 'food', foodId: 'lmv:1' } });
    expect(s.calls).toEqual([]);
  });
  it('breaks a renamed dish down like any dish', async () => {
    const s = await suggestNamed({ ...deps(), decomposer: { decompose: async () => ({ modelId: 'd', usage, ingredients: [{ name: 'pasta kokt', grams: 200 }] }) } }, { name: 'pasta', grams: 200, kind: 'composite' }, 'sv');
    expect(s.items[0]!.item.ref?.kind).toBe('recipe');
    expect(s.calls.map((c) => c.purpose)).toEqual(['decompose']);
  });
});

describe('estimates and remembered choices', () => {
  const estimator = (seen: string[][] = []) => ({
    async estimate(r: { names: readonly string[] }) {
      seen.push([...r.names]);
      return { modelId: 'e', usage, per100g: r.names.map((n) => (n === 'parmesan' ? { ENERC_KCAL: 400, NACL: 1.5 } : { ENERC_KCAL: 50 })) };
    },
  });

  it('estimates the names no food fits, in one call, as foods of their own', async () => {
    const seen: string[][] = [];
    const s = await suggestMeal(deps({ estimator: estimator(seen) }), request);
    expect(seen).toEqual([['okänd grej', 'parmesan']]);
    expect(s.foods.map((f) => [f.names.sv, f.source])).toEqual([['okänd grej', 'estimate'], ['parmesan', 'estimate']]);
    expect(s.foods[1]!.per100g).toMatchObject({ ENERC_KCAL: 400, ENERC_KJ: 1673.6, NA: 600 });
    expect(s.items[1]!.item.ref).toEqual({ kind: 'food', foodId: s.foods[0]!.id });
    expect(s.recipes[0]!.ingredients).toContainEqual({ foodId: s.foods[1]!.id, grams: 6 });
    expect(s.unmatchedIngredients).toEqual([]);
    expect(s.calls.map((c) => c.purpose)).toContain('estimate');
  });

  it('leaves the names for the user when the estimate fails', async () => {
    const s = await suggestMeal(deps({ estimator: { estimate: () => Promise.reject(new Error('offline')) } }), request);
    expect(s.items[1]!.item.ref).toBeUndefined();
    expect(s.foods).toEqual([]);
  });

  it('links a name chosen before at once, with no model call for it', async () => {
    const seen: string[][] = [];
    const s = await suggestMeal(deps({ estimator: estimator(seen), choices: async () => [{ label: 'Grej, okänd', foodId: 'lmv:4' }] }), request);
    expect(s.items[1]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:4' });
    expect(seen).toEqual([['parmesan']]);
  });

  it('adds at most four gap-filling foods after the primary source in the list the model sees', async () => {
    const usda = Array.from({ length: 6 }, (_, i): Food => ({ id: `usda:${i}`, source: 'usda', names: { sv: `Grej, okänd, sort ${i}` }, per100g: { ENERC_KCAL: 80 } }));
    const db: FoodDatabase = { ...foods, async search(q) {
      return [...catalog, ...usda].filter((f) => nameMatchScore(q, f.names.sv!) > 0).map((f) => ({ food: f, score: 0.1 }));
    } };
    const asked: { name: string; options: readonly string[] }[] = [];
    const linker: FoodLinker = { async link(r) { asked.push(...r.items); return { modelId: 'l', usage, picks: r.items.map(() => ({})) }; } };
    await suggestMeal(deps({ foods: db, linker }), request);
    const options = asked.find((a) => a.name === 'okänd grej')!.options;
    expect(options.filter((o) => o.startsWith('Grej, okänd'))).toHaveLength(4);
  });

  it('links a food with exactly the same words wherever it is in the list, with no model call', async () => {
    const pepper: Food = { id: 'usda:9', source: 'usda', names: { sv: 'Grej, okänd' }, per100g: { ENERC_KCAL: 250 } };
    const db: FoodDatabase = { ...foods, async search(q) {
      return [...catalog, pepper].filter((f) => nameMatchScore(q, f.names.sv!) > 0).map((f) => ({ food: f, score: 0.1 }));
    } };
    const asked: string[] = [];
    const linker: FoodLinker = { async link(r) { asked.push(...r.items.map((i) => i.name)); return { modelId: 'l', usage, picks: r.items.map(() => ({})) }; } };
    const s = await suggestMeal(deps({ foods: db, linker }), request);
    expect(s.items[1]!.item.ref).toEqual({ kind: 'food', foodId: 'usda:9' });
    expect(asked).not.toContain('okänd grej');
  });

  it('offers a remembered food for a close name, marked, for the model to judge', async () => {
    const asked: { name: string; options: readonly string[] }[] = [];
    const linker: FoodLinker = {
      async link(r) {
        asked.push(...r.items);
        return { modelId: 'l', usage, picks: r.items.map(() => ({ option: 0 })) };
      },
    };
    const s = await suggestMeal(deps({ linker, choices: async () => [{ label: 'okänd grej, stor', foodId: 'lmv:4' }] }), request);
    expect(asked.find((a) => a.name === 'okänd grej')!.options[0]).toBe('Lingonsylt (chosen before for "okänd grej, stor")');
    expect(s.items[1]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:4' });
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

  it('takes the model\'s pick, and does not ask about exact names', async () => {
    asked.length = 0;
    const s = await suggestMeal(deps({ ...one('köttbullar, kalla'), linker: linker((_, o) => o.indexOf('Köttbullar nöt stekta')) }), request);
    expect(asked.map((a) => a.map((i) => i.name))).toEqual([['köttbullar, kalla']]);
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:2' });
    expect(s.calls.map((c) => c.purpose)).toEqual(['recognize', 'link']);
    await suggestMeal(deps({ ...one('kokt potatis'), linker: linker(() => 0) }), request);
    expect(asked).toHaveLength(1);
  });

  it('asks about each name on its own, so that its food does not hang on the others, and one failure stays with its name', async () => {
    asked.length = 0;
    const items = ['köttbullar, kalla', 'sylt av lingonsylt'].map((name) => ({ name, grams: 100, confidence: 1, kind: 'primitive' as const }));
    const pick = linker((_, o) => o.indexOf('Köttbullar nöt stekta'));
    const failing: FoodLinker = { link: (r) => (r.items[0]!.name.startsWith('sylt') ? Promise.reject(new Error('down')) : pick.link(r)) };
    const vision = { modelId: 'v', async recognize() { return { modelId: 'v', usage, items }; } };
    const s = await suggestMeal(deps({ vision, linker: failing }), request);
    expect(asked.map((a) => a.length)).toEqual([1]);
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:2' });
    asked.length = 0;
    const both = await suggestMeal(deps({ vision, linker: pick }), request);
    expect(asked.map((a) => a.map((i) => i.name)).sort()).toEqual([['köttbullar, kalla'], ['sylt av lingonsylt']]);
    let down = true; // a call that fails once is made again
    const flaky: FoodLinker = { link: (r) => (down ? ((down = false), Promise.reject(new Error('down'))) : pick.link(r)) };
    expect((await suggestMeal(deps({ ...one('köttbullar, kalla'), linker: flaky }), request)).items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:2' });
    // One entry in the ledger, with what both cost.
    const links = both.calls.filter((c) => c.purpose === 'link');
    expect(links).toHaveLength(1);
    expect(links[0]!.usage).toMatchObject({ inputTokens: 20, outputTokens: 10, costUsd: 0.0002 });
  });

  it('takes the model\'s pick over the words, even of another kind than the words suggest', async () => {
    const s = await suggestMeal(deps({ ...one('stekta köttbullar med lingonsylt'), linker: linker((_, o) => o.indexOf('Lingonsylt')) }), request);
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:4' });
  });

  it('takes a plainer name that is exactly a food without asking again', async () => {
    asked.length = 0;
    const s = await suggestMeal(deps({ ...one('ragù'), linker: linker(() => undefined, 'köttfärssås') }), request);
    expect(asked).toHaveLength(1);
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:6' });
  });

  it('asks again from the plainer name\'s list when nothing listed fits, in one more call', async () => {
    asked.length = 0;
    const l = linker((name, o) => (name.startsWith('köttfärssås, hemlagad (') ? o.indexOf('Köttfärssås') : undefined), 'köttfärssås, hemlagad');
    const s = await suggestMeal(deps({ ...one('ragù'), linker: l }), request);
    expect(asked.map((a) => a.map((i) => i.name))).toEqual([['ragù'], ['köttfärssås, hemlagad (ragù)']]);
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:6' });
    expect(s.calls.map((c) => c.purpose)).toEqual(['recognize', 'link', 'link']);
  });

  it('asks about a name whose words only appear inside a longer food name', async () => {
    asked.length = 0;
    await suggestMeal(deps({ ...one('köttbullar'), linker: linker(() => 0) }), request);
    expect(asked).toHaveLength(1);
  });

  it('looks up the plainer name when nothing listed fits', async () => {
    const s = await suggestMeal(deps({ ...one('tyttebær'), linker: linker(() => undefined, 'lingonsylt') }), request);
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:4' });
  });

  it('falls back to the matcher when the call fails, but not when the model finds nothing', async () => {
    const failed = await suggestMeal(deps({ ...one('färsk lingonsylt'), linker: { link: async () => { throw new Error('offline'); } } }), request);
    expect(failed.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:4' });
    const none = await suggestMeal(deps({ ...one('färsk lingonsylt'), linker: linker(() => undefined) }), request);
    expect(none.items[0]!.item.ref).toBeUndefined();
    expect(none.items[0]!.candidates.map((c) => c.food.id)).toContain('lmv:4');
  });

  it('looks for a product that is the food when no database food is, any brand, keeping the amount', async () => {
    asked.length = 0;
    const vort: Product = { id: 'product:7', name: 'Vörtbröd', brand: 'Pågen', basis: 'g', packageAmount: 500, per100g: { ENERC_KCAL: 270 }, source: 'off', aliases: [], createdAt: 1, updatedAt: 1 };
    const searched: string[] = [];
    const products = { own: async () => [], source: { search: async (r: { product: string }) => (searched.push(r.product), [vort]), byBarcode: async () => undefined } };
    const l = linker((name, o) => (name === 'vörtbröd' && o[0]?.startsWith('Pågen') ? 0 : undefined), 'bröd');
    const s = await suggestMeal(deps({ ...one('vörtbröd'), linker: l, products, estimator: { estimate: async () => { throw new Error('no estimate wanted'); } } }), request);
    expect(searched).toEqual(['vörtbröd']);
    expect(asked[1]).toEqual([{ name: 'vörtbröd', options: ['Pågen Vörtbröd, 500 g'], product: 'food' }]);
    expect(s.items[0]!.item).toMatchObject({ grams: 112, ref: { kind: 'food', foodId: 'product:7' } }) // the photo's weight, corrected; not the 500 g package;
    expect(s.items[0]!.products).toEqual([vort]);
    expect(s.items[0]!.pack).toBeUndefined();
  });
});

describe('words that refer back to an earlier meal', () => {
  const at = { via: 'live' as const, loggedAt: 1 };
  const recipe = { id: 'r1', name: 'Kardemummaskorpa med Bregott och hårdost', ingredients: [{ foodId: 'lmv:1', grams: 20 }], createdAt: 1, updatedAt: 1 };
  const earlier = {
    now: '2026-11-27 10:00',
    meals: [
      { when: '2026-11-27 08:00', items: [{ item: { id: 'a', label: 'Kardemummaskorpa med Bregott och hårdost', grams: 35, ref: { kind: 'recipe' as const, recipeId: 'r1' }, ...at }, recipe }, { item: { id: 'b', label: 'Kaffe', grams: 200, ref: { kind: 'food' as const, foodId: 'lmv:5' }, ...at } }] },
      { when: '2026-11-26 08:00', items: [{ item: { id: 'c', label: 'Okänt', grams: 50, ...at } }] },
    ],
  };
  const said = (items: { name: string; grams: number; repeats?: number }[]) =>
    deps({ recall: { async recall() { return { modelId: 'v', usage, items: items.map((i) => ({ ...i, confidence: 1, kind: 'primitive' as const, amountFrom: 'stated' as const })) }; } } } as Partial<SuggestDeps>) as SuggestDeps & { recall: never };

  it('copies the earlier item, a dish as a copy of its own so that the meals stay apart, with the new amount', async () => {
    const s = await suggestFromRecall(said([{ name: 'skorpa', grams: 70, repeats: 1 }, { name: 'kaffe', grams: 200, repeats: 2 }]), { text: 'två till skorpor och kaffe', images: [], locale: 'sv', hints: [], earlier });
    const [skorpa, kaffe] = s.items.map((i) => i.item);
    expect(skorpa).toMatchObject({ label: 'Kardemummaskorpa med Bregott och hårdost', grams: 70, ref: { kind: 'recipe' } });
    expect(s.recipes).toHaveLength(1);
    expect(s.recipes[0]).toMatchObject({ name: recipe.name, ingredients: recipe.ingredients });
    expect(s.recipes[0]!.id).not.toBe('r1');
    expect(skorpa!.ref).toEqual({ kind: 'recipe', recipeId: s.recipes[0]!.id });
    expect(kaffe).toMatchObject({ label: 'Kaffe', grams: 200, ref: { kind: 'food', foodId: 'lmv:5' } });
    expect(s.calls.map((c) => c.purpose)).toEqual(['recall']);
  });

  it('looks up an earlier item that has no food by its name, and ignores a number that is not there', async () => {
    const s = await suggestFromRecall(said([{ name: 'grej', grams: 50, repeats: 3 }, { name: 'kokt potatis', grams: 100, repeats: 9 }]), { text: 'samma som igår', images: [], locale: 'sv', hints: [], earlier });
    expect(s.items[0]!.item).toMatchObject({ label: 'Okänt' });
    expect(s.items[1]!.item).toMatchObject({ label: 'kokt potatis', ref: { kind: 'food', foodId: 'lmv:1' } });
  });

  describe('saved dishes', () => {
    it('copies a saved dish as a new recipe of its own, under the name as listed, with the model\'s amount', async () => {
      const saved = { id: 'r9', name: 'Julmustfrallor', ingredients: [{ foodId: 'lmv:1', grams: 60 }, { foodId: 'lmv:5', grams: 20 }], createdAt: 1, updatedAt: 5 };
      const withSaved = { now: '2026-11-27 10:00', meals: [], saved: [{ item: { id: 'saved:r9', label: 'Julmustfrallor', grams: 80, via: 'manual' as const, loggedAt: 5, ref: { kind: 'recipe' as const, recipeId: 'r9' } }, recipe: saved }] };
      const s = await suggestFromRecall(said([{ name: 'julmustfralla', grams: 45, repeats: 1 }]), { text: 'julmustfralla', images: [], locale: 'sv', hints: [], earlier: withSaved });
      expect(s.items[0]!.item).toMatchObject({ label: 'Julmustfrallor', grams: 45, ref: { kind: 'recipe' } });
      expect(s.recipes).toHaveLength(1);
      expect(s.recipes[0]).toMatchObject({ name: 'Julmustfrallor', ingredients: saved.ingredients });
      expect(s.recipes[0]!.id).not.toBe('r9');
      expect(s.items[0]!.item.ref).toEqual({ kind: 'recipe', recipeId: s.recipes[0]!.id });
    });
  });

  describe('usual items', () => {
    const usualEarlier = { now: '2026-11-27 10:00', meals: [], usual: [{ item: { id: 'u', label: 'Annas Pepparkakor', grams: 9, ref: { kind: 'food' as const, foodId: 'product:42' }, ...at }, count: 14, words: ['pepparkaka'] }] };
    const run = (amountFrom: 'photo' | 'words', grams: number, profile?: Partial<SuggestDeps['profile']>) =>
      suggestFromRecall(
        deps({ ...(profile ? { profile: { ...deps().profile, ...profile } } : {}), recall: { async recall() { return { modelId: 'v', usage, items: [{ name: 'pepparkaka', grams, confidence: 1, kind: 'primitive' as const, amountFrom, repeats: 1 }] }; } } } as Partial<SuggestDeps>) as SuggestDeps & { recall: never },
        { text: 'pepparkaka', images: [], locale: 'sv', hints: [], earlier: usualEarlier },
      );
    it('copies the product it is, with the words\' own weight', async () => {
      const s = await run('words', 20);
      expect(s.items[0]!.item).toMatchObject({ label: 'Annas Pepparkakor', grams: 20, ref: { kind: 'food', foodId: 'product:42' } });
    });
    it('corrects a weight judged from a photo like any other, and keeps one from words', async () => {
      expect((await run('photo', 20, { gramsFactor: 0.5 })).items[0]!.item.grams).toBe(10);
      expect((await run('words', 20, { gramsFactor: 0.5 })).items[0]!.item.grams).toBe(20);
    });
  });
});

describe('units: what one step of an amount is', () => {
  it('unitFor: pieces, then a package count, then a repeated piece unit, else one portion; none without weight', () => {
    expect(unitFor(18, { pieces: 2 })).toEqual({ kind: 'piece', grams: 9 });
    expect(unitFor(100, { pieces: 3 })).toEqual({ kind: 'piece', grams: 33.3 });
    expect(unitFor(66, { pack: { product: 'x', showsLabel: false, count: 2 } as never })).toEqual({ kind: 'piece', grams: 33 });
    expect(unitFor(27, {}, { kind: 'piece', grams: 9 })).toEqual({ kind: 'piece', grams: 9 });
    expect(unitFor(300, {}, { kind: 'portion', grams: 250 })).toEqual({ kind: 'portion', grams: 250 });
    expect(unitFor(450, { portion: 300 })).toEqual({ kind: 'portion', grams: 300 });
    expect(unitFor(450, { portion: 300 }, undefined, 330)).toEqual({ kind: 'portion', grams: 330 });
    expect(unitFor(300, { pieces: 0 })).toEqual({ kind: 'portion', grams: 300 });
    expect(unitFor(0, { pieces: 2 })).toBeUndefined();
  });

  const at = { via: 'live' as const, loggedAt: 1 };
  const earlier = { now: 'n', meals: [{ when: 'w', items: [{ item: { id: 'a', label: 'Kaffe', grams: 200, unit: { kind: 'piece' as const, grams: 100 }, ref: { kind: 'food' as const, foodId: 'lmv:5' }, ...at } }] }] };
  const run = (items: object[], withEarlier = false) =>
    suggestFromRecall(
      deps({ recall: { async recall() { return { modelId: 'v', usage, items: items.map((i) => ({ confidence: 1, kind: 'primitive', amountFrom: 'words', ...i })) }; } } } as Partial<SuggestDeps>) as SuggestDeps & { recall: never },
      { text: 'x', images: [], locale: 'sv', hints: [], ...(withEarlier ? { earlier } : {}) },
    );

  it('sets a piece unit from the count the model gave, a portion for a dish, and keeps a repeated piece unit', async () => {
    const s = await run([{ name: 'kokt potatis', grams: 18, pieces: 2 }, { name: 'spaghetti bolognese', grams: 300, kind: 'composite' }, { name: 'kaffe', grams: 300, repeats: 1 }], true);
    const [potatoes, dish, coffee] = s.items.map((i) => i.item);
    expect(potatoes!.unit).toEqual({ kind: 'piece', grams: 9 });
    expect(dish!.unit).toEqual({ kind: 'portion', grams: 300 });
    expect(coffee!.unit).toEqual({ kind: 'piece', grams: 100 });
    expect(coffee!.grams).toBe(300);
  });

  it('a known weight of one piece wins over the model\'s from words; a stated amount stays, and from a photo only a standardized product\'s holds', async () => {
    const s = await run([{ name: 'kaffe', grams: 300, pieces: 2, repeats: 1, amountFrom: 'photo' }, { name: 'kaffe', grams: 450, pieces: 3, repeats: 1, amountFrom: 'stated' }], true);
    expect(s.items[0]!.item).toMatchObject({ grams: 200, unit: { kind: 'piece', grams: 100 } });
    expect(s.items[1]!.item).toMatchObject({ grams: 450, unit: { kind: 'piece', grams: 100 } });
    const pepparkaka: Product = { id: 'product:9', name: 'Annas pepparkakor', basis: 'g', pieceGrams: 4.5, per100g: { ENERC_KCAL: 450 }, source: 'label', aliases: [], createdAt: 1, updatedAt: 1 };
    const products = { own: async () => [pepparkaka], source: { search: async () => [], byBarcode: async () => undefined } };
    const vision = (pieces?: number, standard?: boolean) => ({ modelId: 'v', async recognize() { return { modelId: 'v', usage, items: [{ ...(standard ? { standard } : {}), name: 'pepparkaka', grams: 14, confidence: 1, kind: 'primitive' as const, pack: { product: 'Annas pepparkakor', showsLabel: false }, ...(pieces ? { pieces } : {}) }] }; } });
    const withProduct = await suggestMeal(deps({ vision: vision(2, true), products }), request);
    expect(withProduct.items[0]!.item).toMatchObject({ ref: { foodId: 'product:9' }, grams: 9, unit: { kind: 'piece', grams: 4.5 } });
    // Not standardized: the photo's weight stands, though the model gave no range to test the known one against.
    const judged = await suggestMeal(deps({ vision: vision(2), products }), request);
    expect(judged.items[0]!.item).toMatchObject({ ref: { foodId: 'product:9' }, grams: 16, unit: { kind: 'piece', grams: 8 } });
  });

  it('counts a recipe\'s dish in the pieces the words count, not in its servings', async () => {
    const toffee = { title: 'kolor', servings: 75, ingredients: [{ name: 'kokt potatis', grams: 433 }] };
    const recall = { async recall() { return { modelId: 'v', usage, items: [{ name: 'kolor', grams: 24, confidence: 1, kind: 'composite' as const, amountFrom: 'words' as const, pieces: 4, range: { low: 20, high: 28 } }] }; } };
    const s = await suggestFromRecall({ ...deps(), recall }, { text: 'fyra kolor', images: [], locale: 'sv', hints: [] }, {}, toffee);
    expect(s.items[0]!.item).toMatchObject({ grams: 23.2, unit: { kind: 'piece', grams: 5.8 } });
  });

  it('counts one of a recipe that makes pieces as a piece, from its link alone', async () => {
    const s = await suggestFromRecipe(deps(), { title: 'kolor', servings: 75, inPieces: true, ingredients: [{ name: 'kokt potatis', grams: 433 }] }, 'sv');
    expect(s.items[0]!.item).toMatchObject({ grams: 5.8, unit: { kind: 'piece', grams: 5.8 } });
  });

  it('keeps the model\'s own weight when a known piece weight falls outside its range, unless the product is standardized', async () => {
    const bun = { name: 'kaffe', grams: 70, pieces: 1, repeats: 1, amountFrom: 'words' };
    const items = (await run([
      { ...bun, range: { low: 55, high: 85 } },
      { ...bun, range: { low: 55, high: 120 } },
      { ...bun, range: { low: 55, high: 85 }, standard: true },
      { ...bun, pieces: undefined, range: { low: 55, high: 85 } },
    ], true)).items.map((i) => i.item);
    // 70 g by words, with the range scaled like the estimate; the earlier piece weighed 100 g.
    expect(items[0]).toMatchObject({ grams: 70, unit: { kind: 'piece', grams: 70 } });
    expect(items[1]).toMatchObject({ grams: 100, unit: { kind: 'piece', grams: 100 } });
    expect(items[2]).toMatchObject({ grams: 100, unit: { kind: 'piece', grams: 100 } });
    expect(items[3]!.unit).toEqual({ kind: 'portion', grams: items[3]!.grams });
  });

  it('measures the unit on the final grams, after the correction', async () => {
    const s = await suggestMeal(deps({ vision: { modelId: 'v', async recognize() { return { modelId: 'v', usage, items: [{ name: 'kokt potatis', grams: 100, confidence: 1, kind: 'primitive', pieces: 2 }] }; } } }), request);
    expect(s.items[0]!.item).toMatchObject({ grams: 112, unit: { kind: 'piece', grams: 56 } });
  });
});

describe('a dish from a recipe', () => {
  const recipe: RecipeReading = { title: 'Pasta med sås', servings: 4, ingredients: [{ name: 'pasta kokt', grams: 400 }, { name: 'köttfärssås', grams: 200 }, { name: 'parmesan', grams: 20 }] };
  const seen: RecognitionRequest[] = [];
  const withDish = (name: string) =>
    deps({
      vision: {
        modelId: 'v',
        async recognize(r) {
          seen.push(r);
          return { modelId: 'v', usage, items: [{ name, grams: 300, confidence: 0.8, kind: 'composite' }] };
        },
      },
      decomposer: {
        async decompose() {
          throw new Error('decomposer must not be called');
        },
      },
    });

  it('takes the recipe ingredients without a breakdown call, with one serving as the unit', async () => {
    const s = await suggestMeal(withDish(' pasta MED sås '), request, {}, recipe);
    expect(s.calls.map((c) => c.purpose)).toEqual(['recognize']);
    expect(s.recipes).toHaveLength(1);
    expect(s.recipes[0]!.ingredients).toEqual([{ foodId: 'lmv:5', grams: 400 }, { foodId: 'lmv:6', grams: 200 }]);
    expect(s.items[0]!.item).toMatchObject({ grams: 325, ref: { kind: 'recipe', recipeId: s.recipes[0]!.id }, unit: { kind: 'portion', grams: 155 } });
    expect(s.items[0]!.missing).toEqual([{ name: 'parmesan', grams: 20 }]);
    expect(s.unmatchedIngredients).toEqual(['parmesan']);
  });

  it('resolves nothing when the answer says there is a recipe to read first', async () => {
    const found = { pictures: [0], inText: false, words: '' };
    const d = deps({ vision: { modelId: 'v', recognize: async () => ({ modelId: 'v', usage, items: [{ name: 'pasta kokt', grams: 300, confidence: 0.8, kind: 'primitive' }], recipeFound: found }) } });
    const s = await suggestMeal(d, { ...request, findRecipe: true }, {});
    expect(s).toMatchObject({ items: [], recipeFound: found, calls: [{ purpose: 'recognize' }] });
  });

  it('keeps the unit as computed without servings', async () => {
    const { servings: _, ...noServings } = recipe;
    const s = await suggestMeal(withDish('Pasta med sås'), request, {}, noServings);
    expect(s.items[0]!.item.unit).toEqual({ kind: 'portion', grams: 325 });
    expect(s.recipes).toHaveLength(1);
  });

  it('breaks the dish down as usual when no item has the title', async () => {
    let called = 0;
    const d = { ...withDish('Pasta carbonara'), decomposer: { async decompose() { called++; return { modelId: 'd', usage, ingredients: [{ name: 'pasta kokt', grams: 300 }] }; } } };
    const s = await suggestMeal(d, request, {}, recipe);
    expect(called).toBe(1);
    expect(s.calls.map((c) => c.purpose)).toEqual(['recognize', 'decompose']);
    expect(s.recipes[0]!.ingredients).toEqual([{ foodId: 'lmv:5', grams: 300 }]);
    expect(s.items[0]!.item.unit?.grams).toBe(336);
  });

  it('tells the model which recipe it is, for photos and for words', async () => {
    seen.length = 0;
    await suggestMeal(withDish('Pasta med sås'), request, {}, recipe);
    expect(seen[0]!.recipeTitle).toBe('Pasta med sås');
    expect(request).not.toHaveProperty('recipeTitle');
    let asked: string | undefined;
    const recall = { async recall(r: { recipeTitle?: string }) { asked = r.recipeTitle; return { modelId: 'v', usage, items: [{ name: 'Pasta med sås', grams: 250, confidence: 0.8, kind: 'composite' as const, amountFrom: 'words' as const }] }; } };
    const s = await suggestFromRecall({ ...withDish('x'), recall }, { text: 'pasta', images: [], locale: 'sv', hints: [] }, {}, recipe);
    expect(asked).toBe('Pasta med sås');
    expect(s.items[0]!.item.unit).toEqual({ kind: 'portion', grams: 155 });
  });

  it('suggestFromRecipe gives one serving of the recipe, saved as a recipe', async () => {
    const s = await suggestFromRecipe(withDish('x'), recipe, 'sv');
    expect(s.items).toHaveLength(1);
    expect(s.calls).toEqual([]);
    expect(s.items[0]!.item).toMatchObject({ label: 'Pasta med sås', grams: 150, ref: { kind: 'recipe' }, unit: { kind: 'portion', grams: 155 } });
    expect(s.recipes[0]!.name).toBe('Pasta med sås');
    expect(s.items[0]!.missing).toEqual([{ name: 'parmesan', grams: 20 }]);
  });
});

describe('values the user gave', () => {
  const nutrients = { ENERC_KCAL: 1089, PROT: 57, FAT: 71, CHO: 53, FIBT: 4.19, NACL: 4.16 };
  const recall = (item: object) => ({
    modelId: 'r',
    recall: { async recall() { return { modelId: 'r', usage, items: [{ name: 'Big Arch', grams: 400, confidence: 1, kind: 'composite' as const, amountFrom: 'words' as const, ...item }] }; } },
  });
  const run = (item: object, own: Product[] = []) => {
    const d = deps({ products: { own: async () => own, source: { byBarcode: async () => undefined, search: async () => [] } } });
    const { modelId: _, ...r } = recall(item);
    return suggestFromRecall({ ...d, ...r }, { text: 'en big arch', images: [], locale: 'sv', hints: [] });
  };

  it('logs exactly what was given for one piece, whatever the guessed weight, as a product of their own', async () => {
    const s = await run({ pieces: 2, grams: 800, stated: { per: 'portion', nutrients } });
    const { item, products } = s.items[0]!;
    const p = products![0]!;
    expect(item).toMatchObject({ grams: 800, unit: { kind: 'piece', grams: 400 }, ref: { kind: 'food', foodId: p.id } });
    expect((p.per100g.ENERC_KCAL! * item.grams) / 100).toBeCloseTo(2178, 1);
    expect(p.source).toBe('label');
    expect(s.recipes).toEqual([]);
    expect(s.calls.map((c) => c.purpose)).toEqual(['recall']); // no breakdown, no linking
  });

  it('takes a total as it is, and raises a weight too small for its calories', async () => {
    const s = await run({ pieces: 2, grams: 50, stated: { per: 'total', nutrients } });
    const { item, products } = s.items[0]!;
    expect(item.grams).toBe(121);
    expect((products![0]!.per100g.ENERC_KCAL! * item.grams) / 100).toBeCloseTo(1089, 1);
  });

  it('finds the food again by its name, with the same values and weight a piece', async () => {
    const first = (await run({ pieces: 1, stated: { per: 'portion', nutrients } })).items[0]!.products![0]!;
    const s = await run({ pieces: 1, grams: 246 }, [first]);
    expect(s.items[0]!.item).toMatchObject({ grams: 400, ref: { kind: 'food', foodId: first.id } });
  });
});

describe('a ready-made product from a link or screenshot', () => {
  const run = (recipe: RecipeReading) => {
    const d = deps({ profile: { modelId: 'v', gramsFactor: 1.12 } });
    const vision = { modelId: 'v', async recognize() { return { modelId: 'v', usage, items: [{ name: 'Big Arch', grams: 220, confidence: 0.9, kind: 'composite' as const }] }; } };
    const decomposer = { async decompose(): Promise<never> { throw new Error('not asked'); } };
    return suggestMeal({ ...d, vision, decomposer }, request, {}, recipe);
  };

  it('is one serving as the page has it, not what the photo guesses', async () => {
    const s = await run({ title: 'Big Arch', servings: 1, readyMade: true, ingredients: [{ name: 'pasta kokt', grams: 300 }, { name: 'köttfärssås', grams: 106 }] });
    expect(s.items[0]!.item).toMatchObject({ grams: 406, unit: { kind: 'piece', grams: 406 }, ref: { kind: 'recipe' } });
  });

  it('takes the values a screenshot gives, with no ingredients', async () => {
    const s = await run({ title: 'Big Arch', ingredients: [], servingGrams: 400, nutrition: { per: 'portion', nutrients: { ENERC_KCAL: 1089 }, ingredients: 'vetemjöl, nötkött' } });
    expect(s.items[0]!.products![0]!.ingredients).toBe('vetemjöl, nötkött');
    const { item, products } = s.items[0]!;
    expect(item.grams).toBe(400);
    expect((products![0]!.per100g.ENERC_KCAL! * item.grams) / 100).toBeCloseTo(1089, 1);
  });
});

describe('a photo read before the usual foods are brought in', () => {
  const crispbread = { item: { id: 'u1', via: 'live' as const, loggedAt: 1, label: 'Knäckebröd', grams: 12, ref: { kind: 'food' as const, foodId: 'lmv:1' } }, count: 9, words: [] };
  const sauce = { item: { id: 'u2', via: 'live' as const, loggedAt: 1, label: 'Sås', grams: 40, ref: { kind: 'food' as const, foodId: 'lmv:3' } }, count: 5, words: [] };
  const earlier = { now: 'today 09:00', meals: [], usual: [crispbread, sauce] };
  const seen = (asked: RecognitionRequest[]) => ({
    modelId: 'v',
    async recognize(r: RecognitionRequest) {
      asked.push(r);
      return { modelId: 'v', usage, items: [{ name: 'vitt bröd', grams: 30, confidence: 1, kind: 'primitive' as const }, { name: 'brunsås', grams: 50, confidence: 1, kind: 'primitive' as const }] };
    },
  });

  it('looks without the list, then copies only what the matcher says is the same food', async () => {
    const asked: RecognitionRequest[] = [];
    const s = await suggestMeal(deps({ vision: seen(asked), matcher: { matchUsual: async () => ({ picks: [undefined, 1], modelId: 'm', usage }) } }), { ...request, earlier });
    expect(asked[0]!.earlier).toBeUndefined();
    expect(asked[0]!.separate).toBe(true);
    expect(s.items[0]!.item.label).toBe('vitt bröd');
    expect(s.items[1]!.item).toMatchObject({ label: 'Sås', ref: { kind: 'food', foodId: 'lmv:3' } });
    expect(s.calls.map((c) => c.purpose)).toEqual(['recognize', 'link']);
  });

  it('keeps the foods as seen when matching fails', async () => {
    const s = await suggestMeal(deps({ vision: seen([]), matcher: { matchUsual: () => Promise.reject(new Error('offline')) } }), { ...request, earlier });
    expect(s.items.map((i) => i.item.label)).toEqual(['vitt bröd', 'brunsås']);
  });

  it('looks without the list also with words, and gives the matcher the words', async () => {
    const asked: RecognitionRequest[] = [];
    const said: unknown[] = [];
    await suggestMeal(deps({ vision: seen(asked), matcher: { matchUsual: async (r) => (said.push(r.said), { picks: [], modelId: 'm', usage }) } }), { ...request, note: 'macka', earlier });
    expect(asked.map((r) => r.earlier)).toEqual([undefined]);
    expect(said).toEqual(['macka']);
  });

  it('offers the matcher what was eaten once, lately, with when and the photo', async () => {
    const meals = [{ when: 'yesterday 18:00', items: [{ item: { id: 'v', label: 'Vörtbröd', grams: 40, via: 'live' as const, loggedAt: 1, ref: { kind: 'food' as const, foodId: 'lmv:4' } } }] }];
    let got: Parameters<NonNullable<SuggestDeps['matcher']>['matchUsual']>[0] | undefined;
    await suggestMeal(deps({ vision: seen([]), matcher: { matchUsual: async (r) => ((got = r), { picks: [], modelId: 'm', usage }) } }), { ...request, earlier: { now: 'today', meals } });
    expect(got!.usual).toEqual([{ name: 'Vörtbröd', words: [], when: 'yesterday 18:00' }]);
    expect(got!.image).toBe(request.image);
  });

  it('reads the photo again with the earlier meals when the words point back to them', async () => {
    const asked: RecognitionRequest[] = [];
    const looks = seen(asked);
    const vision = { modelId: 'v', recognize: async (r: RecognitionRequest) => ({ ...(await looks.recognize(r)), ...(r.separate ? { refersBack: true } : {}) }) };
    const s = await suggestMeal(deps({ vision, matcher: { matchUsual: () => Promise.reject(new Error('not asked')) } }), { ...request, note: 'en till', earlier });
    expect(asked.map((r) => r.earlier)).toEqual([undefined, earlier]);
    expect(s.calls.map((c) => c.purpose)).toEqual(['recognize', 'recognize']);
  });
});

describe('bread of one kind is never taken for another', () => {
  const polar = { item: { id: 'u1', via: 'live' as const, loggedAt: 1, label: 'Polarbröd', grams: 35, ref: { kind: 'food' as const, foodId: 'own' } }, count: 9, words: ['macka'] };
  const earlier = { now: 'today 09:00', meals: [], usual: [polar] };
  const said = (bread: object) => ({
    recall: { async recall() { return { modelId: 'v', usage, items: [{ name: 'Polarbröd', ownName: 'rostbröd', grams: 35, confidence: 1, kind: 'primitive' as const, amountFrom: 'words' as const, repeats: 1, bread }] }; } },
    breadKindOf: async () => ({ texture: 'soft' as const, shape: 'flat' as const }),
  });
  const run = (bread: object) => suggestFromRecall(deps(said(bread) as Partial<SuggestDeps>) as never, { text: 'en rostmacka', images: [], locale: 'sv', hints: [], earlier });

  it('drops the habit and keeps the name of what was said', async () => {
    const s = await run({ texture: 'soft', shape: 'loaf' });
    expect(s.items[0]!.item.label).toBe('rostbröd');
    expect(s.items[0]!.item.ref).not.toEqual(polar.item.ref);
  });

  it('keeps the habit when nothing said speaks against it', async () => {
    const s = await run({ texture: 'soft' });
    expect(s.items[0]!.item).toMatchObject({ label: 'Polarbröd', ref: polar.item.ref });
  });
});

describe('a finished product read from a link', () => {
  const recipe: RecipeReading = { title: 'Burger Testo', servings: 1, readyMade: true, ingredients: [{ name: 'kokt potatis', grams: 100 }, { name: 'hemlig röra', grams: 300 }] };
  const estimate = async (answers: (() => number | undefined)[]) => {
    const asked: string[][] = [];
    const estimator: NonNullable<SuggestDeps['estimator']> = {
      estimate: async ({ names }) => {
        asked.push([...names]);
        const kcal = answers[asked.length - 1]!();
        return { modelId: 'e', usage, per100g: names.map(() => (kcal === undefined ? undefined : { ENERC_KCAL: kcal })) };
      },
    };
    return { asked, s: await suggestFromRecipe(deps({ estimator }), recipe, 'sv') };
  };
  const fails = () => {
    throw new Error('offline');
  };

  it('asks again for an estimate that failed or came without energy', async () => {
    for (const first of [fails, () => undefined]) {
      const { asked, s } = await estimate([first, () => 300]);
      expect(asked).toEqual([['hemlig röra'], ['hemlig röra']]);
      expect(s.items[0]!.missing).toBeUndefined();
      expect(s.items[0]!.item.grams).toBe(400);
      expect(s.recipes[0]!.ingredients).toHaveLength(2);
    }
  });

  it('leaves what still has no values out of the weight, rather than scaling the rest up over it', async () => {
    const { s } = await estimate([fails, fails]);
    expect(s.items[0]!.missing).toEqual([{ name: 'hemlig röra', grams: 300 }]);
    expect(s.items[0]!.item.grams).toBe(100);
  });

  it('logs the maker\'s values as they are, at the maker\'s weight', async () => {
    const s = await suggestFromRecipe(deps(), { ...recipe, ingredients: [], servingGrams: 250, nutrition: { per: 'portion', nutrients: { ENERC_KCAL: 700 } } }, 'sv');
    expect(s.items[0]!.item.grams).toBe(250);
    expect(s.items[0]!.products![0]!.per100g.ENERC_KCAL).toBe(280);
  });

  it('is never made of the person\'s own bread or an estimate from before', async () => {
    const own: Food = { id: 'estimate:1', source: 'estimate', names: { sv: 'julfralla' }, per100g: { ENERC_KCAL: 100 } };
    const all = [...catalog, own, food('lmv:9', 'Fralla vit')];
    const offered: string[] = [];
    const d = deps({
      foods: { search: async () => all.map((f) => ({ food: f, score: 0.5 })), get: async (id) => all.find((f) => f.id === id), getMany: async (ids) => new Map(all.filter((f) => ids.includes(f.id)).map((f) => [f.id, f])) },
      choices: async () => [{ label: 'fralla', foodId: own.id }, { label: 'vit fralla', foodId: own.id }],
      linker: { link: async ({ items }) => (offered.push(...items.flatMap((i) => i.options)), { modelId: 'l', usage, picks: items.map(() => ({})) }) },
    });
    const made: RecipeReading = { title: 'Burger Testo', readyMade: true, ingredients: [{ name: 'fralla', grams: 80 }] };
    await suggestFromRecipe(d, made, 'sv');
    expect(offered.length).toBeGreaterThan(0);
    expect(offered.filter((o) => o.includes('julfralla'))).toEqual([]);
    // A dish the person cooks may well be made of their own.
    const cooked = await suggestFromRecipe(d, { ...made, readyMade: false }, 'sv');
    expect(cooked.recipes[0]!.ingredients[0]!.foodId).toBe(own.id);
  });
});

describe('a bought product found nowhere else', () => {
  const vision = (brand?: string): SuggestDeps['vision'] => ({
    modelId: 'v',
    recognize: async () => ({ modelId: 'v', usage, items: [{ name: 'burgare', grams: 200, confidence: 1, kind: 'primitive', pack: { product: 'Testo', ...(brand ? { brand } : {}) } }] }),
  });
  const run = async (brand: string | undefined, found: boolean, own: Product[] = []) => {
    const asked: string[] = [];
    const s = await suggestMeal(
      deps({
        vision: vision(brand),
        products: { own: async () => own, source: { byBarcode: async () => undefined, search: async () => [] } },
        searcher: { searchProduct: async ({ name }) => (asked.push(name), { modelId: 's', usage, ...(found ? { found: { servingGrams: 250, nutrition: { per: 'portion', nutrients: { ENERC_KCAL: 700 } } } } : {}) }) },
      }),
      request,
    );
    return { s, asked };
  };

  it('is searched for on the web, and known without a search the next time', async () => {
    const first = await run('Testkedjan', true);
    expect(first.asked).toEqual(['Testkedjan Testo']);
    expect(first.s.items[0]!.item.grams).toBe(250);
    const product = first.s.items[0]!.products![0]!;
    expect(product).toMatchObject({ source: 'web', per100g: { ENERC_KCAL: 280 } });
    expect(first.s.calls.map((c) => c.purpose)).toContain('search');
    const next = await run('Testkedjan', true, [product]);
    expect(next.asked).toEqual([]);
    expect(next.s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: product.id });
  });

  it('is estimated as before when nothing is found, and ordinary food is never searched for', async () => {
    expect((await run('Testkedjan', false)).s.items[0]!.products ?? []).toEqual([]);
    expect((await run(undefined, true)).asked).toEqual([]);
  });
});

describe('a branded product and a habit', () => {
  const usual = { item: { id: 'u', label: 'burgare', grams: 180, ref: { kind: 'food' as const, foodId: 'lmv:1' }, via: 'live' as const, loggedAt: 0 }, words: [], count: 3 };
  const run = async (brand?: string) => {
    const searched: string[] = [];
    const s = await suggestMeal(
      deps({
        vision: { modelId: 'v', recognize: async () => ({ modelId: 'v', usage, items: [{ name: 'burgare', grams: 200, confidence: 1, kind: 'primitive' as const, ...(brand ? { pack: { product: 'Testo', brand } } : {}) }] }) },
        matcher: { matchUsual: async () => ({ modelId: 'm', usage, picks: [0] }) },
        products: { own: async () => [], source: { byBarcode: async () => undefined, search: async () => [] } },
        searcher: { searchProduct: async ({ name }) => (searched.push(name), { modelId: 's', usage }) },
      }),
      { ...request, note: 'Testkedjan Testo', earlier: { now: 'today 12:00', meals: [], usual: [usual] } },
    );
    return { label: s.items[0]!.item.label, searched };
  };

  it('is looked up, not taken for the usual one', async () => {
    expect(await run('Testkedjan')).toEqual({ label: 'burgare', searched: ['Testkedjan Testo'] });
    expect((await run()).searched).toEqual([]);
  });
});

describe('a brand in the words and a repeat', () => {
  const usualBurger = { item: { id: 'u', label: 'burgare', grams: 180, ref: { kind: 'food' as const, foodId: 'lmv:1' }, via: 'live' as const, loggedAt: 0 }, words: [], count: 3 };
  const run = async (product: string) => {
    const searched: string[] = [];
    const s = await suggestFromRecall(
      {
        ...deps({
          products: { own: async () => [], source: { byBarcode: async () => undefined, search: async () => [] } },
          searcher: { searchProduct: async ({ name }) => (searched.push(name), { modelId: 's', usage, found: { servingGrams: 250, nutrition: { per: 'portion', nutrients: { ENERC_KCAL: 700 } } } }) },
        }),
        recall: { recall: async () => ({ modelId: 'r', usage, items: [{ name: 'burgare', grams: 180, confidence: 1, kind: 'composite' as const, amountFrom: 'words' as const, repeats: 1, pack: { product, brand: 'Testkedjan', count: 1 } }] }) },
      },
      { text: `Testkedjan ${product}`, images: [], locale: 'sv', hints: [], earlier: { now: 'today 12:00', meals: [], usual: [usualBurger] } },
    );
    return { item: s.items[0]!.item, searched };
  };

  it('looks up a product that is not what the repeat points at', async () => {
    const { item, searched } = await run('Testo');
    expect(searched).toEqual(['Testkedjan Testo']);
    expect(item).toMatchObject({ label: 'Testkedjan Testo', grams: 250 });
  });

  it('keeps a repeat of the very thing', async () => {
    const { item, searched } = await run('burgare');
    expect(searched).toEqual([]);
    expect(item.ref).toEqual({ kind: 'food', foodId: 'lmv:1' });
  });
});

describe('the words hold over the usual', () => {
  const usualBalls = { item: { id: 'u', label: 'bollar', grams: 120, ref: { kind: 'food' as const, foodId: 'lmv:1' }, via: 'live' as const, loggedAt: 0 }, words: [], count: 3 };
  const run = async (ownName: string, more: string | undefined) => {
    const asked: string[] = [];
    const s = await suggestFromRecall(
      {
        ...deps(),
        judge: { judgeUsual: async ({ said }) => (asked.push(said), { modelId: 'j', usage, more: [more], back: [false] }) },
        recall: { recall: async () => ({ modelId: 'r', usage, items: [{ name: 'bollar', grams: 120, confidence: 1, kind: 'primitive' as const, amountFrom: 'words' as const, repeats: 1, ownName }] }) },
      },
      { text: ownName, images: [], locale: 'sv', hints: [], earlier: { now: 'today 12:00', meals: [], usual: [usualBalls] } },
    );
    return { row: s.items[0]!, asked };
  };

  it('drops the repeat when the words say more, and reads them', async () => {
    const { row, asked } = await run('testbollar', 'testbollar');
    expect(asked).toEqual(['testbollar']);
    expect(row.item.label).toBe('testbollar');
  });

  it('keeps it for another way of saying the same', async () => {
    const { row } = await run('bulle', undefined);
    expect(row.item).toMatchObject({ label: 'bollar', ref: { kind: 'food', foodId: 'lmv:1' } });
  });

  it('asks even when the reading calls the words by the usual name', async () => {
    const s = await suggestFromRecall(
      {
        ...deps(),
        judge: { judgeUsual: async () => ({ modelId: 'j', usage, more: ['testbollar'], back: [false] }) },
        recall: { recall: async () => ({ modelId: 'r', usage, items: [{ name: 'bollar', grams: 120, confidence: 1, kind: 'primitive' as const, amountFrom: 'words' as const, repeats: 1, ownName: 'bollar' }] }) },
      },
      { text: 'testbollar', images: [], locale: 'sv', hints: [], earlier: { now: 'today 12:00', meals: [], usual: [usualBalls] } },
    );
    expect(s.items[0]!.item.label).toBe('testbollar');
  });

  it('asks nothing when the words are the usual name', async () => {
    expect((await run('bollar', 'x')).asked).toEqual([]);
  });
});

describe('a usual food is asked about before it is used', () => {
  const balls = { item: { id: 'u', label: 'Testbollar', grams: 120, ref: { kind: 'food' as const, foodId: 'lmv:1' }, via: 'live' as const, loggedAt: 0 }, words: [], count: 3 };
  const earlier = { now: 'today 12:00', meals: [], usual: [balls] };
  const run = async (text: string, yes: boolean, back = false) => {
    const asked: { usual: string; read: string }[] = [];
    const s = await suggestFromRecall(
      {
        ...deps(),
        confirmUsual: async (q) => (asked.push(q), yes),
        judge: { judgeUsual: async () => ({ modelId: 'j', usage, more: [undefined], back: [back] }) },
        recall: { recall: async () => ({ modelId: 'r', usage, items: [{ name: 'Testbollar', ownName: 'bollar', grams: 120, confidence: 1, kind: 'primitive' as const, amountFrom: 'words' as const, repeats: 1 }] }) },
      },
      { text, images: [], locale: 'sv', hints: [], earlier },
    );
    return { item: s.items[0]!.item, asked };
  };

  it('uses it after a yes', async () => {
    const { item, asked } = await run('bollar', true);
    expect(asked).toEqual([{ usual: 'Testbollar', read: 'bollar' }]);
    expect(item).toMatchObject({ label: 'Testbollar', ref: balls.item.ref });
  });

  it('reads the food as if they never had it after a no', async () => {
    const { item } = await run('bollar', false);
    expect(item.label).toBe('bollar');
    expect(item.ref).not.toEqual(balls.item.ref);
  });

  it('asks nothing when they wrote its name, also among other words', async () => {
    const { item, asked } = await run('testbollar och ett glas mjölk', false);
    expect(asked).toEqual([]);
    expect(item.label).toBe('Testbollar');
  });

  it('asks nothing when they pointed back to it', async () => {
    expect((await run('samma som igår', false, true)).asked).toEqual([]);
  });

  it('asks about a photo, and a name remembered for it does not bring it back', async () => {
    const s = await suggestMeal(
      deps({
        vision: { modelId: 'v', recognize: async () => ({ modelId: 'v', usage, items: [{ name: 'Testbollar', grams: 120, confidence: 1, kind: 'primitive' }] }) },
        matcher: { matchUsual: async () => ({ picks: [0], modelId: 'm', usage }) },
        confirmUsual: async () => false,
        choices: async () => [{ label: 'Testbollar', foodId: 'lmv:1' }],
      }),
      { ...request, earlier },
    );
    expect(s.items[0]!.item.ref).not.toEqual(balls.item.ref);
  });
});
