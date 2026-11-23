/**
 * Source catalog for all user-visible interface text. English is the source language.
 *
 * Every entry needs a `note`: the context a translator (human or machine) must have. Say where the string
 * appears, what it refers to, the tone, any length limit, and what each {{placeholder}} stands for. The
 * translation step sends the note and the glossary together with the text, never the bare string.
 * `pnpm --filter @scc/mobile i18n:check` fails on an empty note.
 */
export const source = {
  'app.title': {
    text: 'Simple Calorie Counter',
    note: 'The app name, shown as the title at the top of the home screen. A product name: keep short and recognisable; translating it is optional. Max about 25 characters.',
  },
  'capture.button': {
    text: 'Take photo',
    note: 'Label of the main button on the home screen that opens the camera to photograph a meal before eating it. Imperative, short (max 16 characters). The photo is only used for analysis and is not saved.',
  },
  'capture.analyzing': {
    text: 'Analyzing photo…',
    note: 'Status text shown with a spinner while the AI model identifies the food in the photo and estimates portions. Present continuous, ends with an ellipsis character. Max 24 characters.',
  },
  'items.heading': {
    text: 'Items',
    note: 'Heading above the editable list of food items the model recognised in the photo (for example "rice", "chicken"). The user can rename, remove or adjust each one. Plural noun, one or two words.',
  },
  'items.add': {
    text: 'Add item',
    note: 'Button below the list of recognised food items that adds one more food item by hand when the model missed something. Imperative, max 16 characters.',
  },
  'portion.multiplier': {
    text: '×{{factor}}',
    note: 'Quick button that scales the estimated portion of one food item, e.g. ×0.5, ×1, ×1.5. {{factor}} is the multiplier, already formatted as a number for the active locale (decimal comma in Swedish). Keep the × sign; normally no change is needed. Max 6 characters.',
  },
  'portion.grams': {
    text: 'grams',
    note: 'Label next to the numeric field where the user types the weight of a food item in grams. Lowercase unit word, not the abbreviation "g". Max 10 characters.',
  },
  'meal.save': {
    text: 'Save meal',
    note: 'Primary button at the bottom of the review screen that saves the confirmed items to the food log as one meal. Imperative, max 16 characters.',
  },
  'meal.total': {
    text: '{{kcal}} kcal',
    note: 'Total energy of the meal, shown large below the item list and updated as the user edits items. {{kcal}} is a whole number already formatted for the active locale (for example "1 250" in Swedish). Keep the unit "kcal".',
  },
  'settings.language': {
    text: 'Language',
    note: 'Label of the setting where the user chooses the interface language. Noun, one word, shown next to the list of language names.',
  },
  'language.name.en': {
    text: 'English',
    note: 'Name of the English language in the language chooser. By convention each language is named in its own language, so this is "English" in every locale. Never translate.',
  },
  'language.name.sv': {
    text: 'Svenska',
    note: 'Name of the Swedish language in the language chooser. By convention each language is named in its own language, so this is "Svenska" in every locale. Never translate.',
  },
  'attribution.livsmedelsverket': {
    text: 'Food data from the Swedish Food Agency (Livsmedelsverket), licensed under CC BY 4.0.',
    note: 'Attribution line in the About/settings screen footer, required by the CC BY 4.0 licence of the food database. Keep the agency name "Livsmedelsverket" and the licence name "CC BY 4.0" unchanged. Neutral, factual tone. May wrap over two lines.',
  },
} as const satisfies Record<string, { text: string; note: string }>;

export type SourceKey = keyof typeof source;
export type SourceEntry = { text: string; note: string };
