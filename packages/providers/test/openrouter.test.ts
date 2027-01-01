import { describe, expect, it } from 'vitest';
import { earlierItems, earlierLabels } from '@scc/core';
import { OpenRouterModel, ProviderError, parseActivity, parseSearch, parseWeekAdvice, parseJsonContent, parseMealName, parseAmounts, amountUserText, parseLeftovers, parseLinks, parseRecipeReading, hasEarlier, parseRecognition, recallUserText, recognitionSystemPrompt, recognitionUserText } from '../src';

function fakeFetch(status: number, body: unknown, seen?: { body?: any; headers?: any }): typeof fetch {
  return (async (_url: string, init: RequestInit) => {
    if (seen) {
      seen.body = JSON.parse(String(init.body));
      seen.headers = init.headers;
    }
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
}

const image = { base64: 'AAAA', mimeType: 'image/jpeg' as const };

describe('OpenRouterModel.recognize', () => {
  it('sends image, prompt, schema and key, and parses items and cost', async () => {
    const seen: { body?: any; headers?: any } = {};
    const model = new OpenRouterModel({
      apiKey: 'test-key',
      modelId: 'vendor/model',
      fetch: fakeFetch(200, {
        id: 'gen-123',
        model: 'vendor/model-2026',
        choices: [{ message: { content: '{"items":[{"name":"kokt potatis","grams":150,"confidence":0.8,"kind":"primitive"}]}' } }],
        usage: { prompt_tokens: 1200, completion_tokens: 40, cost: 0.0002 },
      }, seen),
    });
    const r = await model.recognize({ image, locale: 'sv', hints: ['köttbullar'] });
    expect(r.items).toEqual([{ name: 'kokt potatis', grams: 150, confidence: 0.8, kind: 'primitive' }]);
    expect(r.modelId).toBe('vendor/model-2026');
    expect(r.usage).toEqual({ inputTokens: 1200, outputTokens: 40, costUsd: 0.0002, ms: expect.any(Number), callId: 'gen-123', output: '{"items":[{"name":"kokt potatis","grams":150,"confidence":0.8,"kind":"primitive"}]}' });
    expect(seen.headers.Authorization).toBe('Bearer test-key');
    expect(seen.body.model).toBe('vendor/model');
    expect(seen.body.response_format.type).toBe('json_schema');
    expect(seen.body.messages[0].content).toContain('Swedish');
    expect(seen.body.messages[1].content[0].text).toContain('köttbullar');
    expect(seen.body.messages[1].content[1].image_url.url).toBe('data:image/jpeg;base64,AAAA');
  });

  it('sends a note with rules for using it, and asks nothing new without one', async () => {
    const seen: { body?: any } = {};
    const reply = { choices: [{ message: { content: '{"items":[{"name":"ris","grams":150,"amountFrom":"stated","confidence":0.8,"kind":"primitive"}]}' } }] };
    const model = new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch: fakeFetch(200, reply, seen) });
    const r = await model.recognize({ image, locale: 'sv', hints: [], note: ' korv stroganoff, 150 g ris ' });
    expect(r.items[0]!.amountFrom).toBe('stated');
    expect(seen.body.messages[0].content).toContain('amountFrom');
    expect(seen.body.messages[1].content[0].text).toContain('korv stroganoff, 150 g ris');
    expect(seen.body.response_format.json_schema.name).toBe('noted_food_recognition');
    for (const note of [undefined, '  ']) {
      await model.recognize({ image, locale: 'sv', hints: [], ...(note !== undefined ? { note } : {}) });
      expect(seen.body.messages[0].content).toBe(recognitionSystemPrompt('sv'));
      expect(seen.body.messages[0].content).not.toContain('amountFrom');
      expect(seen.body.messages[1].content[0].text).toBe('Estimate the food in this photo.');
      expect(seen.body.response_format.json_schema.name).toBe('food_recognition');
    }
    await model.decompose({ dishName: 'gryta', grams: 300, locale: 'sv', note: 'med falukorv' }).catch(() => undefined);
    expect(seen.body.messages[1].content).toContain('med falukorv');
  });

  it('raises ProviderError with status on HTTP errors', async () => {
    const model = new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch: fakeFetch(402, { error: 'credits' }) });
    await expect(model.recognize({ image, locale: 'en', hints: [] })).rejects.toMatchObject({ name: 'ProviderError', status: 402 });
  });
});

describe('parsing model output', () => {
  it('extracts JSON wrapped in a code fence', () => {
    expect(parseJsonContent('```json\n{"items":[]}\n```')).toEqual({ items: [] });
  });

  it('throws on output with no JSON', () => {
    expect(() => parseJsonContent('I cannot see any food.')).toThrow(ProviderError);
  });

  it('drops unusable items and clamps confidence', () => {
    expect(
      parseRecognition({
        items: [
          { name: 'rice', grams: 200, confidence: 1.4, kind: 'primitive' },
          { name: '', grams: 50, confidence: 0.5, kind: 'primitive' },
          { name: 'sauce', grams: -3, confidence: 0.5, kind: 'primitive' },
          { name: 'stew', grams: 300, kind: 'composite' },
        ],
      }),
    ).toEqual([
      { name: 'rice', grams: 200, confidence: 1, kind: 'primitive' },
      { name: 'stew', grams: 300, confidence: 0.5, kind: 'composite' },
    ]);
  });
});

describe('prompts', () => {
  it('label earlier items by meal, only with words that can refer to them', () => {
    const item = (label: string, grams: number) => ({ item: { id: label, label, grams, via: 'live' as const, loggedAt: 1 } });
    const earlier = { now: '2026-11-27 10:00', meals: [{ when: '2026-11-27 08:00', items: [item('Skorpa', 20), item('Bregott', 4.6)] }, { when: '2026-11-26 08:00', items: [item('Kaffe', 200)] }] };
    const text = recallUserText('en till skorpa', [], earlier);
    expect(text).toContain('Meal A, 2026-11-27 08:00: A1 Skorpa 20 g; A2 Bregott 5 g');
    expect(text).toContain('Meal B, 2026-11-26 08:00: B1 Kaffe 200 g');
    expect(recallUserText('', [], earlier)).not.toContain('Skorpa');
    expect(recognitionUserText([], undefined, earlier)).not.toContain('Skorpa');
    const items = [{ name: 'a', grams: 1, kind: 'primitive', repeats: 'b1' }, { name: 'b', grams: 1, kind: 'primitive', repeats: '' }, { name: 'c', grams: 1, kind: 'primitive', repeats: 'C1' }];
    expect(parseRecognition({ items }, earlier).map((i) => i.repeats)).toEqual([3, undefined, undefined]);
  });
  it('list what the person usually has, with the rules for reading words and photos against it', () => {
    const item = (label: string, grams: number) => ({ id: label, label, grams, via: 'live' as const, loggedAt: 1 });
    const usual = [
      { item: item('Annas Pepparkakor', 9), count: 14, words: [] },
      { item: item('Bülow Lakrids', 10), count: 5, words: ['julkalendergodis', 'jul "x"'] },
    ];
    const earlier = { now: 'now', meals: [{ when: 'yesterday 12:00', text: 'julkalendergodis', items: [{ item: item('Bülow Lakrids', 10) }] }], usual };
    const withWords = recognitionUserText([], 'pepparkaka', earlier);
    expect(withWords).toContain('Meal A, yesterday 12:00 (they wrote: "julkalendergodis"): A1 Bülow Lakrids 10 g');
    expect(withWords).toContain('U1 Annas Pepparkakor, 14 times\n');
    expect(withWords).toContain('U2 Bülow Lakrids, 5 times, when they wrote "julkalendergodis", "jul \'x\'"');
    expect(withWords).toContain('Read their words the way someone who knows their habits would');
    expect(withWords).toContain('In the photo, when a food you see matches');
    expect(withWords).toContain('For every other item, repeats is "".');
    const photoOnly = recognitionUserText([], undefined, { ...earlier, meals: [] });
    expect(photoOnly).toContain('U1 Annas Pepparkakor');
    expect(photoOnly).not.toContain('Read their words');
    expect(photoOnly).not.toContain('Meal A');
    expect(photoOnly).toContain('In the photo, when a food you see matches');
    expect(recallUserText('', [], earlier)).not.toContain('Meal A');
    expect(recallUserText('', [], earlier)).toContain('U2 Bülow Lakrids');
    expect(recallUserText('pepparkaka', [], earlier)).toContain('Read their words');
    const items = [{ name: 'a', grams: 1, kind: 'primitive', repeats: 'u2' }, { name: 'b', grams: 1, kind: 'primitive', repeats: 'U3' }];
    expect(parseRecognition({ items }, earlier).map((i) => i.repeats)).toEqual([3, undefined]);
  });
  it('numbers saved dishes R1, R2 after the meals and usual items, lists them with and without words, and maps their label', async () => {
    const item = (label: string, grams: number) => ({ id: label, label, grams, via: 'live' as const, loggedAt: 1 });
    const saved = [{ item: item('Julmustfrallor', 80.4) }, { item: item('Gröt', 300) }];
    const earlier = { now: 'now', meals: [{ when: 'today 08:00', items: [{ item: item('Skorpa', 20) }] }], usual: [{ item: item('Kaffe', 200), count: 3, words: [] }], saved };
    expect(earlierLabels(earlier)).toEqual(['A1', 'U1', 'R1', 'R2']);
    expect(earlierItems(earlier).map((e) => e.item.label)).toEqual(['Skorpa', 'Kaffe', 'Julmustfrallor', 'Gröt']);
    for (const text of [recognitionUserText([], 'julmustfralla', earlier), recognitionUserText([], undefined, { ...earlier, meals: [] })]) {
      expect(text).toContain('Dishes the person has made before, saved as recipes:\nR1 Julmustfrallor, 80 g in all\nR2 Gröt, 300 g in all');
      expect(text).toContain('("julmustfralla" is "Julmustfrallor")');
      expect(text).toContain('For every other item, repeats is "".');
    }
    const only = { now: 'now', meals: [], saved };
    expect(hasEarlier(only, false)).toBe(true);
    expect(recallUserText('', [], only)).toContain('R2 Gröt');
    const items = [{ name: 'a', grams: 1, kind: 'primitive', repeats: 'R2' }, { name: 'b', grams: 1, kind: 'primitive', repeats: 'R3' }];
    expect(parseRecognition({ items }, only).map((i) => i.repeats)).toEqual([2, undefined]);
    expect(parseRecognition({ items }, earlier).map((i) => i.repeats)).toEqual([4, undefined]);
  });
  it('asks for repeats from a photo alone when there are usual items', async () => {
    const seen: { body?: any } = {};
    const reply = { choices: [{ message: { content: '{"items":[]}' } }] };
    const model = new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch: fakeFetch(200, reply, seen) });
    const usual = [{ item: { id: 'a', label: 'Annas Pepparkakor', grams: 9, via: 'live' as const, loggedAt: 1 }, count: 3, words: [] }];
    await model.recognize({ image, locale: 'sv', hints: [], earlier: { now: 'now', meals: [], usual } });
    expect(JSON.stringify(seen.body.response_format)).toContain('repeats');
    await model.recognize({ image, locale: 'sv', hints: [] });
    expect(JSON.stringify(seen.body.response_format)).not.toContain('repeats');
  });
  it('asks for the number of pieces with a note or packages, never in the benchmark schema, and parses it', async () => {
    const seen: { body?: any } = {};
    const reply = { choices: [{ message: { content: '{"items":[]}' } }] };
    const model = new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch: fakeFetch(200, reply, seen) });
    await model.recognize({ image, locale: 'sv', hints: [], packages: true });
    const schema = seen.body.response_format.json_schema.schema.properties.items.items;
    expect(schema.properties.pieces).toEqual({ type: 'number' });
    expect(schema.required).toContain('pieces');
    expect(seen.body.messages[0].content).toContain('- pieces:');
    await model.recognize({ image, locale: 'sv', hints: [] });
    expect(JSON.stringify(seen.body.response_format)).not.toContain('pieces');
    expect(seen.body.messages[0].content).not.toContain('pieces');
    const base = { name: 'a', grams: 18, kind: 'primitive' };
    expect(parseRecognition({ items: [{ ...base, pieces: 2 }, { ...base, pieces: 0 }, { ...base, pieces: -1 }, { ...base, pieces: 'x' }, base] }).map((i) => i.pieces)).toEqual([2, undefined, undefined, undefined, undefined]);
  });
  it('says a counted usual item\'s piece weight without how many, and recent items their pieces', () => {
    const unit = { kind: 'piece' as const, grams: 9 };
    const item = (label: string, grams: number, u?: { kind: 'piece' | 'portion'; grams: number }) => ({ id: label, label, grams, ...(u ? { unit: u } : {}), via: 'live' as const, loggedAt: 1 });
    const usual = [
      { item: item('Annas Pepparkakor', 18, unit), count: 14, words: [] },
      { item: item('Mix', 9, unit), count: 3, words: [] },
      { item: item('Lasagne', 300, { kind: 'portion', grams: 300 }), count: 2, words: [] },
    ];
    const earlier = { now: 'now', meals: [{ when: 'yesterday 12:00', items: [{ item: item('Annas Pepparkakor', 18, unit) }, { item: item('Lasagne', 300) }] }], usual };
    const text = recallUserText('pepparkaka', [], earlier);
    // With a photo the model gets no usual weight to copy.
    expect(recognitionUserText([], 'pepparkaka', earlier)).toContain('U1 Annas Pepparkakor, 14 times');
    expect(recallUserText('pepparkaka', [], earlier, undefined, undefined, 1)).toContain('U1 Annas Pepparkakor, 14 times');
    expect(text).toContain('A1 Annas Pepparkakor 18 g (2 pieces)');
    expect(text).toContain('A2 Lasagne 300 g');
    expect(text).not.toContain('A2 Lasagne 300 g (');
    expect(text).toContain('U1 Annas Pepparkakor, 9 g a piece, 14 times');
    expect(text).toContain('U2 Mix, 9 g a piece, 3 times');
    expect(text).toContain('U3 Lasagne, usually 300 g, 2 times');
    expect(text).toContain('grams is the number of pieces times its piece weight');
  });
  it('name the answer language', () => {
    expect(recognitionSystemPrompt('sv')).toContain('in Swedish');
    expect(recognitionSystemPrompt('en')).toContain('in English');
  });
});

describe('recall', () => {
  const reply = { choices: [{ message: { content: '{"items":[{"name":"äpple","grams":150,"amountFrom":"photo","confidence":0.9,"kind":"primitive"}]}' } }] };
  it('sends the text and every image, and never takes a weight from a photo that was not sent', async () => {
    const seen: { body?: any } = {};
    const model = new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch: fakeFetch(200, reply, seen) });
    const r = await model.recall({ text: '1 äpple', images: [], locale: 'sv', hints: [] });
    expect(r.items[0]).toMatchObject({ grams: 150, amountFrom: 'words' });
    const withPhotos = await model.recall({ text: '', images: [image, image], locale: 'sv', hints: [] });
    expect(withPhotos.items[0]!.amountFrom).toBe('photo');
    expect(seen.body.messages[1].content).toHaveLength(3);
  });
});

describe('leftovers and activity parsing', () => {
  it('maps grams by number and counts unmentioned items as eaten', () => {
    expect(parseLeftovers({ items: [{ number: 2, grams: 140 }, { number: 3, grams: -5 }, { number: 9, grams: 5 }, { number: 1, grams: 'x' }] }, 3)).toEqual([0, 140, 0]);
    expect(() => parseLeftovers({}, 1)).toThrow(ProviderError);
    expect(parseLinks({ links: [{ item: 1, food: 2 }, { item: 2, food: 0, plainer: 'ost' }, { item: 3, food: 9 }, { item: 9, food: 1 }] }, [3, 3, 3])).toEqual([{ option: 1 }, { plainer: 'ost' }, {}]);
    expect(() => parseLinks({}, [1])).toThrow(ProviderError);
  });
  it('reads activity fields and drops unusable ones', () => {
    expect(parseActivity({ stepsPerDay: 10000.4, work: 'seated', sessions: [] })).toEqual({ stepsPerDay: 10000, work: 'seated', sessions: [] });
    expect(parseActivity({ stepsPerDay: null, work: '?', sessions: [{ label: 'gym', minutes: 60, timesPerWeek: 2, intensity: '?' }, { label: 'x' }] })).toEqual({
      work: 'seated',
      sessions: [{ label: 'gym', minutes: 60, timesPerWeek: 2, intensity: 'moderate', countedInSteps: false }],
    });
  });
});

describe('parseWeekAdvice', () => {
  it('keeps up to three non-empty points of each kind', () => {
    expect(parseWeekAdvice({ wentWell: [' Gröt ', '', 3], consider: ['a', 'b', 'c', 'd'] })).toEqual({ wentWell: ['Gröt'], consider: ['a', 'b', 'c'] });
  });
  it('keeps fixes for nutrients the summary shows, and drops one that names none of them', () => {
    const a = parseWeekAdvice(
      { wentWell: ['x'], consider: [], fixes: [{ nutrients: ['vitD', 'omega3', 'nonsense'], text: ' Lax två gånger i veckan. ' }, { nutrients: ['iron'], text: 'Mer bönor.' }, { nutrients: ['vitD'], text: ' ' }] },
      ['vitD', 'omega3', 'salt'],
    );
    expect(a.fixes).toEqual([{ nutrients: ['vitD', 'omega3'], text: 'Lax två gånger i veckan.' }]);
  });
  it('refuses an answer with no advice', () => {
    expect(() => parseWeekAdvice({ wentWell: [], consider: [] })).toThrow(ProviderError);
  });
});

describe('recipe reading', () => {
  it('parses a found recipe, dropping unusable ingredients and capping servings', () => {
    expect(parseRecipeReading({ found: true, title: ' Pasta ', servings: 4, ingredients: [{ name: 'pasta, cooked', grams: 600 }, { name: '', grams: 5 }, { name: 'salt', grams: 0 }, { name: 'cream', grams: 'x' }] })).toEqual({ title: 'Pasta', servings: 4, ingredients: [{ name: 'pasta, cooked', grams: 600 }] });
    expect(parseRecipeReading({ found: true, title: 'A', servings: 5000, ingredients: [{ name: 'x', grams: 1 }] })?.servings).toBe(1000);
    expect(parseRecipeReading({ found: true, title: 'kolor', servings: 150, servingsArePieces: true, ingredients: [{ name: 'x', grams: 1 }] })).toMatchObject({ servings: 150, inPieces: true });
    expect(parseRecipeReading({ found: true, title: 'A', servings: 0, ingredients: [{ name: 'x', grams: 1 }] })).not.toHaveProperty('servings');
  });
  it('gives none when not found, untitled or without usable ingredients', () => {
    expect(parseRecipeReading({ found: false, title: '', servings: 0, ingredients: [] })).toBeUndefined();
    expect(parseRecipeReading({ found: true, title: '', servings: 2, ingredients: [{ name: 'x', grams: 1 }] })).toBeUndefined();
    expect(parseRecipeReading({ found: true, title: 'A', servings: 2, ingredients: [{ name: 'x', grams: -1 }] })).toBeUndefined();
    expect(parseRecipeReading('nope')).toBeUndefined();
  });
  it('sends the page text or screenshots with the reader prompt and returns the recipe', async () => {
    const seen: { body?: any } = {};
    const content = '{"found":true,"title":"Soppa","servings":2,"ingredients":[{"name":"vatten","grams":300}],"recipeImages":[1,7,0]}';
    const model = new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch: fakeFetch(200, { choices: [{ message: { content } }], usage: {} }, seen) });
    const r = await model.readRecipe({ text: 'Title: Soppa', images: [image], locale: 'sv' });
    expect(r.recipe).toEqual({ title: 'Soppa', servings: 2, ingredients: [{ name: 'vatten', grams: 300 }] });
    // Only pictures that were sent count.
    expect(r.recipeImages).toEqual([0]);
    expect(seen.body.messages[0].content).toContain('Swedish');
    expect(seen.body.messages[0].content).toContain('FINISHED dish');
    expect(seen.body.messages[1].content[0].text).toContain('Title: Soppa');
    expect(seen.body.messages[1].content[1].text).toBe('Picture 1:');
    expect(seen.body.messages[1].content[2].image_url.url).toBe('data:image/jpeg;base64,AAAA');
    expect(seen.body.response_format.json_schema.name).toBe('recipe_reading');
    const none = new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch: fakeFetch(200, { choices: [{ message: { content: '{"found":false,"title":"","servings":0,"ingredients":[]}' } }] }) });
    expect((await none.readRecipe({ images: [image], locale: 'en' })).recipe).toBeUndefined();
  });
  it('asks the reading call whether there is a recipe, only when told to', async () => {
    const seen: { body?: any } = {};
    const content = '{"items":[],"nutrition":[],"recipe":{"pictures":[2,9],"inText":false,"eaten":""}}';
    const model = new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch: fakeFetch(200, { choices: [{ message: { content } }], usage: {} }, seen) });
    const r = await model.recognize({ image, more: [image], locale: 'sv', hints: [], findRecipe: true });
    expect(r.recipeFound).toEqual({ pictures: [1], inText: false, words: '' });
    expect(seen.body.messages[0].content).toContain('holds a recipe');
    expect(seen.body.response_format.json_schema.schema.required).toContain('recipe');
    await model.recall({ text: 'soppa', images: [], locale: 'sv', hints: [] });
    expect(seen.body.messages[0].content).not.toContain('holds a recipe');
    expect(seen.body.response_format.json_schema.schema.required).not.toContain('recipe');
  });
  it('tells the recognizer and the recall which recipe the dish is', async () => {
    const line = 'The dish was made from the recipe "Pasta \'x\'". List it as exactly one composite item named exactly "Pasta \'x\'", with kind composite';
    expect(recognitionUserText([], undefined, undefined, 'Pasta "x"')).toContain(line);
    expect(recallUserText('pasta', [], undefined, 'Pasta "x"')).toContain(line);
    expect(recognitionUserText([], undefined)).not.toContain('recipe');
    const seen: { body?: any } = {};
    const model = new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch: fakeFetch(200, { choices: [{ message: { content: '{"items":[]}' } }] }, seen) });
    await model.recognize({ image, locale: 'sv', hints: [], recipeTitle: 'Soppa' });
    expect(seen.body.messages[1].content[0].text).toContain('"Soppa"');
    expect(seen.body.response_format.json_schema.name).toBe('food_recognition');
  });
});

describe('stated nutrition', () => {
  it('attaches values to the item they are about, converting kJ, and leaves out entries without energy', () => {
    const items = parseRecognition({
      items: [{ name: 'Big Arch', grams: 400, kind: 'primitive', confidence: 1 }, { name: 'Pommes', grams: 100, kind: 'primitive', confidence: 1 }],
      nutrition: [
        { item: 1, per: 'portion', kcal: null, kj: 4540, proteinG: 57, fatG: null },
        { item: 2, per: 'total', kcal: null, kj: null, proteinG: 3 },
      ],
    });
    expect(items[0]!.stated).toEqual({ per: 'portion', nutrients: { ENERC_KCAL: 1085, PROT: 57 } });
    expect(items[1]!.stated).toBeUndefined();
  });
});

describe('what the food is served in', () => {
  const dish = { servedIn: 'bowl', scale: 'fork', widthCm: 12, depthCm: 6, fullness: 0.5, gramsPerMl: 1 };
  const read = { widthCm: 12, depthCm: 6, fullness: 0.5, gramsPerMl: 1 };
  const ask = async (json: object, run: (m: OpenRouterModel) => Promise<any>) => {
    const seen: { body?: any } = {};
    const result = await run(new OpenRouterModel({ apiKey: 'k', modelId: 'm', fetch: fakeFetch(200, { choices: [{ message: { content: JSON.stringify(json) } }] }, seen) }));
    return { result, schema: seen.body.response_format.json_schema.schema, system: seen.body.messages[0].content as string };
  };

  it('is answered before the foods, which point at it', async () => {
    const { result, schema } = await ask({ dishes: [dish], items: [{ name: 'a', dish: 1, grams: 10, kind: 'primitive' }, { name: 'b', dish: 0, grams: 10, kind: 'primitive' }] }, (m) => m.recognize({ image, locale: 'sv', hints: [], packages: true }));
    expect(Object.keys(schema.properties)[0]).toBe('dishes');
    expect(result.dishes).toEqual([read]);
    expect(result.items.map((i: any) => i.dish)).toEqual([0, undefined]);
  });

  it('is asked for only with photos, and not for an ingredient of a dish', async () => {
    const amounts = { dishes: [{ ...dish, others: [1, 7] }], foods: [{ food: 1, dish: 1, grams: 30 }], others: [] };
    const foods = [{ name: 'a' }], others = [{ name: 'b', grams: 20 }];
    const withPhoto = await ask(amounts, (m) => m.estimateAmounts({ foods, others, images: [image], locale: 'sv' }));
    expect(withPhoto.result.dishes).toEqual([{ ...read, others: [0] }]);
    expect(withPhoto.result.foods[0].dish).toBe(0);
    for (const more of [{ images: [] }, { images: [image], dish: { name: 'c', grams: 100 } }]) {
      const r = await ask(amounts, (m) => m.estimateAmounts({ foods, others, locale: 'sv', ...more }));
      expect(r.schema.required).not.toContain('dishes');
      expect(r.system).not.toContain('widthCm');
    }
    expect((await ask({ items: [] }, (m) => m.recall({ text: 'x', images: [], locale: 'sv', hints: [] }))).schema.required).not.toContain('dishes');
  });
});

describe('the amounts of added foods', () => {
  it('asks about all of them at once, with the other foods and which of those the person set', () => {
    const text = amountUserText({ foods: [{ name: 'Flingor' }, { name: 'Yoghurt', known: 150 }], note: 'frukost', others: [{ name: 'Banan', grams: 50.4, set: true }], images: [] });
    expect(text).toContain('1. Flingor\n2. Yoghurt (a product; its known serving is 150 g)');
    expect(text).toContain('1. Banan 50 g (set by the person)');
    expect(text).toContain('There is no photo');
  });

  it('keeps usable weights, and never changes what the person set or replaced twice', () => {
    const others = [{ name: 'flingor', grams: 40 }, { name: 'banan', grams: 50, set: true }, { name: 'mjölk', grams: 100 }];
    const food = (n: number, replaces: number) => ({ food: n, grams: 30, stated: false, pieces: 0, portionGrams: 0, replaces });
    const parsed = parseAmounts({ foods: [food(1, 1), food(2, 1), { ...food(3, 0), grams: 0 }], others: [{ other: 1, grams: 10 }, { other: 2, grams: 10 }, { other: 3, grams: 80 }, { other: 9, grams: 1 }] }, 3, others);
    expect(parsed.foods).toEqual([{ grams: 30, stated: false, replaces: 0 }, { grams: 30, stated: false }, { stated: false }]);
    expect(parsed.others).toEqual([{ index: 2, grams: 80 }]);
    expect(() => parseAmounts('x', 1, [])).toThrow(ProviderError);
  });
});

describe('parseMealName', () => {
  it('takes the trimmed name, and none when it is empty or missing', () => {
    expect(parseMealName({ mealName: ' Skinkmacka ', items: [] })).toEqual({ title: 'Skinkmacka' });
    expect(parseMealName({ mealName: '', items: [] })).toEqual({});
    expect(parseMealName({ items: [] })).toEqual({});
  });
});

describe('a product searched for', () => {
  const sources = [{ url: 'https://food.example/burger/', content: 'Testo burger 250 g, 1 234 kcal' }];
  const answer = { found: true, makersOwnSite: true, url: 'https://food.example/burger', per: 'portion', servingGrams: 250, kcal: 1234, proteinG: 30 };

  it('takes values that stand in the maker\'s own search result', () => {
    expect(parseSearch(answer, sources)).toEqual({ servingGrams: 250, nutrition: { per: 'portion', nutrients: { ENERC_KCAL: 1234, PROT: 30 } } });
  });

  it('knows the page however it is addressed', () => {
    expect(parseSearch({ ...answer, url: 'http://www.food.example/burger/' }, sources)).toBeDefined();
  });

  it('takes nothing from another site, an unknown page or a figure the result does not show', () => {
    expect(parseSearch({ ...answer, makersOwnSite: false }, sources)).toBeUndefined();
    expect(parseSearch({ ...answer, url: 'https://other.example/burger' }, sources)).toBeUndefined();
    expect(parseSearch({ ...answer, kcal: 234 }, sources)).toBeUndefined();
    expect(parseSearch({ ...answer, found: false }, sources)).toBeUndefined();
  });
});
