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

export function recognitionSystemPrompt(locale: Locale): string {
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
    'Answer with JSON only, matching the schema.',
  ].join('\n');
}

export function recognitionUserText(hints: readonly string[]): string {
  if (hints.length === 0) return 'Estimate the food in this photo.';
  return [
    'Estimate the food in this photo.',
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
