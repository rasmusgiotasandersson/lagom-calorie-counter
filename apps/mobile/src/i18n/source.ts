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
    text: 'Lagom',
    note: 'The app name, shown as the title at the top of the home screen. A product name: keep short and recognisable; translating it is optional. Max about 25 characters.',
  },
  'app.startupFailed': {
    text: 'The app could not start. Details:',
    note: 'Shown on an otherwise empty screen when the app fails to open its local databases at launch; the technical error message follows below it, untranslated. Plain and calm, no blame on the user. Max about 50 characters.',
  },
  'capture.button': {
    text: 'Take photo',
    note: 'Label of a button that opens the camera to photograph a meal. Imperative, short (max 16 characters). The photo is only used for analysis and is not saved.',
  },
  'today.log': {
    text: 'Log',
    note: 'The one button on the home screen for logging a meal: it opens the meal screen, where a photo, a barcode or words can be given. Verb, imperative, very short (max 12 characters).',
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
  'portion.count': {
    text: 'portions',
    note: 'Label after the portion stepper (minus button, number field, plus button) on a food item: the number says how many portions of the suggested amount (a whole dish, or one package) are eaten, e.g. "1.5 portions". Lowercase plural noun, max 12 characters.',
  },
  'portion.count.pieces': {
    text: 'pcs',
    note: 'Label after the stepper (minus button, number field, plus button) on a food item counted in pieces, such as biscuits, slices, eggs or packages: the number says how many pieces are eaten, e.g. "3 pcs". Short abbreviation of "pieces", max 6 characters.',
  },
  'portion.summary.piece.prefix': {
    text: 'of',
    note: 'Small word before the editable weight of one piece, on the same row as the piece stepper, after "pcs". Together with the number field and "portion.summary.piece.suffix" it reads e.g. "of [9] g each = 18 g · 75 kcal". In Swedish this is "à" (as in "3 st à 9 g"). One short word, max 6 characters.',
  },
  'portion.summary.piece.suffix': {
    text: '{{unit}} each = {{amount}} {{unit}} · {{kcal}} kcal',
    note: 'Text after the editable weight of one piece, on the same row as the piece stepper: the number field has just shown how many grams one piece weighs, and this finishes the sentence with the unit and what the whole count amounts to in weight and energy, e.g. "g each = 18 g · 75 kcal" after "of 9". {{amount}} and {{kcal}} are numbers already formatted for the active locale; {{unit}} is g or ml (it appears twice). Keep the "=" and the middle dot, and keep it short, max 40 characters. In Swedish this reads "g = 18 g · 75 kcal" after "à 9".',
  },
  'portion.piece.weight.field': {
    text: 'Weight of one piece',
    note: 'Screen-reader label of the small number field that holds the weight of one piece (biscuit, slice) on a food item counted in pieces; the user can correct it, e.g. to 4,5 g. Not shown on screen. Max 28 characters.',
  },
  'portion.less.piece': {
    text: 'One piece less',
    note: 'Screen-reader label of the minus button in the stepper on a food item counted in pieces; it lowers the number of pieces. Not shown on screen. Max 24 characters.',
  },
  'portion.more.piece': {
    text: 'One piece more',
    note: 'Screen-reader label of the plus button in the stepper on a food item counted in pieces; it raises the number of pieces. Not shown on screen. Max 24 characters.',
  },
  'portion.count.field.piece': {
    text: 'Number of pieces',
    note: 'Screen-reader label of the number field in the stepper on a food item counted in pieces. The field takes decimals and fractions such as 1,5 or 1/2. Not shown on screen. Max 28 characters.',
  },
  'portion.less': {
    text: 'One portion less',
    note: 'Screen-reader label of the minus button in the portion stepper on a food item; it lowers the number of portions. Not shown on screen. Max 24 characters.',
  },
  'portion.more': {
    text: 'One portion more',
    note: 'Screen-reader label of the plus button in the portion stepper on a food item; it raises the number of portions. Not shown on screen. Max 24 characters.',
  },
  'portion.count.field': {
    text: 'Number of portions',
    note: 'Screen-reader label of the number field in the portion stepper on a food item. The field takes decimals and fractions such as 1,5 or 1/2. Not shown on screen. Max 28 characters.',
  },
  'portion.weight.field': {
    text: 'Weight of one portion',
    note: 'Screen-reader label of the small number field that holds the weight of one portion of a food item counted in portions; the user can correct it. Not shown on screen. Max 28 characters.',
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
    note: 'Label of a button that opens the phone photo library so the user can pick an existing photo of a meal. Imperative, short (max 16 characters).',
  },
  'compose.label.photo': {
    text: 'Anything to add? (optional)',
    note: 'Label above a text box shown under the photo just taken. The user may say what the dish is, what is in it or how much, to help the estimate. Max 40 characters.',
  },
  'compose.label.text': {
    text: 'What are you eating?',
    note: 'Label above a text box where the user describes the meal in words when there is no photo. Max 40 characters.',
  },
  'compose.recipe.reading': {
    text: 'Reading the recipe…',
    note: 'Status text with a spinner while the AI model reads a recipe from a web page or screenshots, before it estimates the meal. Ends with an ellipsis character. Max 32 characters.',
  },
  'compose.recipe.problem.link': {
    text: "Couldn't read a recipe from that page. Add screenshots of it as photos.",
    note: 'Error line in red under the recipe link box when the page could not be opened or holds no recipe. One line, plain and not blaming the user.',
  },
  'compose.recipe.problem.shots': {
    text: "Couldn't find a recipe in those screenshots.",
    note: 'Error line in red under the recipe link box when screenshots of a recipe were read and held no recipe. One line, plain and not blaming the user.',
  },
  'compose.photo': {
    text: 'Photo',
    note: 'Button on the meal screen that opens a chooser: take a photo, pick one or reuse a recent one. A noun, max 14 characters, shares a row with the barcode button.',
  },
  'compose.add': {
    text: 'Add a photo or text',
    note: 'A tappable line above the foods of a meal that has no photo or description yet; tapping it shows the text box and buttons. Max 32 characters.',
  },
  'compose.estimate': {
    text: 'Estimate',
    note: 'Main button that sends the photo and/or text to the AI model, which estimates the foods and amounts. Imperative, max 18 characters.',
  },
  'portion.millilitres': {
    text: 'ml',
    note: 'Unit label beside the amount field for a packaged drink, which is measured in millilitres. The usual abbreviation, max 8 characters.',
  },
  'estimate.badge': {
    text: 'Estimated',
    note: 'Small badge on a food item whose nutrition values the AI model estimated itself, because no food in the database fitted the name. One word, max 12 characters.',
  },
  'estimate.hint': {
    text: 'Not in the food database · estimated at {{kcal}} kcal per 100 g. Tap the food to choose another.',
    note: 'Explains the Estimated badge under a food item: no database food fitted, so the AI estimated the nutrition values; kcal is calories per 100 grams. The user can tap the food name above to pick a database food instead.',
  },
  'estimate.short': {
    text: 'estimated',
    note: 'Lower-case word added after an ingredient name in a dish, in brackets, when its nutrition values were estimated by the AI rather than taken from the food database.',
  },
  'product.badge': {
    text: 'Product',
    note: 'Small badge on a food item that is a packaged product (a specific branded article) whose nutrition values come from its label. One word, max 12 characters.',
  },
  'product.source.label': {
    text: 'From its label · {{kcal}} kcal per 100 {{unit}}',
    note: 'Where the nutrition values of a packaged product come from: the user photographed its label. kcal is calories; unit is g or ml.',
  },
  'product.source.web': {
    text: 'From the maker’s website · {{kcal}} kcal per 100 {{unit}}',
    note: 'Where the nutrition values of a bought product come from: the app found them on the website of the company that makes or sells it. kcal is calories; unit is g or ml.',
  },
  'product.source.off': {
    text: 'From Open Food Facts · {{kcal}} kcal per 100 {{unit}}',
    note: 'Where the nutrition values of a packaged product come from: the product database Open Food Facts (a name, do not translate). kcal is calories; unit is g or ml.',
  },
  'product.whole': {
    text: 'Whole package ({{amount}} {{unit}})',
    note: 'Button that sets the eaten amount of a packaged product to the whole package. amount is a number; unit is g or ml.',
  },
  'product.which': {
    text: 'Which one is it?',
    note: 'Question above a list of packaged products the photographed package may be; the user taps the right one. Max 40 characters.',
  },
  'product.others': {
    text: 'Not right? It may be:',
    note: 'Text above a list of alternative packaged products, shown when one was already chosen automatically. Max 40 characters.',
  },
  'product.option': {
    text: '{{kcal}} kcal per 100 {{unit}}',
    note: 'Second line of a packaged product in a list, when its package size is unknown. kcal is calories; unit is g or ml.',
  },
  'product.option.sized': {
    text: '{{kcal}} kcal per 100 {{unit}} · {{amount}} {{unit}}',
    note: 'Second line of a packaged product in a list, with the package size. kcal is calories; unit is g or ml; amount is the size of the package.',
  },
  'product.label.ingredients': {
    text: 'The label in the photos gives ingredients but no nutrition values, so these are estimates from the ingredient list.',
    note: 'Notice on a packaged product that no product database knew, after the person photographed its label. Shown above a button for a new label photo. Calm, up to three lines.',
  },
  'product.label.noValues': {
    text: 'No nutrition values could be read on the label in the photos, so these are estimates.',
    note: 'Notice on a packaged product that no product database knew, after the person photographed its label. Shown above a button for a new label photo. Calm, up to three lines.',
  },
  'product.label.failed': {
    text: 'The label could not be read this time, so these are estimates. Try with a new photo.',
    note: 'Notice on a packaged product that no product database knew, after the person photographed its label. Shown above a button for a new label photo. Calm, up to three lines.',
  },
  'product.notFound': {
    text: 'This product was not found, so the values are estimates. A photo of its label makes them exact.',
    note: 'Notice on a packaged product that no product database knew. The next button lets the user photograph its nutrition table or barcode. Up to three lines.',
  },
  'label.photo': {
    text: 'Photo of label or barcode',
    note: 'Button on a packaged product that opens the camera to photograph the nutrition table and/or the barcode on the package. Imperative or noun phrase, max 32 characters.',
  },
  'label.sheet.title': {
    text: 'Photos of the package',
    note: 'Title of a screen where the user adds photos of one food package (front, nutrition table, ingredients) to be read. Max 30 characters.',
  },
  'ingredients.ask': {
    text: 'This product has no ingredient list here. With it, the vitamins and minerals are estimated much better. Until then they are estimated from the name.',
    note: 'Notice under a packaged product in a meal being logged, above a button that photographs the ingredient list on the package. Friendly, up to three lines.',
  },
  'ingredients.photo': {
    text: 'Photograph the ingredient list',
    note: 'Button on a packaged product that opens the camera to photograph the printed ingredient list. Imperative, max 32 characters.',
  },
  'ingredients.unreadable.title': {
    text: 'Could not read the ingredient list',
    note: 'Title of a message shown when a photo of a food package showed no readable ingredient list. Max 40 characters.',
  },
  'ingredients.unreadable.body': {
    text: 'Try a closer photo of the list in good light, with all of it in view.',
    note: 'Advice in a message shown when a photo of a food package showed no readable ingredient list. Friendly, up to two lines.',
  },
  'label.unreadable.title': {
    text: 'Could not read the label',
    note: 'Title of a message shown when a photo of a food package gave no usable nutrition values. Max 40 characters.',
  },
  'label.unreadable.body': {
    text: 'Try a closer photo of the nutrition table in good light, with the whole table in view.',
    note: 'Advice in a message shown when a photo of a food package gave no usable nutrition values. Friendly, up to three lines.',
  },
  'photos.recent': {
    text: 'Taken recently',
    note: 'Heading over a row of small pictures the user took with the app in the last two days, to choose from. Max 30 characters.',
  },
  'photos.recent.add': {
    text: 'Add this photo',
    note: 'Spoken label (screen reader) of one small picture in the row of recently taken photos; tapping it adds that photo. Max 30 characters.',
  },
  'compose.unknownBarcode': {
    text: 'This barcode is new. Photograph the package once, and next time a scan is enough.',
    note: 'Shown after scanning a barcode that no product database knows; below are buttons for taking photos. Friendly, up to three lines.',
  },
  'label.more.body': {
    text: 'The nutrition table is what matters most. The front, ingredients and barcode help too.',
    note: 'Explanation under the question whether to photograph another side of a food package. Up to three lines.',
  },
  'label.more.done': {
    text: 'Read it',
    note: 'Button that sends the taken photos of a package to be read. Max 14 characters.',
  },
  'ingredient.remove': {
    text: 'Remove {{name}}',
    note: 'Read aloud by screen readers on the button that removes an ingredient from a dish. name is the ingredient.',
  },
  'ingredient.add': {
    text: 'Add ingredient',
    note: 'Button that adds an ingredient to a dish. Imperative, max 22 characters.',
  },
  'ingredient.missing': {
    text: 'Not counted yet: {{name}}, {{grams}} g. Tap to choose a food.',
    note: 'Line in the ingredient list of a dish, for an ingredient that matched no food and is therefore left out. name is the ingredient, grams its weight.',
  },
  'ingredient.own': {
    text: 'Your version. It is used the next time you log this dish.',
    note: 'Note on a dish whose ingredients the user has edited. Up to two lines.',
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
  'macro.alcohol': {
    text: 'Alcohol',
    note: 'Label under a number showing the grams of alcohol in the day total, shown only on days with some. One word, max 14 characters.',
  },
  'macro.carbs.total': {
    text: 'Total carbs',
    note: 'Label under a number showing the grams of carbohydrates in the day total, counted the North American way: fibre included. Informal short form, max 14 characters.',
  },
  'settings.carbs.title': {
    text: 'Carbohydrates',
    note: 'Heading of the settings section that chooses how carbohydrates are counted in the totals.',
  },
  'settings.carbs.available': {
    text: 'Without fibre',
    note: 'Choice button: carbohydrates are shown without dietary fibre, as in the Nordic countries and the EU. Max 18 characters.',
  },
  'settings.carbs.total': {
    text: 'With fibre',
    note: 'Choice button: carbohydrates are shown with dietary fibre included (total carbohydrate), as on North American labels. Max 18 characters.',
  },
  'settings.carbs.hint': {
    text: 'Nordic and EU labels count carbohydrates without fibre; North American labels count them with fibre. This changes only how carbohydrates are shown, not calories.',
    note: 'Explanation under the carbohydrate choice in settings.',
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
  'meal.name': {
    text: 'Name of the meal',
    note: 'Placeholder in the field at the top of a meal of several foods, where its name is shown and typed (such as "ham sandwich"). Max 25 characters.',
  },
  'meal.whole': {
    text: 'The whole meal',
    note: 'Caption above the minus/plus stepper that changes how many of the whole meal were eaten, scaling every food in it at once. Max 25 characters.',
  },
  'meal.whole.weight': {
    text: 'Weight of the whole meal in grams',
    note: 'Screen reader label of the number field with the total weight of the meal.',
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
  'rerecognize.button': {
    text: 'Update',
    note: 'Button under the meal\'s text box, shown only after the user changed the text: sends the photos and the new text to the AI model, which identifies the whole meal anew. Also an answer in the dialog asking whether to update before saving. Max 16 characters.',
  },
  'rerecognize.busy': {
    text: 'Recognizing again…',
    note: 'Status shown with a spinner while the app identifies the food again after the user changed a text. Present continuous, ends with an ellipsis character. Max 28 characters.',
  },
  'rerecognize.nothing': {
    text: 'No food was found this time, so the meal is unchanged.',
    note: 'Shown when recognizing the meal again found no food; the earlier items were kept. Calm, factual, one sentence.',
  },
  'review.retry': {
    text: 'Try again',
    note: 'Button shown after a temporary failure (network problem or model error) that repeats the step that failed: the photo analysis, or writing the week in review. Imperative, max 16 characters.',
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
  'error.app': {
    text: 'Something went wrong in the app. Try again.',
    note: 'Error shown when the step failed on the phone itself (for example its local database), not at the AI service or the network. Short, calm. One or two lines.',
  },
  'error.server': {
    text: 'The model returned an error. Try again.',
    note: 'Error shown when the AI service answered with an unexpected error. Short, neutral. One or two lines.',
  },
  'usual.ask.title': {
    text: 'Is this {{name}}?',
    note: 'Title of a box shown while a meal is estimated, asking before the app uses a food the person had before. {{name}} is that food\'s name, which may be a brand product.',
  },
  'usual.ask.read': {
    text: 'It seems to be something you have had before. I read it as “{{read}}”.',
    note: 'Text of the box "Is this {{name}}?". {{read}} is what the app read from the photo or the words, before thinking of earlier foods.',
  },
  'usual.ask.body': {
    text: 'It seems to be something you have had before.',
    note: 'Text of the box "Is this {{name}}?" when the app read exactly that name.',
  },
  'usual.ask.yes': {
    text: 'Yes',
    note: 'Button answering "Is this {{name}}?": use the food they had before. One short word.',
  },
  'usual.ask.no': {
    text: 'No',
    note: 'Button answering "Is this {{name}}?": it is something else. One short word.',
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
    note: 'Small button on a food item whose new name could not be matched automatically (offline, say): opens the food search for the new name. Imperative, max 16 characters.',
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
  'picker.clear': {
    text: 'Clear search',
    note: 'Screen reader label of the button in the food search field that empties it. Imperative.',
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
  'picker.products': {
    text: 'Products',
    note: 'Heading of the section below the food results in the food picker, listing packaged products: the user\'s own first, then ones found in Open Food Facts (an online product database). Plural noun, one word, max 16 characters.',
  },
  'picker.products.offline': {
    text: 'Couldn\'t reach Open Food Facts',
    note: 'Muted line under the Products heading in the food picker when the online product search failed, usually for lack of a connection. Open Food Facts is a product name: do not translate. Calm, no blame. Max 40 characters.',
  },
  'picker.scan': {
    text: 'Scan barcode',
    note: 'Button under the search field in the food picker that opens the camera to scan the barcode on a food package and use that product. Imperative, max 20 characters; sits beside the "Photograph package" button.',
  },
  'picker.photo': {
    text: 'Photograph package',
    note: 'Button under the search field in the food picker that opens the camera to photograph a food package (front, nutrition table, barcode) so the model reads the exact product. Imperative, max 22 characters; sits beside the "Scan barcode" button. Also offered as a choice when a scanned barcode is unknown.',
  },
  'picker.scan.unknown.title': {
    text: 'Barcode not found',
    note: 'Title of a message in the food picker after a scanned barcode matched no product, neither among the user\'s own nor in the Open Food Facts database. Max 30 characters.',
  },
  'picker.scan.unknown.body': {
    text: 'Photograph the package instead, and its label will be read.',
    note: 'Text of the message after an unknown barcode was scanned in the food picker; its buttons are "Photograph package" and "Cancel". Friendly, up to two lines.',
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
    text: 'The key stays on this device. Photo analysis goes directly to OpenRouter, and photos stay on this device for about two days, so you can correct a meal.',
    note: 'Short privacy explanation under the API key field: the key is kept only on the phone, requests go straight from the phone to OpenRouter (a product name, do not translate), and photos are kept on the phone for about two days. Reassuring, factual. Up to three lines.',
  },
  'settings.version.update': {
    text: 'Version {{version}}, update {{id}} from {{date}}',
    note: 'Small line at the bottom of settings saying which code the app runs: a downloaded update. {{version}} is like 1.0.0, {{id}} is a short code like 01a2699c, {{date}} is a date and time. Factual, one line.',
  },
  'settings.version.installed': {
    text: 'Version {{version}}, as installed',
    note: 'Small line at the bottom of settings saying the app runs the code it was installed with, no update downloaded yet. {{version}} is like 1.0.0. Factual, one line.',
  },
  'settings.version.dev': {
    text: 'Version {{version}}, development',
    note: 'Small line at the bottom of settings when the app runs from the developer\'s computer for testing. {{version}} is like 1.0.0. Factual, one line.',
  },
  'settings.model': {
    text: 'Model',
    note: 'Label of the read-only line that shows which AI model analyzes photos. One word.',
  },
  'common.save': {
    text: 'Save',
    note: 'Generic confirm button that stores what was just edited (used on the settings, weight and leftovers screens). Imperative, max 12 characters.',
  },
  'today.prevDay': {
    text: 'Previous day',
    note: 'Accessibility label (read aloud, not shown) of the arrow button on the home screen that shows the day before the one on screen.',
  },
  'today.nextDay': {
    text: 'Next day',
    note: 'Accessibility label (read aloud, not shown) of the arrow button on the home screen that shows the day after the one on screen. The button is disabled on today.',
  },
  'today.isToday': {
    text: 'Today',
    note: 'Small label under the date at the top of the home screen when the day on screen is the current day. One word.',
  },
  'day.meals': {
    text: 'Meals',
    note: 'Heading above the list of meals of a day other than today on the home screen. One word.',
  },
  'day.empty': {
    text: 'No meals logged this day.',
    note: 'Placeholder on the home screen when an earlier day has no meals. Neutral, one line.',
  },
  'plan.setup.title': {
    text: 'Set up your daily target',
    note: 'Heading of a card on the home screen shown until the app has what it needs to compute a daily calorie target. Short, friendly. Max 30 characters.',
  },
  'plan.setup.profile': {
    text: 'Add your profile for a first estimate of your energy needs.',
    note: 'Line in the setup card on the home screen, shown when the user has not entered their profile (sex, birth year, height, activity). One sentence.',
  },
  'plan.setup.weight': {
    text: 'Log your first weigh-in so the app can follow your weight.',
    note: 'Line in the setup card on the home screen, shown when the user has no weigh-in yet. One sentence.',
  },
  'plan.setup.profileButton': {
    text: 'Open profile',
    note: 'Button in the setup card that opens the profile screen. Imperative, max 18 characters.',
  },
  'weight.open': {
    text: 'Weight & energy needs',
    note: 'Button on the home screen that opens the screen with weigh-ins, the weight trend and the estimate of the user\'s daily energy needs. A noun phrase, not imperative. Max 26 characters.',
  },
  'history.open': {
    text: 'Calorie history',
    note: "Button on the home screen that opens the chart of calories eaten per day over time. A noun phrase, not imperative. Max 26 characters.",
  },
  'history.title': {
    text: 'Calorie history',
    note: "Title of the screen with the chart of calories eaten per day over time. Max 20 characters.",
  },
  'history.range.weeks': {
    text: '2 weeks',
    note: "Chip selecting the period the calorie chart covers. Max 12 characters.",
  },
  'history.range.month': {
    text: '1 month',
    note: "Chip selecting the period the calorie chart covers (30 days). Max 12 characters.",
  },
  'history.range.quarter': {
    text: '3 months',
    note: "Chip selecting the period the calorie chart covers (90 days). Max 12 characters.",
  },
  'history.average': {
    text: '{{kcal}} kcal a day on average',
    note: "Heading above the calorie chart: the mean intake per day in the chosen period. One line.",
  },
  'history.average.days': {
    text: 'Days ticked complete: {{days}}',
    note: "Under the average: how many days it is computed from, those the user ticked as fully logged.",
  },
  'history.average.none': {
    text: 'No day in this period is ticked as complete, so there is no average.',
    note: "Shown instead of the average when the period has no day the user ticked as fully logged.",
  },
  'history.balance.under': {
    text: '{{kcal}} kcal a day under your energy need on average',
    note: "Heading above the calorie chart, under the average intake: the user ate on average this much less per day than the calories that keep their weight stable (an average deficit). Factual, not praise. {{kcal}} is a whole number.",
  },
  'history.balance.over': {
    text: '{{kcal}} kcal a day over your energy need on average',
    note: "Heading above the calorie chart, under the average intake: the user ate on average this much more per day than the calories that keep their weight stable (an average surplus). Factual, not blame. {{kcal}} is a whole number.",
  },
  'history.balance.level': {
    text: 'Level with your energy need on average',
    note: "Shown instead of the over or under line above the calorie chart when the average intake equals the energy need (calories that keep weight stable).",
  },
  'history.balance.days': {
    text: 'Compared over {{days}} of those days, the ones with a known need',
    note: "Small line under the over or under figure, only when some complete days lack an estimate of energy need. {{days}} is a whole number, the count of days compared.",
  },
  'history.day.need': {
    text: 'Energy need: about {{kcal}} kcal',
    note: "Under the selected day's figures in the calorie chart: the estimated calories that would have kept weight stable that day. {{kcal}} is a whole number.",
  },
  'history.day': {
    text: '{{date}}: {{kcal}} kcal',
    note: "The figures of the day selected in the calorie chart.",
  },
  'history.day.target': {
    text: '{{date}}: {{kcal}} kcal, target {{target}}',
    note: "The figures of the selected day, with the daily calorie target it had.",
  },
  'history.day.none': {
    text: '{{date}}: nothing logged',
    note: "The selected day in the calorie chart has no meals.",
  },
  'history.legend.intake': {
    text: 'Eaten',
    note: "Legend of the calorie chart: bars of days ticked as fully logged. Max 20 characters.",
  },
  'history.tapHint': {
    text: 'Tap a bar to see that day',
    note: 'Hint under the calorie chart, shown until the user has tapped a day in it. Imperative.',
  },
  'history.week': {
    text: 'That week: {{kcal}} kcal a day on average, against an average target of {{target}}',
    note: 'Under the calorie chart: the average intake of the week of the day picked, next to the average of that week\'s daily targets. {{kcal}} and {{target}} are whole numbers formatted for the locale. Neutral, one line.',
  },
  'history.legend.week': {
    text: 'Week average',
    note: "Legend of the calorie chart: the line across each week showing the week's average intake. Max 24 characters.",
  },
  'history.legend.weekTarget': {
    text: 'Week\'s average target',
    note: "Legend of the calorie chart: the dashed line across each week showing the average of the week's calorie targets. Max 24 characters.",
  },
  'history.legend.incomplete': {
    text: 'Not ticked complete',
    note: "Legend of the calorie chart: faded bars of days not ticked as fully logged, which the average leaves out. Max 26 characters.",
  },
  'history.legend.target': {
    text: 'Daily target',
    note: "Legend of the calorie chart: the line showing each day's calorie target. Max 20 characters.",
  },
  'history.legend.need': {
    text: 'Energy need',
    note: "Legend of the calorie chart: the line showing each day's estimated energy need, the calories that keep weight stable. Max 20 characters.",
  },
  'weight.log': {
    text: 'Log weight',
    note: 'Button that opens the weight screen where the user enters a weigh-in (a measurement of body weight). Imperative, max 18 characters.',
  },
  'plan.today.title': {
    text: 'Today',
    note: 'Heading of the card on the home screen that compares what was eaten today with the daily target. One word.',
  },
  'plan.today.of': {
    text: '{{eaten}} of {{target}} kcal',
    note: 'Today\'s intake against today\'s target. {{eaten}} and {{target}} are whole numbers already formatted for the locale. Keep "kcal". Max 28 characters.',
  },
  'plan.today.left': {
    text: '{{kcal}} kcal left',
    note: 'How much of today\'s target remains. {{kcal}} is a whole number formatted for the locale. Neutral and calm. Max 24 characters.',
  },
  'plan.today.over': {
    text: '{{kcal}} kcal over today\'s target',
    note: 'Shown when today\'s intake is above the target. Neutral and calm, no alarm and no blame. {{kcal}} is a whole number. Max 36 characters.',
  },
  'plan.today.need.under': {
    text: '{{kcal}} kcal under your energy need of {{need}}',
    note: 'Line on the home screen under how today stands against the target: how far today\'s intake so far is below the energy need, the calories that keep the user\'s weight as it is. {{need}} is that figure. Factual, no praise or blame. Both are whole numbers already formatted. One line, max 52 characters. Use the glossary term for energy need.',
  },
  'plan.today.need.over': {
    text: '{{kcal}} kcal over your energy need of {{need}}',
    note: 'As plan.today.need.under, when today\'s intake is above the energy need. Neutral, no alarm and no blame. Max 52 characters.',
  },
  'plan.today.need.level': {
    text: 'Level with your energy need of {{need}}',
    note: 'As plan.today.need.under, when today\'s intake equals the energy need. Max 52 characters.',
  },
  'plan.week.need.under': {
    text: '{{kcal}} a day under your energy need of {{need}}',
    note: 'Line in the weekly part of the home screen card, under the average intake of the week\'s earlier logged days: how far that average is below the average energy need (the calories that keep weight as it is) of the same days. {{need}} is that need. Figures are kcal, whole numbers. Neutral. One line.',
  },
  'plan.week.need.over': {
    text: '{{kcal}} a day over your energy need of {{need}}',
    note: 'As plan.week.need.under, when the average intake is above the need. Neutral, no blame.',
  },
  'plan.week.need.level': {
    text: 'Level with your energy need of {{need}} a day',
    note: 'As plan.week.need.under, when the average intake equals the need.',
  },
  'plan.today.explain': {
    text: 'Each day\'s target is worked out to reach your chosen weight change per week, without big swings from one day to the next.',
    note: 'Small muted explanation at the foot of the today part of the home screen card, saying how the daily target is set: adaptively, from what was eaten on earlier days and from the latest estimate of the user\'s energy need, aiming at the weight change per week the user chose. Calm and plain, one sentence, no numbers.',
  },
  'plan.week.title': {
    text: 'This week',
    note: 'Heading of the part of the home screen card that shows the weekly calorie budget. Two words at most.',
  },
  'plan.week.of': {
    text: '{{eaten}} of {{budget}} kcal',
    note: 'This week\'s intake against the weekly budget. Both are whole numbers formatted for the locale. Keep "kcal". Max 28 characters.',
  },
  'plan.week.average': {
    text: 'So far {{kcal}} kcal a day on average, against a target of {{target}}',
    note: 'Line in the weekly part of the home screen card: the average logged per day on the days of this week before today that have anything logged, next to the plain daily target. Both are whole numbers formatted for the locale. Neutral, no praise or blame. One line.',
  },
  'plan.week.perDay': {
    text: 'About {{kcal}} kcal a day for the rest of the week',
    note: 'What each remaining day of the week gets if today ends at its target, or at what is logged if that is more. {{kcal}} is a whole number. One line.',
  },
  'plan.week.over': {
    text: 'Even keeping the targets for the rest of the week, it ends about {{kcal}} kcal over budget, roughly {{kg}} kg. Next week starts fresh.',
    note: 'Calm note shown during a week when it can no longer end within its budget. {{kcal}} and {{kg}} are numbers formatted for the locale. Must not sound like a failure or ask the user to eat less; no debt is carried into the next week.',
  },

  'plan.week.atFloor': {
    text: 'Your target is at the lowest level the app allows, so progress may be slower than your goal.',
    note: 'Note shown when the goal would need a daily target below the app\'s minimum, so the target is held at that minimum. Calm, factual, one or two sentences.',
  },
  'plan.week.pace': {
    text: 'The line marks where to be at the end of today to stay on pace: {{kcal}} kcal.',
    note: 'Small muted line under the week\'s progress bar on the home screen, explaining the thin vertical line across the bar: the week\'s calories should stand at {{kcal}} (a whole number, formatted for the locale) at the end of today if each day up to and including today is eaten at its target. Calm, not a demand. One sentence; "kcal" stays.',
  },
  'plan.bar.labelPace': {
    text: '{{eaten}} of {{target}} kcal; energy need {{need}} kcal; pace at the end of today {{pace}} kcal',
    note: 'Accessibility label (read aloud, not shown) of the week\'s progress bar on the home screen. "target" is the week\'s budget, "energy need" what would keep the weight the same, and the pace is where the week\'s calories should stand at the end of today to stay on budget. All four numbers are whole numbers formatted for the locale. One short sentence; "kcal" stays.',
  },
  'plan.bar.label': {
    text: '{{eaten}} of {{target}} kcal; energy need {{need}} kcal',
    note: 'Accessibility label (read aloud, not shown) of a progress bar that compares calories eaten with a target and with the energy need, what would keep the weight the same. All are whole numbers formatted for the locale.',
  },
  'plan.bar.target': {
    text: 'goal',
    note: 'Tiny label, one word in lower case, written at a thin line on a calorie progress bar: where the day\'s or week\'s calorie goal lies.',
  },
  'plan.bar.need': {
    text: 'need',
    note: 'Tiny label, one word in lower case, written at a thin line on a calorie progress bar: where the energy need lies, the calories that would keep the weight the same.',
  },
  'plan.week.paceAmongNamed': {
    text: 'The unnamed line marks where to be at the end of today to stay on pace: {{kcal}} kcal.',
    note: 'Small muted line under the week\'s progress bar on the home screen. The bar has lines labelled goal and need, and one without a label, which this explains: the week\'s calories should stand at {{kcal}} (a whole number, formatted for the locale) at the end of today. Calm, not a demand. One sentence; "kcal" stays.',
  },
  'plan.past.week': {
    text: 'The whole week, {{counted}} of {{days}} days complete',
    note: 'Heading above the weekly calorie bar when the user looks at a day of a week that has ended. Only days the user marked complete are counted: {{counted}} of the week\'s {{days}} days. Both whole numbers. Short.',
  },
  'plan.bar.chosen': {
    text: '{{day}}: {{kcal}} kcal',
    note: 'Key under the weekly calorie bar, beside a small swatch in the lit-up shade: which day that part of the bar is and what was eaten then. {{day}} is a weekday name or the word for today, {{kcal}} a whole number. Very short.',
  },
  'plan.past.over': {
    text: '{{kcal}} kcal over the goal for the week',
    note: 'One line under the weekly calorie bar of an earlier day: how far over the weekly calorie goal the week is. {{kcal}} is a whole number. Neutral, no judging.',
  },
  'plan.past.under': {
    text: '{{kcal}} kcal under the goal for the week',
    note: 'One line under the weekly calorie bar of an earlier day: how far under the weekly calorie goal the week is. {{kcal}} is a whole number. Neutral, no judging.',
  },
  'plan.past.need.over': {
    text: '{{kcal}} kcal over the energy need',
    note: 'One line under the weekly calorie bar of an earlier day: how far over the energy need (what would keep the weight the same) the finished week was. {{kcal}} is a whole number. Neutral, no judging.',
  },
  'plan.past.need.under': {
    text: '{{kcal}} kcal under the energy need',
    note: 'One line under the weekly calorie bar of an earlier day: how far under the energy need (what would keep the weight the same) the finished week was. {{kcal}} is a whole number. Neutral, no judging.',
  },
  'plan.week.paceEnd': {
    text: 'To stay on pace, be at {{kcal}} kcal at the end of today.',
    note: 'Small muted line under the week\'s progress bar on the home screen, when the pace coincides with the weekly goal. {{kcal}} is a whole number formatted for the locale. Calm, not a demand. One sentence; "kcal" stays.',
  },
  'baseline.title': {
    text: 'Baseline period',
    note: 'Heading of a card on the home screen during the first weeks, when the app only learns the user\'s normal eating and sets no target. Two or three words.',
  },
  'baseline.body': {
    text: 'Day {{day}}. Eat normally and log everything until {{date}}. Your goal starts then.',
    note: 'Explains the baseline period: no target applies yet. {{day}} is the number of the day since the user started, {{date}} is the date the period ends, already formatted for the locale and written out in full (e.g. "Friday 4 December"). Encouraging, plain, two or three short sentences.',
  },
  'baseline.average': {
    text: 'This week so far: {{kcal}} kcal a day on average.',
    note: 'Shown during the baseline period. The average of what was logged per day on the days of the current week before today that have anything logged. {{kcal}} is a whole number formatted for the locale. Neutral, one line.',
  },
  'baseline.estimate': {
    text: 'Estimated energy needs for reference: about {{kcal}} kcal a day.',
    note: 'Shown during the baseline period. The formula\'s estimate of how many kcal a day keep the user\'s weight stable. It is for reference only, not a target. {{kcal}} is a whole number.',
  },
  'day.complete.label': {
    text: 'Everything I ate and drank is logged',
    note: 'Label of a checkbox row on the home screen. Ticking it states that the day on screen is fully logged, which makes the day count fully in the calorie calibration. First person, plain. Max 45 characters.',
  },
  'day.complete.hint': {
    text: 'Tick it when the day is done. Leaving it unticked costs nothing.',
    note: 'Small hint under the completion checkbox. Reassuring: nothing is lost if the user does not tick. One short sentence.',
  },
  'day.yesterday.title': {
    text: 'Was yesterday complete?',
    note: 'Heading of a small prompt on the home screen the morning after a day that was not ticked as complete. Short question asking whether everything eaten and drunk yesterday is logged; say it in those plain words rather than with the glossary term for a complete day, which reads oddly as a question about a day.',
  },
  'day.yesterday.body': {
    text: '{{date}} is not marked as complete yet.',
    note: 'Body of the prompt about the day before. {{date}} is a weekday and date already formatted for the locale (e.g. "Thursday 26 November"). One line.',
  },
  'day.yesterday.tick': {
    text: 'Mark as complete',
    note: 'Button in the prompt about the day before: states that everything eaten that day was logged. Imperative, max 20 characters.',
  },
  'day.progress': {
    text: '{{done}} of {{total}} days complete this week',
    note: 'Modest progress line on the home screen: how many days of the current week the user marked as complete, out of the days counted so far. Not a streak and not a score; keep it neutral. {{done}} and {{total}} are whole numbers.',
  },
  'meal.day': {
    text: 'Counts toward {{date}}',
    note: 'Line on a meal screen (and the review screen) that says which day the meal is counted toward. {{date}} is a weekday and date formatted for the locale (e.g. "Friday 27 November"). A day starts at an adjustable time in the early morning, so this can differ from the calendar date of the meal.',
  },
  'meal.day.earlier': {
    text: 'Move to the day before',
    note: 'Button on a saved meal that makes it count toward the previous day. Imperative, max 28 characters.',
  },
  'meal.day.later': {
    text: 'Move to the day after',
    note: 'Button on a saved meal that makes it count toward the next day. Imperative, max 28 characters. Disabled when the meal already counts toward today.',
  },
  'recall.forDay': {
    text: 'For {{date}}',
    note: 'Line at the top of the logging screen, shown when logging for a day other than today, that says which day the items will be added to. {{date}} is a weekday and date formatted for the locale.',
  },
  'recall.removePhoto': {
    text: 'Remove photo',
    note: 'Accessibility label (read aloud, not shown) of the small x button on a photo thumbnail.',
  },
  'recall.analyzing': {
    text: 'Reading your description…',
    note: 'Status text with a spinner while the AI model turns the typed description into food items. Ends with an ellipsis character. Max 32 characters.',
  },
  'leftovers.title': {
    text: 'Leftovers',
    note: 'Title of the screen, and label of the button on a meal, for logging that part of the meal was left uneaten. Leftovers of food (not of a data record). One word.',
  },
  'leftovers.intro': {
    text: 'How much of each item did you eat? A photo of what is left can fill this in for you.',
    note: 'Instruction at the top of the leftovers screen. Plain, friendly. Two short sentences.',
  },
  'leftovers.photo': {
    text: 'Photograph what is left',
    note: 'Button that opens the camera to photograph the leftovers on the plate. Imperative, max 28 characters. The photo is only analysed and is not saved.',
  },
  'leftovers.analyzing': {
    text: 'Looking at what is left…',
    note: 'Status text with a spinner while the AI model estimates how much of each item remains in the photo. Ends with an ellipsis character. Max 32 characters.',
  },
  'leftovers.filled': {
    text: 'Filled in from the photo. Check the shares and adjust them if needed.',
    note: 'Message shown after the leftovers photo was analysed and the eaten shares were filled in. Asks the user to check them. One or two short sentences.',
  },
  'leftovers.inedible': {
    text: 'Bones, peel and other parts you would not eat do not count as leftovers.',
    note: 'Hint on the leftovers screen. One sentence.',
  },
  'leftovers.served': {
    text: 'Served {{grams}} g',
    note: 'Under a food item on the leftovers screen: the weight that was on the plate. {{grams}} is a number formatted for the locale. Keep "g". Max 20 characters.',
  },
  'leftovers.eaten': {
    text: 'Eaten {{grams}} g',
    note: 'Under a food item on the leftovers screen: the weight that was eaten after leftovers. {{grams}} is a number formatted for the locale. Keep "g". Max 20 characters.',
  },
  'leftovers.share.none': {
    text: '0',
    note: 'Button on the leftovers screen: nothing of the item was eaten. A bare digit, normally unchanged.',
  },
  'leftovers.share.quarter': {
    text: '¼',
    note: 'Button on the leftovers screen: a quarter of the item was eaten. Keep the fraction character.',
  },
  'leftovers.share.half': {
    text: '½',
    note: 'Button on the leftovers screen: half of the item was eaten. Keep the fraction character.',
  },
  'leftovers.share.threeQuarters': {
    text: '¾',
    note: 'Button on the leftovers screen: three quarters of the item were eaten. Keep the fraction character.',
  },
  'leftovers.share.all': {
    text: 'All',
    note: 'Button on the leftovers screen: all of the item was eaten, so nothing was left. Also undoes earlier leftovers. One word, max 8 characters.',
  },
  'leftovers.percent': {
    text: 'Percent eaten',
    note: 'Accessibility label (read aloud, not shown) of the numeric field where the user types the eaten share of an item as a percentage.',
  },
  'leftovers.percentSign': {
    text: '%',
    note: 'Percent sign shown after the numeric field where the user types the eaten share. Normally unchanged.',
  },
  'leftovers.save': {
    text: 'Save leftovers',
    note: 'Button on the leftovers screen that stores the eaten shares for the meal. Imperative, max 20 characters.',
  },
  'item.leftover.summary': {
    text: 'Served {{served}} g, eaten {{eaten}} g',
    note: 'Line under a food item in a saved meal that has leftovers: the weight on the plate and the weight eaten. Both are numbers formatted for the locale. Keep "g". Max 36 characters.',
  },
  'item.served.hint': {
    text: 'Changing the amount changes what was served. The eaten share stays the same.',
    note: 'Hint under the gram field of a food item that has leftovers. The number typed there is the served weight, and the eaten weight follows with the same share. One or two short sentences.',
  },
  'item.grams.served': {
    text: 'grams served',
    note: 'Label next to the numeric field of a food item that has leftovers: the field then holds the weight that was served, not eaten. Lowercase, max 14 characters.',
  },
  'profile.title': {
    text: 'Profile and goal',
    note: 'Title of the screen with the user\'s profile (used for a first estimate of energy needs) and weight goal. Max 24 characters.',
  },
  'profile.intro': {
    text: 'Used only for a first estimate of your energy needs. Your own weight data takes over as it comes in.',
    note: 'Introduction at the top of the profile screen. Reassuring: the profile matters less over time. One or two sentences.',
  },
  'profile.sex': {
    text: 'Sex for the formula',
    note: 'Heading above the choice of sex on the profile screen. It selects a version of a standard formula for resting energy use, not a statement of identity. Max 24 characters.',
  },
  'profile.sex.male': {
    text: 'Male',
    note: 'Choice button for the formula: male version. One word.',
  },
  'profile.sex.female': {
    text: 'Female',
    note: 'Choice button for the formula: female version. One word.',
  },
  'profile.sex.unspecified': {
    text: 'Prefer not to say',
    note: 'Choice button for the formula: the user does not want to say; the app then uses the midpoint of the two versions. Max 20 characters.',
  },
  'profile.sex.note': {
    text: 'The formula for resting energy use differs between sexes. If you prefer not to say, it uses the midpoint.',
    note: 'Short explanation of why sex is asked, under the choice. Neutral and respectful. One or two sentences.',
  },
  'profile.birthYear': {
    text: 'Birth year',
    note: 'Label of the numeric field for the year of birth (four digits). Max 16 characters.',
  },
  'profile.height': {
    text: 'Height (cm)',
    note: 'Label of the numeric field for body height in centimetres. Keep "cm". Max 16 characters.',
  },
  'profile.activity.title': {
    text: 'Activity',
    note: 'Heading of the profile section about how active the user is (steps, work, exercise). One word.',
  },
  'profile.activity.hint': {
    text: 'Describe a normal week in your own words. The Read button turns it into the fields below, which you can also fill in by hand.',
    note: 'Instruction above the free-text activity field. "Read" refers to the button next to it. Two short sentences.',
  },
  'profile.activity.placeholder': {
    text: 'About 8,000 steps a day, cycle to work, gym twice a week',
    note: 'Example shown greyed out in the empty activity text box. Casual, with steps, commuting and exercise. Replace with an equally natural example in the target language.',
  },
  'profile.read': {
    text: 'Read',
    note: 'Button next to the activity text that sends the text to an AI model, which fills in the structured fields below. Imperative, one word, max 10 characters.',
  },
  'profile.steps': {
    text: 'Steps per day (optional)',
    note: 'Label of the numeric field for the average number of steps per day; may be left empty. Max 28 characters.',
  },
  'profile.work': {
    text: 'The rest of your day',
    note: 'Heading above the choice of how physically active the user\'s waking day is, apart from steps and exercise (e.g. desk job vs. physical job). Max 26 characters.',
  },
  'profile.work.seated': {
    text: 'Mostly seated',
    note: 'Choice button: the waking day is mostly spent sitting. Max 16 characters.',
  },
  'profile.work.standing': {
    text: 'Mostly standing',
    note: 'Choice button: the waking day is mostly spent standing or on the feet. Max 16 characters.',
  },
  'profile.work.physical': {
    text: 'Physical work',
    note: 'Choice button: the day involves physical labour. Max 16 characters.',
  },
  'profile.sessions': {
    text: 'Exercise sessions',
    note: 'Heading above the list of regular exercise sessions (e.g. gym twice a week). Max 24 characters.',
  },
  'profile.session.label': {
    text: 'What',
    note: 'Label of the text field naming an exercise session (e.g. "cycling to work"). One word.',
  },
  'profile.session.minutes': {
    text: 'Minutes',
    note: 'Label of the numeric field for the length of one exercise session in minutes. One word.',
  },
  'profile.session.times': {
    text: 'Times a week',
    note: 'Label of the numeric field for how many times a week an exercise session happens. Max 16 characters.',
  },
  'profile.session.light': {
    text: 'Light',
    note: 'Choice button for exercise intensity: light, like an easy walk. One word.',
  },
  'profile.session.moderate': {
    text: 'Moderate',
    note: 'Choice button for exercise intensity: moderate, like cycling or a brisk walk. One word.',
  },
  'profile.session.vigorous': {
    text: 'Vigorous',
    note: 'Choice button for exercise intensity: hard, like running or intense training. One word.',
  },
  'profile.session.counted': {
    text: 'Already counted in my steps',
    note: 'Label of a switch on an exercise session: the walking or running is already part of the daily step count, so it should not be counted twice. Max 32 characters.',
  },
  'profile.session.add': {
    text: 'Add session',
    note: 'Button that adds one more exercise session. Imperative, max 18 characters.',
  },
  'profile.session.remove': {
    text: 'Remove session',
    note: 'Accessibility label (read aloud, not shown) of the button that removes an exercise session.',
  },
  'profile.saveFailed': {
    text: 'Could not save. Try again.',
    note: 'Shown when storing the profile or goal failed. Calm, max 36 characters.',
  },
  'profile.error.birthYear': {
    text: 'Enter a birth year between 1900 and {{year}}.',
    note: 'Validation message under the birth year field. {{year}} is the current year, a four-digit number without thousands separator.',
  },
  'profile.error.height': {
    text: 'Enter a height between 100 and 250 cm.',
    note: 'Validation message under the height field. Keep the numbers and "cm".',
  },
  'profile.error.steps': {
    text: 'Enter steps as a whole number up to 100,000, or leave it empty.',
    note: 'Validation message for the steps per day field.',
  },
  'profile.error.session': {
    text: 'Check each session: up to 600 minutes and up to 28 times a week.',
    note: 'Validation message when an exercise session has minutes or times per week outside the allowed range.',
  },
  'goal.title': {
    text: 'Goal',
    note: 'Heading of the section where the user chooses how fast their weight should change (lose, keep or gain). One word.',
  },
  'goal.intro': {
    text: 'How fast should your weight change? A goal starts after the baseline period, and a change starts with the next week.',
    note: 'Explanation at the top of the goal section. The baseline period is the first weeks when no goal applies. Two short sentences.',
  },
  'goal.lose': {
    text: 'Lose {{kg}} kg a week',
    note: 'Choice button for a weight loss goal. {{kg}} is a number like 0.5, formatted for the locale. Max 24 characters.',
  },
  'goal.maintain': {
    text: 'Keep my weight',
    note: 'Choice button for the goal of keeping weight stable. Max 24 characters.',
  },
  'goal.gain': {
    text: 'Gain {{kg}} kg a week',
    note: 'Choice button for a weight gain goal. {{kg}} is a number like 0.25, formatted for the locale. Max 24 characters.',
  },
  'goal.limited': {
    text: 'Some rates are not offered for your age and weight, to stay safe.',
    note: 'Shown when some weight loss rates are hidden because the user is under 18 or underweight, or would lose more than 1% of body weight a week. Calm, factual, one sentence.',
  },
  'weight.title': {
    text: 'Weight & energy needs',
    note: 'Title of the screen for logging and reviewing body weight and the app\'s estimate of the user\'s daily energy needs (maintenance). Max 26 characters.',
  },
  'weight.kg': {
    text: 'Weight (kg)',
    note: 'Label of the numeric field for body weight in kilograms. Keep "kg". Max 16 characters.',
  },
  'weight.invalid': {
    text: 'Enter a weight between 25 and 350 kg.',
    note: 'Validation message under the weight field. Keep the numbers and "kg".',
  },
  'weight.when': {
    text: 'When',
    note: 'Heading above the choice of when the weigh-in was done. One word.',
  },
  'weight.now': {
    text: 'Now',
    note: 'Choice button: the weigh-in happened just now. One word.',
  },
  'weight.earlier': {
    text: 'Earlier day',
    note: 'Choice button: log the weigh-in for an earlier day, shown with arrows to pick the day. Max 16 characters.',
  },
  'weight.morning': {
    text: 'Before eating',
    note: 'Label of a switch on the weigh-in form, on by default: the user weighed themselves before eating or drinking, which gives a steadier reading. Max 20 characters.',
  },
  'weight.morning.hint': {
    text: 'Weighing before you eat or drink gives a steadier trend.',
    note: 'Hint next to the "before eating" switch. One short sentence.',
  },
  'weight.add': {
    text: 'Add weigh-in',
    note: 'Button that stores the weight that was typed. A weigh-in is one measurement of body weight. Imperative, max 20 characters.',
  },
  'weight.unusual.title': {
    text: 'Is {{kg}} kg right?',
    note: 'Title of a dialog shown when a weigh-in being saved is far from what the user\'s recent weigh-ins and meals lead the app to expect, most likely a typing mistake. {{kg}} is the weight as typed. Short question.',
  },
  'weight.unusual.body': {
    text: 'That is far from what your recent weigh-ins lead us to expect. Save it only if the scale really showed it.',
    note: 'Body of the dialog asking whether an unexpected weigh-in was typed right. Calm, no blame; two short sentences.',
  },
  'weight.unusual.save': {
    text: 'Save anyway',
    note: 'Dialog button that saves the unexpected weigh-in as typed. Max 16 characters.',
  },
  'weight.saveFailed': {
    text: 'Could not save the weigh-in. Try again.',
    note: 'Shown when storing a weigh-in failed. Calm, one sentence.',
  },
  'weight.list': {
    text: 'Weigh-ins',
    note: 'Heading above the list of stored weigh-ins. Plural noun.',
  },
  'weight.empty': {
    text: 'No weigh-ins yet.',
    note: 'Placeholder when the list of weigh-ins is empty. One line.',
  },
  'weight.entry': {
    text: '{{kg}} kg',
    note: 'A stored weigh-in in the list. {{kg}} is a number with one decimal, formatted for the locale. Keep "kg".',
  },
  'weight.entry.morning': {
    text: 'before eating',
    note: 'Small tag on a weigh-in in the list that was done before eating or drinking. Lowercase, max 16 characters.',
  },
  'weight.delete': {
    text: 'Delete weigh-in',
    note: 'Accessibility label (read aloud, not shown) of the button that removes one weigh-in from the list.',
  },
  'weight.chart.label': {
    text: 'Weight chart: weigh-ins as dots and a straight trend line fitted to them',
    note: 'Accessibility label (read aloud, not shown) of the chart on the weight screen: the dots are individual weigh-ins in the chosen period, the line is a straight line fitted to them.',
  },
  'weight.chart.empty': {
    text: 'The chart appears after your first weigh-in.',
    note: 'Shown instead of the chart before any weigh-in exists. One sentence.',
  },
  'weight.chart.dots': {
    text: 'Weigh-ins',
    note: 'Legend entry of the chart: the dots are individual weigh-ins. Plural noun, max 16 characters.',
  },
  'weight.chart.line': {
    text: 'Trend line',
    note: 'Legend entry of the chart: the line is a straight line fitted to the weigh-ins of the chosen period. Max 16 characters.',
  },
  'weight.trend.down': {
    text: 'Losing about {{week}} kg a week, {{month}} kg a month',
    note: 'Main statement above the weight chart when the weigh-ins in the chosen period show a falling weight. {{week}} and {{month}} are positive numbers with one decimal formatted for the locale (the loss, so no minus sign). One line, may wrap to two.',
  },
  'weight.trend.up': {
    text: 'Gaining about {{week}} kg a week, {{month}} kg a month',
    note: 'Main statement above the weight chart when the weigh-ins in the chosen period show a rising weight. {{week}} and {{month}} are positive numbers with one decimal formatted for the locale. Same form as the losing sentence. One line, may wrap to two.',
  },
  'weight.trend.change': {
    text: '{{change}} kg since {{date}}',
    note: 'Second line under the weight statement: how much the fitted line changed over the chosen period. {{change}} is a signed number with one decimal formatted for the locale, e.g. "-2.3" or "+0.4"; {{date}} is the start of the period, e.g. "3 Nov". One short line.',
  },
  'weight.trend.range': {
    text: 'Probably between {{low}} and {{high}} kg a week',
    note: 'Under the headline on the weight screen: how uncertain the weekly pace of losing or gaining is. Both numbers are in the direction the headline states.',
  },
  'weight.trend.range.across': {
    text: 'Probably between {{low}} kg a week down and {{high}} kg a week up',
    note: 'Under the headline on the weight screen, when the data cannot rule out either direction. low is the possible weekly loss, high the possible weekly gain.',
  },
  'weight.trend.level': {
    text: 'Weight about level since {{date}}',
    note: 'Headline on the weight screen when the pace of change rounds to zero.',
  },
  'weight.trend.how': {
    text: 'How is this worked out?',
    note: 'Link on the weight screen that unfolds an explanation of the pace of weight change.',
  },
  'weight.trend.how.text': {
    text: 'The line is the steady rate that best fits your weigh-ins once temporary swings are allowed for: water that comes and goes with how much carbohydrate you eat, and ups and downs that last a few days. It aims to show what you gain or lose in body tissue, not what the scale did. It uses the carbohydrate in your food log, but not the calories. The range shows where the true rate most likely is.',
    note: 'Unfolded explanation on the weight screen, for a curious reader. Body tissue means fat and muscle, as opposed to water and food in the gut.',
  },
  'weight.trend.how.plain': {
    text: 'The line is the steady rate that best fits your weigh-ins. The range shows where the true rate most likely is.',
    note: 'Unfolded explanation on the weight screen, before the app knows enough about the person to allow for water.',
  },
  'weight.trend.tooFew': {
    text: 'Too few weigh-ins in this period to show a trend: at least 3 over a week or more.',
    note: 'Shown above the weight chart instead of a statement when the chosen period has fewer than 3 weigh-ins, or they span less than a week. One sentence.',
  },
  'weight.range.from': {
    text: 'From {{date}}',
    note: 'Label of the button on the weight screen that opens a calendar to choose the start of the period the trend is based on. {{date}} is a short date, e.g. "3 Nov". Max 20 characters.',
  },
  'weight.range.to': {
    text: 'To {{date}}',
    note: 'Label of the button that opens a calendar to choose the end of the period the trend is based on, when it is not today. {{date}} is a short date, e.g. "3 Dec". Max 20 characters.',
  },
  'weight.range.toToday': {
    text: 'To today',
    note: 'Label of the button that opens a calendar to choose the end of the period the trend is based on, when the end is today. Pairs with the \'From {{date}}\' button. Max 20 characters.',
  },
  'weight.range.reset': {
    text: 'Reset',
    note: 'Button on the weight screen that sets the period of the trend back to its default (from the start of the current goal until today). One word, imperative.',
  },
  'weight.range.pickFrom': {
    text: 'Start of the period',
    note: 'Heading of the calendar dialog opened by the \'From\' button: choose the first day of the period the weight trend is based on. Short noun phrase, max 30 characters.',
  },
  'weight.range.pickTo': {
    text: 'End of the period',
    note: 'Heading of the calendar dialog opened by the \'To\' button: choose the last day of the period the weight trend is based on. Short noun phrase, max 30 characters.',
  },
  'calendar.prevMonth': {
    text: 'Previous month',
    note: 'Accessibility label (read aloud, not shown) of the arrow in the calendar dialog that shows the month before.',
  },
  'calendar.nextMonth': {
    text: 'Next month',
    note: 'Accessibility label (read aloud, not shown) of the arrow in the calendar dialog that shows the month after.',
  },
  'weight.know.title': {
    text: 'Your energy needs',
    note: 'Heading of the block on the weight screen that tells the user how well the app currently knows their energy needs. Max 24 characters.',
  },
  'weight.know.maintenance': {
    text: 'Your energy needs are about {{kcal}} kcal a day, very likely between {{low}} and {{high}}.',
    note: 'The app\'s current estimate of how many kcal a day keep the user\'s weight stable (maintenance), with a range it is very likely within (two standard errors). {{kcal}}, {{low}} and {{high}} are whole numbers formatted for the locale. Plain, honest about uncertainty.',
  },
  'weight.know.formula': {
    text: 'The estimate starts from a formula based on your profile.',
    note: 'Explains where the estimate comes from at first. One sentence.',
  },
  'weight.know.data': {
    text: 'About {{percent}} % of it now comes from your own data.',
    note: 'How much of the estimate comes from the user\'s own logged data rather than the formula. {{percent}} is a whole number 0 to 100. Keep the percent sign convention of the target language.',
  },
  'weight.know.guidance': {
    text: 'Weigh yourself daily in the morning if you can, after the toilet and before eating or drinking. Three times a week is the practical minimum. Any frequency works, though the estimate settles sooner with more weigh-ins.',
    note: 'Practical advice at the end of the block. Friendly, not pushy; the user decides how often. Three or four sentences.',
  },
  'weight.know.needProfile': {
    text: 'Add your profile to see an estimate.',
    note: 'Shown instead of the estimate when the user has no profile yet. One line.',
  },
  'weight.know.needWeight': {
    text: 'Log a weigh-in to see an estimate.',
    note: 'Shown instead of the estimate when the user has no weigh-in yet. One line.',
  },
  'settings.day.title': {
    text: 'Day and week',
    note: 'Heading of the settings card for when a day and a week start. Max 20 characters.',
  },
  'settings.day.switch': {
    text: 'A new day starts at',
    note: 'Label of the control that sets the clock time at which one day ends and the next begins. A time follows, e.g. 04:00. Max 24 characters.',
  },
  'settings.day.hint': {
    text: 'A late night still counts toward the day before. Changing this never moves meals already logged.',
    note: 'Explanation under the day switch time. Two short sentences.',
  },
  'settings.day.earlier': {
    text: 'Start the day 30 minutes earlier',
    note: 'Accessibility label (read aloud, not shown) of the minus button of the day switch time stepper.',
  },
  'settings.day.later': {
    text: 'Start the day 30 minutes later',
    note: 'Accessibility label (read aloud, not shown) of the plus button of the day switch time stepper.',
  },
  'settings.week.start': {
    text: 'A week starts on',
    note: 'Label above the choice of the first weekday of the weekly calorie budget. Max 24 characters.',
  },
  'settings.week.hint': {
    text: 'Your goal changes at the start of a week.',
    note: 'Explanation under the week start choice. One sentence.',
  },
  'settings.profile': {
    text: 'Profile and goal',
    note: 'Button in settings that opens the profile and goal screen. Max 24 characters.',
  },
  'settings.weight': {
    text: 'Weight',
    note: 'Button in settings that opens the weight screen. One word.',
  },
  'settings.export.title': {
    text: 'Your data',
    note: 'Heading of the settings card for exporting the user\'s own logged data to a file. Two or three words.',
  },
  'settings.export.button': {
    text: 'Export as spreadsheet',
    note: 'Button in settings that saves one row per day (calories, nutrients, weight) to a CSV file and opens the phone\'s share menu to send it somewhere. Also used as the title of that share menu on Android. Max 28 characters.',
  },
  'settings.export.explain': {
    text: 'One row per day with calories, nutrients, whether the day is complete, the day\'s weigh-in and the weight trend. Photos are not included.',
    note: 'Explanation under the export button in settings: what the exported file contains. "Complete" means the user marked that everything eaten that day is logged. "Weight trend" is the smoothed weight the app calculates from weigh-ins. Up to three lines.',
  },
  'settings.export.failed': {
    text: 'Could not export your data.',
    note: 'Brief notice at the bottom of the screen when creating or sharing the export file fails. Plain, no blame. Max about 40 characters.',
  },
  'settings.backup.button': {
    text: 'Save a backup',
    note: 'Button in settings, in the "Your data" card, that saves a copy of everything the user has logged to one file and opens the phone\'s share menu so they can keep it somewhere safe (Google Drive, email). Also the title of that share menu on Android. Max 28 characters.',
  },
  'settings.backup.save': {
    text: 'Save to this phone',
    note: 'Button in settings, under "Save a backup" (which opens the share menu): writes the backup file into a folder the user picks on this phone. Max 28 characters.',
  },
  'settings.backup.saved': {
    text: 'Backup saved.',
    note: 'Brief notice at the bottom of the screen after the backup file was written to the chosen folder. Max about 30 characters.',
  },
  'feedback.title': {
    text: 'Send feedback',
    note: 'Button in settings and title of the screen it opens, where the user writes a bug report or a suggestion to the maker of the app. Max 28 characters.',
  },
  'feedback.kind.bug': {
    text: 'Something is wrong',
    note: 'One of two choices for what the message is: a report of a fault in the app. Max about 24 characters.',
  },
  'feedback.kind.idea': {
    text: 'Suggestion',
    note: 'The other choice: a wish or idea for the app. One or two words.',
  },
  'feedback.placeholder.bug': {
    text: 'What happened, and what did you expect?',
    note: 'Placeholder in the empty text box for a bug report. Max about 50 characters.',
  },
  'feedback.placeholder.idea': {
    text: 'What would you like the app to do?',
    note: 'Placeholder in the empty text box for a suggestion. Max about 50 characters.',
  },
  'feedback.explain': {
    text: 'Your text is sent to the maker of the app, with the app version and your phone model. Nothing from your log is sent, so write only what you are happy to share.',
    note: 'Explanation under the text box, above the send button. "Log" is the food and weight the user has recorded. Up to three lines.',
  },
  'feedback.send': {
    text: 'Send',
    note: 'Button that sends the message. A verb, one word.',
  },
  'feedback.sent': {
    text: 'Sent. Thank you!',
    note: 'Brief notice at the bottom of the screen after the message was sent. Max about 30 characters.',
  },
  'feedback.failed': {
    text: 'Could not send. Check your connection and try again.',
    note: 'Brief notice when sending failed; the text stays on screen. Plain, no blame. Max about 70 characters.',
  },
  'feedback.tooMany': {
    text: 'Too many messages at once. Try again in a minute.',
    note: 'Brief notice when the server refuses because messages were sent too often. Max about 60 characters.',
  },
  'settings.backup.explain': {
    text: 'A backup is a copy of everything you have logged. Keep it somewhere safe, such as Drive or email. Restoring one replaces everything on this phone with it. The API key and photos are not included.',
    note: 'Explanation under the backup and restore buttons in settings. "Restoring" means loading a backup file back into the app. "API key" is the user\'s own key for the AI service, entered further down in settings. Up to four lines.',
  },
  'settings.backup.failed': {
    text: 'Could not save a backup.',
    note: 'Brief notice at the bottom of the screen when creating or sharing the backup file fails. Plain, no blame. Max about 40 characters.',
  },
  'settings.photos.title': {
    text: 'Your photos',
    note: 'Heading of the settings card for taking the photos kept in the app out of it. Two or three words.',
  },
  'settings.photos.share': {
    text: 'Share all photos',
    note: 'Button in settings that puts all photos the app still keeps in one zip file and opens the phone\'s share menu. Also the title of that share menu on Android. Max 28 characters.',
  },
  'settings.photos.save': {
    text: 'Save to this phone',
    note: 'Button in settings, under "Share all photos": writes the zip file with the photos into a folder the user picks on this phone. Max 28 characters.',
  },
  'settings.photos.explain': {
    text: 'One zip file with the photos the app still has: those taken in the app or used for a meal in the last 48 hours.',
    note: 'Explanation under the buttons for sharing and saving photos in settings. Up to three lines.',
  },
  'settings.photos.saved': {
    text: 'Photos saved.',
    note: 'Brief notice at the bottom of the screen after the zip file with photos was written to the chosen folder. Max about 30 characters.',
  },
  'settings.photos.none': {
    text: 'There are no photos left in the app.',
    note: 'Brief notice when the user asks for the photos and the app keeps none: they are deleted after 48 hours. Max about 50 characters.',
  },
  'settings.photos.failed': {
    text: 'Could not get the photos out.',
    note: 'Brief notice at the bottom of the screen when creating, sharing or saving the zip file with photos fails. Plain, no blame. Max about 40 characters.',
  },
  'settings.restore.button': {
    text: 'Restore a backup',
    note: 'Button in settings that lets the user pick a backup file saved earlier and load it into the app, replacing what is on the phone. Max 28 characters.',
  },
  'settings.restore.confirmTitle': {
    text: 'Replace your data?',
    note: 'Title of the confirmation dialog shown after the user picked a backup file to restore. A question, max about 30 characters.',
  },
  'settings.restore.confirmBody': {
    text: 'Everything logged on this phone will be replaced by the backup. This cannot be undone.',
    note: 'Body of the confirmation dialog before restoring a backup file. Plain warning, no alarm. Up to two lines.',
  },
  'settings.restore.confirm': {
    text: 'Replace',
    note: 'The confirming button in the restore dialog; the other button is Cancel. A verb, one word.',
  },
  'settings.restore.notBackup': {
    text: 'That file is not a backup from this app.',
    note: 'Brief notice at the bottom of the screen when the file the user picked to restore is not a backup made by this app. Plain, no blame. Max about 50 characters.',
  },
  'settings.restore.newer': {
    text: 'That backup is from a newer version of the app. Update the app first.',
    note: 'Brief notice when the picked backup was made by a newer version of the app than the one installed, so it cannot be read. Max about 80 characters.',
  },
  'settings.restore.failed': {
    text: 'Could not restore the backup. Your data is unchanged.',
    note: 'Brief notice when restoring a backup fails for another reason; nothing was changed. Plain, no blame. Max about 60 characters.',
  },
  'scan.title': {
    text: 'Scan barcode',
    note: 'Title of the screen that scans the barcode on a food package. Max 20 characters.',
  },
  'scan.button': {
    text: 'Scan barcode',
    note: 'Button that opens the barcode scanner, for logging a packaged food by its barcode. Imperative, max 24 characters.',
  },
  'scan.hint': {
    text: 'Point the camera at the barcode on the package.',
    note: 'Instruction shown over the camera view on the barcode scanning screen. One line, imperative.',
  },
  'scan.looking': {
    text: 'Looking up the product…',
    note: 'Shown with a spinner on the barcode scanning screen while the scanned barcode is looked up in the product database. Short.',
  },
  'scan.offline': {
    text: 'Could not look up the product. Check your connection.',
    note: 'Message on the barcode scanning screen when the product database could not be reached. Calm, neutral. Up to two lines.',
  },
  'scan.tryAgain': {
    text: 'Try again',
    note: 'Button on the barcode scanning screen that repeats the failed product lookup. Max 20 characters.',
  },
  'scan.permissionDenied': {
    text: 'Camera access is needed to scan a barcode. You can allow it in the system settings.',
    note: 'Message on the barcode scanning screen when the camera permission is missing or denied. Calm, helpful tone; tells where to fix it. Up to two lines.',
  },
  'scan.allow': {
    text: 'Allow camera',
    note: 'Button on the barcode scanning screen that asks the system for camera permission. Imperative, max 20 characters.',
  },
  'rerecognize.revert': {
    text: 'Undo change',
    note: 'Ghost button next to Update under the meal\'s text box: puts the text back as it was. Max 16 characters.',
  },
  'item.relinking': {
    text: 'Finding a food for the new name…',
    note: 'Status with a spinner on a food item while a food is looked up for the name the user just typed. Ends with an ellipsis character. Max 40 characters.',
  },
  'item.sizing': {
    text: 'Estimating the amount…',
    note: 'Status with a spinner on a food item the user added by hand, while the app estimates how much of it there was. Ends with an ellipsis character. Max 40 characters.',
  },
  'item.sizeFailed': {
    text: 'Couldn’t estimate the amount. Check it.',
    note: 'Short toast when the app could not estimate how much there was of a food the user added; the user should check the number. Max 60 characters.',
  },
  'item.change': {
    text: 'Change',
    note: 'Short link text after the name of the food an item is matched to; tapping opens the food search to choose another. Also read aloud as a hint. Max 12 characters.',
  },
  'library.title': {
    text: 'My products and recipes',
    note: 'Title of a screen listing the products and recipes the person has, and label of the button on the home screen that opens it. Max 28 characters.',
  },
  'library.add': {
    text: 'Add product or recipe',
    note: 'Button at the top of the products and recipes screen: adds a new one without logging it as eaten. Max 30 characters.',
  },
  'library.add.title': {
    text: 'Add to my list',
    note: 'Title of the screen where a new product or recipe is added to that list without being logged. Max 24 characters.',
  },
  'library.edit.title': {
    text: 'Change',
    note: 'Title of the screen for changing one product or recipe. Max 20 characters.',
  },
  'library.search': {
    text: 'Search',
    note: 'Label of the field that filters the list of products and recipes by name.',
  },
  'library.empty': {
    text: 'Nothing here yet.',
    note: 'Shown when the list of products and recipes has nothing in it.',
  },
  'library.noMatch': {
    text: 'No matches.',
    note: 'Shown when the search in the list of products and recipes finds nothing.',
  },
  'library.product': {
    text: 'Product',
    note: 'Small label under a row in the list: a packaged product.',
  },
  'library.recipe': {
    text: 'Recipe',
    note: 'Small label under a row in the list: a recipe, a dish with its ingredients.',
  },
  'library.saved': {
    text: 'Saved meal',
    note: 'Small label under a row in the list: several foods saved together, without being logged.',
  },
  'library.gone': {
    text: 'This is no longer in the list.',
    note: 'Shown when the product or recipe being opened has been deleted.',
  },
  'library.name': {
    text: 'Name',
    note: 'Label of the name field of a product or recipe.',
  },
  'library.brand': {
    text: 'Brand',
    note: 'Label of the brand field of a product.',
  },
  'library.per100': {
    text: 'Per 100 {{unit}}',
    note: 'Heading over a product\'s nutrition fields. {{unit}} is g or ml.',
  },
  'library.kcal': {
    text: 'Calories (kcal)',
    note: 'Label of the energy field of a product.',
  },
  'library.piece': {
    text: 'Weight of one piece (g)',
    note: 'Label of the field for what one piece (a biscuit, a slice) of the product weighs in grams.',
  },
  'library.total': {
    text: '{{grams}} g in all, {{kcal}} kcal',
    note: 'Line under a recipe\'s ingredients: total weight and energy. Both placeholders are whole numbers.',
  },
  'library.delete': {
    text: 'Delete',
    note: 'Button and dialog answer that removes a product or recipe from the list. Max 12 characters.',
  },
  'library.delete.title': {
    text: 'Delete {{name}}?',
    note: 'Title of the dialog confirming removal. {{name}} is the product or recipe.',
  },
  'library.delete.body': {
    text: 'It leaves the list and search. Meals already logged stay as they are.',
    note: 'Body of the dialog confirming removal of a product or recipe.',
  },
  'library.past.title': {
    text: 'Meals already logged',
    note: 'Title of the dialog shown when saving a change to a product or recipe that logged meals contain.',
  },
  'library.past.body': {
    text: 'Logged meals with this: {{n}}. Keep them as they were, or count them again with the change?',
    note: 'Body of that dialog. {{n}} is the number of meals (1 or more).',
  },
  'library.past.keep': {
    text: 'Keep them',
    note: 'Dialog answer: past meals stay as they were, the change applies from now on. Max 14 characters.',
  },
  'library.past.recount': {
    text: 'Count again',
    note: 'Dialog answer: past meals are counted with the new contents. Max 14 characters.',
  },
  'variant.ask': {
    text: 'You changed {{name}}',
    note: 'Title of the dialog shown when saving after changing the ingredients of a saved recipe. {{name}} is the recipe. The three answers below say what the change applies to.',
  },
  'variant.once': {
    text: 'Only this time',
    note: 'Dialog answer: the change is only for the meal being saved; the saved recipe stays. Max 14 characters.',
  },
  'variant.change': {
    text: 'Change saved',
    note: 'Dialog answer: the saved recipe takes the change from now on. Max 14 characters.',
  },
  'variant.new': {
    text: 'New variant',
    note: 'Dialog answer and button: save as a new recipe or product beside the old one, under its own name. Max 14 characters.',
  },
  'variant.title': {
    text: 'Name the variant',
    note: 'Title of the dialog asking what the new variant is called.',
  },
  'variant.taken': {
    text: 'You already have something with this name.',
    note: 'Error under the name field when the typed name is already used by another product or recipe.',
  },
  'save.keep': {
    text: 'Save without logging',
    note: 'Quiet button under the Save button on the screen of a new meal: stores the product or recipe on the screen so it can be found and logged later, without counting it as eaten now. Imperative, max 28 characters.',
  },
  'save.kept': {
    text: 'Saved, not logged',
    note: 'Brief notice at the bottom of the screen after "Save without logging", next to an Undo action. Max 30 characters.',
  },
  'save.pending.title': {
    text: 'Update from your text first?',
    note: 'Title of a dialog when the user taps Save after changing the meal\'s text without updating the meal from it. A question, max 40 characters.',
  },
  'save.pending.body': {
    text: 'You changed the text, but the meal has not been updated from it.',
    note: 'Body of the dialog asking whether to update the meal from the changed text before saving. One sentence.',
  },
  'save.pending.without': {
    text: 'Save without',
    note: 'Dialog answer: save the meal as it is and drop the text change. Max 20 characters.',
  },
  'discard.title': {
    text: 'Discard changes?',
    note: 'Title of a dialog when the user goes back from a screen with unsaved changes (a new or edited meal, leftovers). A question, max 30 characters.',
  },
  'discard.body': {
    text: 'What you changed here has not been saved.',
    note: 'Body of the dialog about leaving with unsaved changes. One short sentence.',
  },
  'discard.keep': {
    text: 'Keep editing',
    note: 'Dialog answer that stays on the screen with the changes. Max 20 characters.',
  },
  'discard.confirm': {
    text: 'Discard',
    note: 'Destructive dialog answer that leaves the screen and drops the unsaved changes. Max 16 characters.',
  },
  'common.undo': {
    text: 'Undo',
    note: 'Action in a brief notice at the bottom of the screen that reverses what was just done, such as deleting. Max 10 characters.',
  },
  'meal.deleted': {
    text: 'Meal deleted',
    note: 'Brief notice at the bottom of the screen after a meal was deleted, next to an Undo action. Max 30 characters.',
  },
  'weight.deleted': {
    text: 'Weigh-in deleted',
    note: 'Brief notice at the bottom of the screen after a weigh-in was deleted, next to an Undo action. Max 30 characters.',
  },
  'weight.save': {
    text: 'Save weigh-in',
    note: 'Button label that saves changes to an existing weigh-in being edited; replaces "Add weigh-in" while editing. Short, imperative.',
  },
  'weight.edit': {
    text: 'Edit weigh-in',
    note: 'Accessibility label (read aloud, not shown) of a weigh-in row in the list; tapping it loads that weigh-in into the form above for editing.',
  },
  'week.title': {
    text: 'Week in review',
    note: 'Title of the screen (and of its navigation header) that reviews one finished week of eating: calories, nutrients against the Nordic Nutrition Recommendations and written advice. Max 26 characters.',
  },
  'week.prev': {
    text: 'Previous week',
    note: 'Accessibility label (read aloud, not shown) of the left arrow that steps to the week before on the week in review screen.',
  },
  'week.next': {
    text: 'Next week',
    note: 'Accessibility label (read aloud, not shown) of the right arrow that steps to the week after on the week in review screen.',
  },
  'week.dates': {
    text: '{{from}} – {{to}}',
    note: 'The date range of a week, shown as the heading of the week in review screen. {{from}} and {{to}} are short dates already formatted for the locale (e.g. "20 Nov" and "26 Nov"). Keep the dash between them.',
  },
  'week.calories.title': {
    text: 'Calories',
    note: 'Heading of the card on the week in review screen that shows the week\'s average energy intake. One word.',
  },
  'week.calories.average': {
    text: 'Average {{kcal}} kcal a day',
    note: 'Line on the week in review screen: the average energy logged per day over the days of the week that have anything logged, for a week with no daily target (during the first weeks the app only learns the user\'s normal eating). {{kcal}} is a whole number formatted for the locale. Neutral, one line.',
  },
  'week.calories.averageTarget': {
    text: 'Average {{kcal}} kcal a day, against a target of {{target}}',
    note: 'Line on the week in review screen: the average energy logged per day next to the week\'s plain daily target. {{kcal}} and {{target}} are whole numbers formatted for the locale; {{target}} is only a number, the unit kcal is already named earlier in the sentence. Neutral, no praise or blame, one line.',
  },
  'week.calories.none': {
    text: 'Nothing was logged this week.',
    note: 'Shown on the week in review screen instead of the average when no day of the week has any food logged. Neutral, one line.',
  },
  'week.calories.days': {
    text: '{{logged}} of {{days}} days logged, {{complete}} complete',
    note: 'Line on the week in review screen: how many days of the week had anything logged, out of the days the user was using the app that week, and how many of them the user marked as complete (all food of the day logged). {{logged}}, {{days}} and {{complete}} are whole numbers. Not a score; neutral.',
  },
  'week.calories.trend': {
    text: 'Trend weight change: {{kg}} kg',
    note: 'Line on the week in review screen: how much the smoothed weight trend (not a single weigh-in) changed over the week. {{kg}} is a signed number with one decimal formatted for the locale, e.g. "-0.4" or "+0.2". Neutral, one line.',
  },
  'week.nutrients.title': {
    text: 'Nutrients',
    note: 'Heading of the card on the week in review screen that compares the week\'s nutrient averages with recommendations. One word.',
  },
  'week.nutrients.basis': {
    text: 'Averaged over {{days}} complete days. Compared with the Nordic Nutrition Recommendations 2023.',
    note: 'Small note under the nutrient list on the week in review screen. {{days}} is a whole number (at least 3). A complete day is one the user marked as fully logged. The Nordic Nutrition Recommendations 2023 is the name of an official publication; use its established name in the target language. Two short sentences.',
  },
  'week.nutrients.need': {
    text: 'Mark at least {{count}} days in a week as complete to see nutrients.',
    note: 'Shown in place of the nutrient list on the week in review screen when too few days of the week were marked as complete (all food of the day logged). {{count}} is a whole number (3). One sentence.',
  },
  'week.measure.protein': {
    text: 'Protein',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 18 characters.',
  },
  'week.measure.fat': {
    text: 'Fat',
    note: 'Name of a nutrient (total fat) in the nutrient list on the week in review screen. Max 18 characters.',
  },
  'week.measure.satFat': {
    text: 'Saturated fat',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 18 characters.',
  },
  'week.measure.carbs': {
    text: 'Carbohydrate',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 18 characters.',
  },
  'week.measure.freeSugars': {
    text: 'Free sugars',
    note: 'Name of a nutrient (sugars added to food or naturally in juice and honey, not in whole fruit) in the nutrient list on the week in review screen. Max 18 characters.',
  },
  'week.measure.fibre': {
    text: 'Fibre',
    note: 'Name of a nutrient (dietary fibre) in the nutrient list on the week in review screen. Max 18 characters.',
  },
  'week.measure.salt': {
    text: 'Salt',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 18 characters.',
  },
  'week.value.energy': {
    text: '{{value}} % of energy',
    note: 'A nutrient\'s average as its share of the day\'s energy (energy percent, E%) on the week in review screen. {{value}} is a whole number. Keep the percent sign convention of the target language.',
  },
  'week.value.grams': {
    text: '{{value}} g a day',
    note: 'A nutrient\'s average amount per day on the week in review screen. {{value}} is a number formatted for the locale, at most one decimal.',
  },
  'week.range.between': {
    text: '{{low}}–{{high}} {{unit}}',
    note: 'The recommended range for a nutrient on the week in review screen. {{low}} and {{high}} are numbers formatted for the locale; {{unit}} is a unit sign such as "%" or "g". Keep the dash.',
  },
  'week.range.under': {
    text: 'under {{high}} {{unit}}',
    note: 'The recommended upper limit for a nutrient given in percent of energy, on the week in review screen. {{high}} is a number; {{unit}} is "%". Lower case, short.',
  },
  'week.range.atLeast': {
    text: 'at least {{low}} {{unit}}',
    note: 'The recommended lower limit for a nutrient on the week in review screen. {{low}} is a number formatted for the locale; {{unit}} is "%" or "g". Lower case, short.',
  },
  'week.range.atMost': {
    text: 'at most {{high}} {{unit}}',
    note: 'The recommended upper limit for a nutrient given in grams, on the week in review screen. {{high}} is a number formatted for the locale; {{unit}} is "g". Lower case, short.',
  },
  'week.unit.percent': {
    text: '%',
    note: 'The percent sign as used next to a number in a recommended range (e.g. "10–20 %"). Include a leading space only in the sentence, not here; just the sign.',
  },
  'week.unit.grams': {
    text: 'g',
    note: 'The abbreviation for grams as used next to a number in a recommended range (e.g. "at least 25 g").',
  },
  'week.status.low': {
    text: 'Low',
    note: 'Status word next to a nutrient whose weekly average is below the recommended range, on the week in review screen. Calm and neutral, not a warning. One word, max 10 characters.',
  },
  'week.status.ok': {
    text: 'Within',
    note: 'Status word next to a nutrient whose weekly average is within the recommended range, on the week in review screen. Calm and neutral. Max 12 characters.',
  },
  'week.status.high': {
    text: 'High',
    note: 'Status word next to a nutrient whose weekly average is above the recommended range, on the week in review screen. Calm and neutral, not a warning. One word, max 10 characters.',
  },
  'week.measure.mufa': {
    text: 'Monounsaturated fat',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.pufa': {
    text: 'Polyunsaturated fat',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.omega3': {
    text: 'Omega-3 fatty acids',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.vitA': {
    text: 'Vitamin A',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.vitD': {
    text: 'Vitamin D',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.vitE': {
    text: 'Vitamin E',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.thiamin': {
    text: 'Thiamin (B1)',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.riboflavin': {
    text: 'Riboflavin (B2)',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.niacin': {
    text: 'Niacin (B3)',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.vitB6': {
    text: 'Vitamin B6',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.folate': {
    text: 'Folate',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.vitB12': {
    text: 'Vitamin B12',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.vitC': {
    text: 'Vitamin C',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.calcium': {
    text: 'Calcium',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.phosphorus': {
    text: 'Phosphorus',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.potassium': {
    text: 'Potassium',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.magnesium': {
    text: 'Magnesium',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.iron': {
    text: 'Iron',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.zinc': {
    text: 'Zinc',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.iodine': {
    text: 'Iodine',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.measure.selenium': {
    text: 'Selenium',
    note: 'Name of a nutrient in the nutrient list on the week in review screen. Max 20 characters.',
  },
  'week.group.energy': {
    text: 'Energy nutrients',
    note: 'Sub-heading above the protein, fat, carbohydrate, sugar, fibre and salt rows on the week in review screen. Short, max 28 characters.',
  },
  'week.group.fat': {
    text: 'Fats',
    note: 'Sub-heading above the rows for types of fat (monounsaturated, polyunsaturated, omega-3) on the week in review screen. One word.',
  },
  'week.group.vitamin': {
    text: 'Vitamins',
    note: 'Sub-heading above the vitamin rows on the week in review screen. One word.',
  },
  'week.group.mineral': {
    text: 'Minerals',
    note: 'Sub-heading above the mineral rows on the week in review screen. One word.',
  },
  'week.unit.mg': {
    text: 'mg',
    note: 'The abbreviation for milligrams as used next to a number on the week in review screen.',
  },
  'week.unit.ug': {
    text: 'µg',
    note: 'The abbreviation for micrograms as used next to a number on the week in review screen.',
  },
  'week.value.mg': {
    text: '{{value}} mg a day',
    note: 'A nutrient\'s average amount per day in milligrams on the week in review screen. {{value}} is a number formatted for the locale, at most two significant digits.',
  },
  'week.value.ug': {
    text: '{{value}} µg a day',
    note: 'A nutrient\'s average amount per day in micrograms on the week in review screen. {{value}} is a number formatted for the locale, at most two significant digits.',
  },
  'week.range.recommended': {
    text: 'recommended {{low}} {{unit}}',
    note: 'The recommended daily intake of a vitamin or mineral on the week in review screen. {{low}} is a number formatted for the locale; {{unit}} is "mg" or "µg" (or "g"). Lower case, short.',
  },
  'week.range.limit': {
    text: 'upper limit {{high}} {{unit}}',
    note: 'The upper safe intake limit of a vitamin or mineral, shown only when the user\'s average is above it, on the week in review screen. {{high}} is a number formatted for the locale; {{unit}} is "mg" or "µg". Lower case, short.',
  },
  'week.status.tooLittle': {
    text: 'Too little',
    note: 'Status word next to a vitamin or mineral whose weekly average is below the average requirement, so too little is likely, on the week in review screen. Calm and factual, not alarming. Max 12 characters.',
  },
  'week.status.under': {
    text: 'A little low',
    note: 'Status word next to a vitamin or mineral whose weekly average is above the average requirement but below the recommended intake, on the week in review screen. Calm, mild. Max 12 characters.',
  },
  'week.status.enough': {
    text: 'Enough',
    note: 'Status word next to a vitamin or mineral whose weekly average reaches the recommended intake on the week in review screen. Calm and neutral. Max 14 characters.',
  },
  'week.status.tooMuch': {
    text: 'Too much',
    note: 'Status word next to a vitamin or mineral whose weekly average is above the upper safe limit on the week in review screen. Calm and factual, not alarming. Max 12 characters.',
  },
  'week.nutrients.supplements': {
    text: 'From food only: supplements aren\'t counted. The recommended intake covers nearly everyone; “A little low” is still above what half of people need.',
    note: 'Small note under the vitamin and mineral rows on the week in review screen. “A little low” quotes the status word of that name, so use the same word as the translation of "A little low". Two short sentences.',
  },
  'week.nutrients.unknown': {
    text: 'Too few values in the logged foods for: {{names}}.',
    note: 'Small note at the end of the nutrient list on the week in review screen, naming nutrients left out because the logged foods lack data for them. {{names}} is a list of nutrient names joined for the locale, e.g. "Iodine, Selenium". One sentence.',
  },
  'week.advice.title': {
    text: 'Advice',
    note: 'Heading of the card on the week in review screen with the written advice from the AI model about the week. One word.',
  },
  'week.advice.wentWell': {
    text: 'Went well',
    note: 'Sub-heading above a list of things in the week\'s eating that went well, in the advice on the week in review screen. Max 20 characters.',
  },
  'week.advice.consider': {
    text: 'Worth trying',
    note: 'Sub-heading above a list of gentle suggestions for the coming weeks, in the advice on the week in review screen. Friendly, not demanding. Max 20 characters.',
  },
  'week.advice.fixes': {
    text: 'Nutrient by nutrient',
    note: 'Sub-heading above concrete fixes for specific nutrients that were too low or too high (each fix has the nutrient names above it), in the advice on the week in review screen. Max 24 characters.',
  },
  'week.nutrients.mostlyFrom': {
    text: 'Mostly from: {{foods}}',
    note: 'Small line under a nutrient that was too high this week, on the week in review screen, naming the logged foods it mostly came from. {{foods}} is a comma-separated list of food names as the user logged them.',
  },
  'week.advice.writing': {
    text: 'Writing your review…',
    note: 'Status text shown with a spinner while the AI model writes the advice for the week on the week in review screen. Ends with an ellipsis character. Max 32 characters.',
  },
  'week.advice.stale': {
    text: 'The week has changed since this was written.',
    note: 'Note shown with stored advice on the week in review screen when meals of that week were added, changed or removed after the advice was written. Followed by an Update button. One short sentence.',
  },
  'week.advice.update': {
    text: 'Update',
    note: 'Button on the week in review screen that makes the AI model write the advice for the week again from the week as it is now. Imperative, max 14 characters.',
  },
  'week.advice.needComplete': {
    text: 'The review needs days marked as complete, with their food logged.',
    note: 'Shown in place of the advice on the week in review screen when no day of the week has been marked as complete, so there is nothing for the AI model to review. One sentence.',
  },
  'week.needProfile': {
    text: 'Add your profile to see the week in review.',
    note: 'Shown on the week in review screen when the user has no profile yet; the recommendations depend on sex and age. One line, followed by a button that opens the profile.',
  },
  'week.empty': {
    text: 'There is no finished week to review yet.',
    note: 'Shown on the week in review screen when no week has ended yet since the user started logging. One line.',
  },
  'lastWeek.title': {
    text: 'Last week',
    note: 'Heading of a card on the home screen that sums up the most recent finished week. Two words at most.',
  },
  'lastWeek.average': {
    text: '{{kcal}} kcal a day on average',
    note: 'Line in the last week card on the home screen: the average energy logged per day over the days of that week that have anything logged. {{kcal}} is a whole number formatted for the locale. Neutral, one line.',
  },
  'lastWeek.averageTarget': {
    text: '{{kcal}} kcal a day on average, against a target of {{target}}',
    note: 'Line in the last week card on the home screen: the average energy logged per day next to that week\'s daily target. {{kcal}} and {{target}} are whole numbers formatted for the locale; {{target}} is only a number, the unit kcal is named earlier in the sentence. Neutral, no praise or blame.',
  },
  'close.over': {
    text: '{{kcal}} kcal over the week\'s budget, roughly {{kg}} kg',
    note: 'How a finished week ended: energy eaten above the week\'s budget, and the body weight that energy corresponds to. {{kcal}} and {{kg}} are positive numbers formatted for the locale. Plain and neutral, no blame.',
  },
  'close.under': {
    text: '{{kcal}} kcal under the week\'s budget, roughly {{kg}} kg',
    note: 'How a finished week ended: energy eaten below the week\'s budget, and the body weight that energy corresponds to. {{kcal}} and {{kg}} are positive numbers formatted for the locale. Plain and neutral, no praise.',
  },
  'close.even': {
    text: 'On the week\'s budget',
    note: 'How a finished week ended: what was eaten matched the week\'s budget. Plain, no praise.',
  },
  'close.partial': {
    text: 'Counted over the {{done}} of {{total}} days marked complete',
    note: 'Under the week\'s outcome when some days were not marked complete, so they are not counted. {{done}} and {{total}} are whole numbers.',
  },
  'close.earlier': {
    text: 'The weeks before',
    note: 'Small heading in the last week card above the outcomes of up to three earlier weeks.',
  },
  'close.line': {
    text: '{{week}}: {{outcome}}',
    note: 'One earlier week: {{week}} is its first date as written in the app, {{outcome}} is one of the close.over, close.under or close.even sentences.',
  },
  'lastWeek.complete': {
    text: '{{done}} of {{total}} days complete',
    note: 'Modest line in the last week card on the home screen: how many days of that week the user marked as complete, out of the days the user was using the app. Not a streak and not a score. {{done}} and {{total}} are whole numbers.',
  },
  'lastWeek.open': {
    text: 'Week in review',
    note: 'Label of the button in the last week card on the home screen that opens the week in review screen. Max 26 characters.',
  },
  'nutrient.ENERC_KCAL': {
    text: 'Energy',
    note: 'Name of the energy row (calories) in the expandable nutrient list of a meal or a food item on the meal screen. The amount follows in kcal. One word, max 18 characters.',
  },
  'nutrient.CHORL': {
    text: 'Cholesterol',
    note: 'Name of a nutrient in the expandable nutrient list of a meal or a food item on the meal screen. Max 18 characters.',
  },
  'nutrients.toggle': {
    text: 'Nutrients',
    note: 'Label of the small button on a food item card on the meal screen that expands or collapses that item\'s nutrient list (vitamins, minerals, fats). A triangle is added before it. One word, max 20 characters.',
  },
  'nutrients.meal': {
    text: 'Nutrients of the meal',
    note: 'Label of the button on the meal screen that expands or collapses the nutrient list for the whole meal, summed over all its items. A triangle is added before it. Max 28 characters.',
  },
  'nutrients.lowerBound': {
    text: '≥ means at least: some foods in it have no value for that nutrient. A dash means no food has one.',
    note: 'Small note under an expanded nutrient list of a meal or food item. "≥" is the mathematical sign for "at least" shown before an amount that is a lower bound because some foods lack a value for that nutrient; keep the sign. A dash (–) is shown instead of an amount when no value is known. Two short sentences.',
  },
  'week.status.soFar': {
    text: 'So far',
    note: 'Neutral status word next to a nutrient in the week-so-far list on the home screen, shown instead of "Too little" or "A little low" while the days logged may not yet include all the food eaten. Calm, not a verdict. Max 12 characters.',
  },
  'weekSoFar.title': {
    text: 'This week so far',
    note: 'Heading of a card on the home screen that tallies the current week\'s nutrients against the recommendations before the week has ended. Max 24 characters.',
  },
  'weekSoFar.days': {
    text: 'Days logged this week: {{logged}}',
    note: 'Line in the this-week-so-far card on the home screen: the number of days of the current week that have anything logged. {{logged}} is a whole number (at least 1); phrase it so it reads right for 1 as well as for more. Neutral, one line.',
  },
  'weekSoFar.notRepresentative': {
    text: 'Not representative yet: it takes at least {{count}} days logged for the averages to mean much.',
    note: 'Clearly visible warning in the this-week-so-far card on the home screen, shown while fewer than {{count}} days of the week have anything logged. {{count}} is a whole number (3). Calm and factual. One sentence.',
  },
  'weekSoFar.incomplete': {
    text: 'Only food you have logged is counted, and some days are not marked complete, so a shortfall may just be food not logged yet.',
    note: 'Note in the this-week-so-far card on the home screen, shown when some logged day of the week is not marked as complete (all food of the day logged). Explains that low figures may only mean unlogged food. Calm, one or two sentences.',
  },
  'weekSoFar.show': {
    text: 'Show nutrients',
    note: 'Label of the button in the this-week-so-far card on the home screen that expands the list of nutrients against the recommendations. Max 24 characters.',
  },
  'weekSoFar.hide': {
    text: 'Hide nutrients',
    note: 'Label of the button in the this-week-so-far card on the home screen that collapses the list of nutrients. Max 24 characters.',
  },
  'weekSoFar.averaged': {
    text: 'Averaged over {{days}} days with food logged. Compared with the Nordic Nutrition Recommendations 2023.',
    note: 'Small note under the nutrient list in the this-week-so-far card on the home screen. {{days}} is a whole number (at least 1). The Nordic Nutrition Recommendations 2023 is the name of an official publication; use its established name in the target language. Two short sentences.',
  },
} as const satisfies Record<string, { text: string; note: string }>;

export type SourceKey = keyof typeof source;
export type SourceEntry = { text: string; note: string };
