/**
 * Prompts and output schemas, shared by every provider adapter so that swapping the model never changes what is
 * asked. The benchmark imports these too, so it measures exactly what the app sends.
 */

import type { Locale } from '@scc/core';

/** English name of a language, for telling the model what language to answer in. */
export function languageName(locale: Locale): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(locale) ?? locale;
  } catch {
    return locale; // Some JS engines lack Intl.DisplayNames; a BCP 47 tag is still understood by models.
  }
}

/** With a note the prompt gains rules for using it; without one it is exactly the prompt the benchmark measured. */
export function recognitionSystemPrompt(locale: Locale, withNote = false): string {
  const language = languageName(locale);
  return [
    'You estimate the food in a photo for a nutrition-tracking app. The person is about to eat what is shown.',
    '',
    'List each distinct food item that will be eaten. For each item give:',
    `- name: a short everyday name in ${language}, as a food database would list it, including how it is prepared when that matters for nutrition (e.g. "boiled potatoes", "fried egg", "white rice, boiled").`,
    '- grams: your best estimate of the edible weight of that item as served. Exclude plates, packaging and inedible parts such as bones or peel. Judge size from the plate, cutlery, hands and typical portions.',
    '- confidence: 0 to 1, how sure you are of both the identification and the weight.',
    '- kind: "primitive" for a single food that a food composition database lists directly (including simple prepared forms such as "boiled pasta"); "composite" for a mixed dish that should be broken into ingredients (e.g. lasagne, stew, a dressed salad, a sandwich).',
    '',
    'Include visible sauces, dressings, butter, oil and drinks. Do not split a composite dish into its ingredients yourself; that happens later. If there is no food in the photo, return an empty list.',
    ...(withNote
      ? [
          '',
          'The person also wrote a note about the photo. Trust it over your own impression about what the food is, what it contains, and how much of it is eaten. Use the dish names it gives. Judge everything it does not mention from the photo. Add a food that is not visible only if the note says it is eaten too, and leave out what the note says is not eaten.',
          '- amountFrom: "text" if the note states an amount of that food (in any unit) and you converted exactly that amount, without adjusting it; otherwise "photo".',
        ]
      : []),
    'Answer with JSON only, matching the schema.',
  ].join('\n');
}

export function recognitionUserText(hints: readonly string[], note?: string): string {
  const ask = ['Estimate the food in this photo.', ...(note ? [`The person's note about it: ${note}`] : [])];
  if (hints.length === 0) return ask.join('\n');
  return [
    ...ask,
    `For reference, the person often logs: ${hints.join('; ')}.`,
    'These are hints only. The photo takes precedence: use a hint\'s name only when it clearly matches what you see.',
  ].join('\n');
}

export const RECOGNITION_SCHEMA = {
  name: 'food_recognition',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['items'],
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'grams', 'confidence', 'kind'],
          properties: {
            name: { type: 'string' },
            grams: { type: 'number' },
            confidence: { type: 'number' },
            kind: { type: 'string', enum: ['primitive', 'composite'] },
          },
        },
      },
    },
  },
} as const;

export function recallSystemPrompt(locale: Locale): string {
  const language = languageName(locale);
  return [
    'You turn what a person remembers eating or drinking into a list of foods for a nutrition-tracking app. They write in their own words and units, possibly with photos.',
    '',
    'List each distinct food or drink. For each item give:',
    `- name: a short everyday name in ${language}, as a food database would list it, including how it is prepared when that matters for nutrition.`,
    '- grams: the edible weight. When the person states an amount in any unit (pieces, cups, packs, decilitres, grams), convert exactly that amount, using the usual size of that food or the standard size of a named product. Never adjust a stated amount. When no amount is stated, estimate it from a photo if one shows it, otherwise use a typical portion.',
    '- amountFrom: "photo" only if you judged the weight from a photo; otherwise "text".',
    '- confidence: 0 to 1, how sure you are of both the food and the weight.',
    '- kind: "primitive" for a single food that a food composition database lists directly; "composite" for a mixed dish that should be broken into ingredients.',
    '',
    'Include only what the person says they ate or drank. A photo illustrates the text; do not add foods from it that the text excludes. If there is no text, list the food in the photos. Do not split a composite dish into its ingredients. If nothing was eaten, return an empty list.',
    'Answer with JSON only, matching the schema.',
  ].join('\n');
}

export function recallUserText(text: string, hints: readonly string[]): string {
  return [
    `What the person wrote:\n${text.trim() || '(no text, see the photos)'}`,
    ...(hints.length ? [`For reference, the person often logs: ${hints.join('; ')}. These are hints for naming only.`] : []),
  ].join('\n\n');
}

export const RECALL_SCHEMA = {
  name: 'food_recall',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['items'],
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'grams', 'amountFrom', 'confidence', 'kind'],
          properties: {
            name: { type: 'string' },
            grams: { type: 'number' },
            amountFrom: { type: 'string', enum: ['photo', 'text'] },
            confidence: { type: 'number' },
            kind: { type: 'string', enum: ['primitive', 'composite'] },
          },
        },
      },
    },
  },
} as const;

/** Recognition with a note: the items also say which amounts the note states. */
export const NOTED_RECOGNITION_SCHEMA = { ...RECALL_SCHEMA, name: 'noted_food_recognition' } as const;

/**
 * Grams, not shares, and without the served weights: asked for the share of a stated weight, the model overstates what
 * is left when most was eaten (tested 2026-11-24 on 25 benchmark photos with known weights).
 */
export const LEFTOVERS_SYSTEM_PROMPT = [
  'You estimate what a person left uneaten, for a nutrition-tracking app. You get a numbered list of the foods that were served and a photo of what remains.',
  'For every number in the list, give the weight in grams of that food still on the plate. Judge the weight from the photo alone, from the plate, cutlery and typical sizes. Bones, peel, shells and packaging are not leftovers. A food you cannot see is 0.',
  'Answer with JSON only, matching the schema.',
].join('\n');

export function leftoversUserText(names: readonly string[]): string {
  return ['Served:', ...names.map((n, i) => `${i + 1}. ${n}`), '', 'The photo shows what is left.'].join('\n');
}

export const LEFTOVERS_SCHEMA = {
  name: 'leftovers',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['items'],
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['number', 'grams'],
          properties: { number: { type: 'integer' }, grams: { type: 'number' } },
        },
      },
    },
  },
} as const;

export function activitySystemPrompt(locale: Locale): string {
  return [
    "You turn a person's description of their physical activity into structured fields. A fixed formula uses the fields; do not calculate energy yourself.",
    '- stepsPerDay: average steps a day, or null if steps are not mentioned and cannot be taken directly from what is said.',
    '- work: what most of their waking day is like, apart from steps and exercise: "seated" (desk work, studying, driving, or not said), "standing" (shop, teaching, kitchen), "physical" (construction, farm work, nursing on the move).',
    `- sessions: regular exercise and active transport. label in ${languageName(locale)}, short; minutes per occasion; timesPerWeek (a commute both ways counts as two); intensity: "light" (easy walking, yoga), "moderate" (brisk cycling, strength training, swimming at ease), "vigorous" (running, hard intervals, competitive sport); countedInSteps: true for walking and running.`,
    'Include only what the person says. "No regular exercise" means an empty list.',
    'Answer with JSON only, matching the schema.',
  ].join('\n');
}

export const ACTIVITY_SCHEMA = {
  name: 'activity',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['stepsPerDay', 'work', 'sessions'],
    properties: {
      stepsPerDay: { type: ['number', 'null'] },
      work: { type: 'string', enum: ['seated', 'standing', 'physical'] },
      sessions: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['label', 'minutes', 'timesPerWeek', 'intensity', 'countedInSteps'],
          properties: {
            label: { type: 'string' },
            minutes: { type: 'number' },
            timesPerWeek: { type: 'number' },
            intensity: { type: 'string', enum: ['light', 'moderate', 'vigorous'] },
            countedInSteps: { type: 'boolean' },
          },
        },
      },
    },
  },
} as const;

export function decompositionUserText(dishName: string, grams: number, note?: string): string {
  return [
    `Dish: ${dishName}`,
    `Total weight: ${grams} g`,
    ...(note ? [`What the person wrote about the whole meal: ${note}`, 'Where that says what this dish contains or how it was made, follow it. Ignore what concerns other foods.'] : []),
  ].join('\n');
}

export function decompositionSystemPrompt(locale: Locale): string {
  const language = languageName(locale);
  return [
    'You break a dish into its ingredients for a nutrition-tracking app.',
    `Given a dish name and its total weight in grams, list the ingredients as a typical home or restaurant version would contain them. Name each ingredient in ${language} as a food composition database would list it, in the state it is in the finished dish (e.g. "pasta, cooked", "olive oil"). Give grams per ingredient so that they add up to about the total weight. Include fats, sauces and sugar used in cooking.`,
    'Answer with JSON only, matching the schema.',
  ].join('\n');
}

export const DECOMPOSITION_SCHEMA = {
  name: 'recipe_decomposition',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['ingredients'],
    properties: {
      ingredients: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'grams'],
          properties: { name: { type: 'string' }, grams: { type: 'number' } },
        },
      },
    },
  },
} as const;
