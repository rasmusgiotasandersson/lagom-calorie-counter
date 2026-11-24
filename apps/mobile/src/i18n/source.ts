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
  'app.startupFailed': {
    text: 'The app could not start. Details:',
    note: 'Shown on an otherwise empty screen when the app fails to open its local databases at launch; the technical error message follows below it, untranslated. Plain and calm, no blame on the user. Max about 50 characters.',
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
  'capture.choose': {
    text: 'Choose photo',
    note: 'Label of the secondary button on the home screen that opens the phone photo library so the user can pick an existing photo of a meal. Imperative, short (max 16 characters).',
  },
  'capture.permissionDenied': {
    text: 'Camera access is needed to take a photo. You can allow it in the system settings.',
    note: 'Message shown when the user has denied the camera permission and tries to take a photo. Calm, helpful tone; tells where to fix it. Up to two lines.',
  },
  'capture.failed': {
    text: 'Could not read the photo. Try again.',
    note: 'Error message shown when the chosen or captured photo could not be processed (resized) before analysis. Short, neutral. Up to two lines.',
  },
  'common.cancel': {
    text: 'Cancel',
    note: 'Label of buttons that dismiss a dialog or search without doing anything. Imperative, one word.',
  },
  'today.meals': {
    text: 'Meals today',
    note: 'Heading above the list of meals the user has logged today on the home screen. Short noun phrase, max 20 characters.',
  },
  'today.empty': {
    text: 'No meals logged today yet.',
    note: 'Placeholder on the home screen when no meal has been logged today. Friendly, neutral. One line.',
  },
  'today.noKey': {
    text: 'To analyze photos, add your OpenRouter key in Settings. The key stays on your device.',
    note: 'Explanation on the home screen, shown instead of the photo buttons when the user has not yet saved an OpenRouter API key (the key is needed for the AI model that analyzes photos). Friendly and brief; up to three lines.',
  },
  'settings.open': {
    text: 'Open settings',
    note: 'Button that opens the Settings screen, shown next to explanations that need a setting changed (missing or rejected API key). Imperative, max 20 characters.',
  },
  'settings.title': {
    text: 'Settings',
    note: 'Title of the Settings screen and the label of the link that opens it from the home screen header. One word.',
  },
  'kcal.value': {
    text: '{{kcal}} kcal',
    note: 'Energy of one meal or one food, shown in lists. {{kcal}} is a whole number already formatted for the active locale. Keep the unit "kcal".',
  },
  'kcal.atLeast': {
    text: 'At least {{kcal}} kcal',
    note: 'Energy shown as a lower bound because some foods in the meal or day have no nutrient data or no food chosen yet. {{kcal}} is a whole number already formatted for the active locale. Keep the unit "kcal". Max 24 characters.',
  },
  'totals.incompleteHint': {
    text: 'Some items have no food chosen yet, so the real total is higher.',
    note: 'Small hint under a calorie total that is shown as "at least", explaining why it is only a lower bound. Neutral, one or two lines.',
  },
  'macro.protein': {
    text: 'Protein',
    note: 'Label under a number showing the grams of protein in the day total. One word, max 14 characters.',
  },
  'macro.fat': {
    text: 'Fat',
    note: 'Label under a number showing the grams of fat in the day total. One word, max 14 characters.',
  },
  'macro.carbs': {
    text: 'Carbs',
    note: 'Label under a number showing the grams of carbohydrates in the day total. Informal short form of carbohydrates, max 14 characters.',
  },
  'unit.grams': {
    text: '{{value}} g',
    note: 'An amount in grams, e.g. "150 g". {{value}} is a number already formatted for the active locale. Keep the abbreviation "g".',
  },
  'meal.title': {
    text: 'Meal',
    note: 'Title of the screen that shows one saved meal for editing. One word.',
  },
  'meal.noItems': {
    text: 'No items',
    note: 'Short summary shown in the meal list when a meal contains no items. Max 20 characters.',
  },
  'meal.notFound': {
    text: 'This meal no longer exists.',
    note: 'Message on the meal screen when the requested saved meal cannot be found (for example it was deleted). Neutral, one line.',
  },
  'meal.delete': {
    text: 'Delete meal',
    note: 'Destructive button on the meal screen that removes the saved meal from the food log. Imperative, max 20 characters.',
  },
  'meal.delete.title': {
    text: 'Delete this meal?',
    note: 'Title of the confirmation dialog shown before a saved meal is deleted. A question, max 30 characters.',
  },
  'meal.delete.body': {
    text: 'It will be removed from your log.',
    note: 'Body of the confirmation dialog before deleting a saved meal. Calm, factual. One line.',
  },
  'meal.saveFailed': {
    text: 'Could not save the meal. Try again.',
    note: 'Error shown when saving a meal to the on-device database fails. Short, neutral. One line.',
  },
  'review.title': {
    text: 'Review meal',
    note: 'Title of the screen where the user checks and corrects the AI suggestion for a photographed meal before saving it. Imperative or noun phrase, max 20 characters.',
  },
  'review.noFood.title': {
    text: 'No food recognised',
    note: 'Heading shown when the AI model found no food in the photo. Short, neutral, max 30 characters.',
  },
  'review.noFood.hint': {
    text: 'You can add the items yourself.',
    note: 'Hint under the "no food recognised" heading, pointing to the manual add button. Friendly, one line.',
  },
  'review.addManually': {
    text: 'Add manually',
    note: 'Button shown when no food was recognised, which opens the food picker so the user can add items by hand. Imperative, max 20 characters.',
  },
  'review.retry': {
    text: 'Try again',
    note: 'Button shown after a temporary failure (network problem or model error) that repeats the photo analysis. Imperative, max 16 characters.',
  },
  'error.noKey': {
    text: 'Add your OpenRouter key in Settings to analyze photos.',
    note: 'Error shown on the review screen when no API key is saved. Short instruction, up to two lines.',
  },
  'error.invalidKey': {
    text: 'OpenRouter rejected your key. Check it in Settings.',
    note: 'Error shown when the AI service answers that the saved API key is not valid. Short, calm, tells what to do. Up to two lines.',
  },
  'error.noCredits': {
    text: 'Your OpenRouter account is out of credits. Add credits at openrouter.ai and try again.',
    note: 'Error shown when the AI service reports that the user account has no credit left. Keep the site name openrouter.ai. Up to three lines.',
  },
  'error.network': {
    text: 'Could not reach the model. Check your connection and try again.',
    note: 'Error shown when the request to the AI service failed or timed out because of the network. Short, calm. Up to two lines.',
  },
  'error.server': {
    text: 'The model returned an error. Try again.',
    note: 'Error shown when the AI service answered with an unexpected error. Short, neutral. One or two lines.',
  },
  'item.name': {
    text: 'Food name',
    note: 'Placeholder in the text field where the user types or edits the name of one food item in a meal. Max 20 characters.',
  },
  'item.chooseFood': {
    text: 'Choose food',
    note: 'Call-to-action on a food item that is not yet matched to a food in the database; tapping it opens the food picker. Imperative, max 20 characters.',
  },
  'item.rematch': {
    text: 'Find match',
    note: 'Small button shown on a food item whose name the user changed, to look up a matching food for the new name in the food database. Imperative, max 16 characters.',
  },
  'item.remove': {
    text: 'Remove',
    note: 'Button that removes one food item from the meal being edited. Imperative, one word.',
  },
  'item.recipe': {
    text: 'Recipe',
    note: 'Badge on a composite dish (for example tzatziki) whose nutrients are computed from a recipe of ingredients. One word, max 12 characters.',
  },
  'item.ingredients': {
    text: 'Ingredients',
    note: 'Toggle on a composite dish that shows or hides the list of its ingredients with grams. One word, max 16 characters.',
  },
  'picker.title': {
    text: 'Choose food',
    note: 'Title of the sheet where the user searches the food database and picks a food for an item. Imperative, max 20 characters.',
  },
  'picker.search': {
    text: 'Search foods',
    note: 'Placeholder of the search field in the food picker. Max 24 characters.',
  },
  'picker.empty': {
    text: 'No foods found.',
    note: 'Message in the food picker when the search matches nothing. One line.',
  },
  'picker.per100g': {
    text: '{{kcal}} kcal / 100 g',
    note: 'Energy per 100 grams of a food, shown under each result in the food picker. {{kcal}} is a whole number already formatted for the active locale. Keep "kcal" and "100 g".',
  },
  'picker.noKcal': {
    text: 'No energy data',
    note: 'Shown under a food in the food picker when the database has no energy value for it. Max 20 characters.',
  },
  'settings.apiKey.title': {
    text: 'OpenRouter key',
    note: 'Heading of the settings section where the user stores their own OpenRouter API key. OpenRouter is a product name: do not translate. Max 24 characters.',
  },
  'settings.apiKey.stored': {
    text: 'A key is saved on this device.',
    note: 'Status line in the API key settings shown when a key is already stored. The key itself is never displayed. One line.',
  },
  'settings.apiKey.none': {
    text: 'No key saved.',
    note: 'Status line in the API key settings shown when no key is stored. One line.',
  },
  'settings.apiKey.placeholder': {
    text: 'Paste your key',
    note: 'Placeholder of the secure text field where the user pastes the OpenRouter API key. Imperative, max 24 characters.',
  },
  'settings.apiKey.save': {
    text: 'Save key',
    note: 'Button that stores the typed OpenRouter API key on the device. Imperative, max 16 characters.',
  },
  'settings.apiKey.remove': {
    text: 'Remove key',
    note: 'Button that deletes the stored OpenRouter API key from the device. Imperative, max 16 characters.',
  },
  'settings.apiKey.explain': {
    text: 'The key stays on this device. Photo analysis goes directly to OpenRouter, and photos are never stored.',
    note: 'Short privacy explanation under the API key field: the key is kept only on the phone, requests go straight from the phone to OpenRouter (a product name, do not translate), and photos are not saved. Reassuring, factual. Up to three lines.',
  },
  'settings.model': {
    text: 'Model',
    note: 'Label of the read-only line that shows which AI model analyzes photos. One word.',
  },
} as const satisfies Record<string, { text: string; note: string }>;

export type SourceKey = keyof typeof source;
export type SourceEntry = { text: string; note: string };
