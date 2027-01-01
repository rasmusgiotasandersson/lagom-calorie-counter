/**
 * Prompts and output schemas, shared by every provider adapter so that swapping the model never changes what is
 * asked. The benchmark imports these too, so it measures exactly what the app sends.
 */

import { earlierLabels, type AmountRequest, type UsualName, type DecompositionRequest, type Earlier, type FormulaSex, type Locale, type WeekSummary } from '@scc/core';

/** English name of a language, for telling the model what language to answer in. */
export function languageName(locale: Locale): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(locale) ?? locale;
  } catch {
    return locale; // Some JS engines lack Intl.DisplayNames; a BCP 47 tag is still understood by models.
  }
}

/**
 * Flat fields with empty values rather than a nullable object, which models fill in more reliably. Packages are read
 * with the same rules from a photo and from words.
 */
const PACKAGE_RULES = [
  '',
  'Packaged products (a branded bar, can, tub, bottle, bag or ready meal, whether or not it is opened) are looked up in a product database, so identify them precisely and list each as one item. For a packaged product fill in:',
  '- packageProduct: product name and variant as printed or stated, without the brand (e.g. "Körsbär", "Coca-Cola Zero Sugar", "Mjölkchoklad"). Keep the language of the package. Use only what you can read, recognize or are told; never guess a variant.',
  '- packageBrand: the brand, or "" if unknown.',
  '- packageSize: the net content of one package exactly as printed or stated (e.g. "330 ml", "50 g"), or "" if you cannot read it. Do not guess.',
  '- packageShowsLabel: true if the photos show its nutrition table, ingredient list or barcode; otherwise false.',
  '- packageCount: how many packages are eaten, 0.5 for half of one. Use 1 for a single-portion package when nothing else is said. Use 0 when you cannot tell, as for a litre of milk, a big bag or a loaf of which only part is eaten.',
  'A restaurant or fast-food chain\'s menu item (McDonald\'s fries, a Max burger) is such a product too, served or not: packageBrand is the chain, packageProduct the menu name with its size, in the words the person used or the menu prints, never translated, and packageCount how many were eaten.',
  'For everything else, including food served on a plate, packageProduct, packageBrand and packageSize are "", packageShowsLabel is false and packageCount is 0.',
  'Several photos show the same meal or the same package from different sides: never count anything twice. If the photos show only a label, list the product it belongs to.',
];

const NUMBER = { type: 'number' } as const;
const objects = (properties: Record<string, unknown>) => ({ type: 'array', items: { type: 'object', additionalProperties: false, required: Object.keys(properties), properties } });

/**
 * Answered before any amount is, so that the amounts follow from the size of this bowl and not of a usual one: asked for
 * grams alone, the model gives a small bowl a standard helping (plans/101). The code works
 * the weight out from the measures (core/dishes.ts).
 */
export const DISHES_RULE = [
  'dishes: answer this first, before any food. One entry for each thing that the food is in or on, once also when several photos show it (a plate, a bowl, a glass, a board, a hand); an empty list when the pictures show no served food, only a package, a screen or a text. Measure, do not assume: small bowls, side plates and saucers are common, and fill the picture just as well when photographed from close by.',
  '- servedIn: what it is.',
  '- scale: what else in the photo shows how large it is, and how large that thing is in reality: a hand (an adult\'s palm is about 8 cm across), a fork or spoon, a can, a food that has a known size. Not the dish itself, nor what is standard for one. "" when nothing does.',
  '- widthCm: how wide it is across the rim, measured against that.',
  '- depthCm: how deep it is inside, when its sides hold the food in, as a bowl, a cup or a glass does; 0 for a plate, a board, a hand or anything else the food lies on.',
  '- fullness: how much of it is filled by the food that is eaten, without what the words say is left or shared: 1 is level with the rim, above 1 when it is heaped over it.',
  '- gramsPerMl: how much one millilitre of its content weighs: 1 for what is moist or dense (a drink, soup, yoghurt, porridge, a stew, cut fruit), about 0.7 for boiled rice or pasta, 0.3 for breakfast cereal, 0.1 for loose leaves or popcorn; in between for a mixture.',
].join('\n');

/** On each food, so that its amount can be set against the dish it is in. */
export const DISH_OF_RULE = '- dish: the number, from 1, of the entry in dishes that this food is in or on; 0 when it is in none of them.';

const DISH_FIELDS = { servedIn: { type: 'string' }, scale: { type: 'string' }, widthCm: NUMBER, depthCm: NUMBER, fullness: NUMBER, gramsPerMl: NUMBER };
const DISHES = objects(DISH_FIELDS);

/** Values the person gives are data to keep, not something to estimate over. */
export const STATED_RULES = [
  '- nutrition: the nutrition values the person gives for a food they ate, typed or pasted in their words, or shown in a screenshot of a web page, menu or app. One entry per such food; an empty list when none are given, which is usual. Copy the numbers; never estimate, calculate or recall one, and null for any not given.',
  '  item: the number of the food in items, from 1. per: "portion" when the numbers are for one piece or serving (one burger), which is what a product page or menu gives, also when several were eaten: pasted table and "two of these" is "portion", with pieces 2 on the item. "total" only when the person says or it is plain that they cover everything eaten. "100g" only when the source says they are per 100 g or 100 ml. A product or menu page whose table names no basis (McDonald\'s shows a dip sauce this way) gives one serving: "portion".',
  '  The name of such a food is its own product name, with the chain or brand, so that it can be found again: what their words call it, otherwise what the pictures show it is called, also when the name only appears inside its ingredient list (a sauce named after the burger). Never the kind of food alone ("hamburger") when a name is there.',
  '  Text pasted from a product page is about the food it names: list that food once, not its ingredients, with grams your estimate of the weight actually eaten.',
  '  ingredients: the ingredient list shown or pasted for that food, copied as written; "" when there is none. It may be in another screenshot than the table.',
  '  A photo of the nutrition table printed on a package is not listed here; it is read separately.',
];

/** The unit is what the person steps the amount by, so it has to be an amount they add at a time. */
const UNIT_EXAMPLES =
  'The unit is what the person will count in, so make it the amount added at one time: for a spread or topping what goes on one slice of bread (butter or margarine spread thinly is about 5 g); sliced cheese is counted in thin slices as cut with a cheese slicer (about 10 g each), also when the slices cannot be told apart.';

/** Read where bread is, so that code can keep a habit or the database from swapping one kind for another. */
export const BREAD_RULE =
  '- breadTexture, breadGrain, breadShape: only for an item that is itself bread, as the words or the photo show it, else "" for all three. breadTexture: "crisp" (crispbread, rusk) or "soft" (also toasted soft bread; a toast or "rostmacka" is soft). breadGrain: "white" or "coarse" (wholemeal, wholegrain, rye, bran), only when the words say it ("vitt", "grovt", "råg", "fullkorn") or the photo plainly shows it; otherwise "", also when you know what such a bread is usually made of. breadShape, for soft bread: "flat" (flatbread such as tunnbröd, polarbröd, pita) or "loaf" (a loaf, its slices and rolls; toast is loaf), "" if unsure or crisp.';

const word = (values: readonly string[]) => ({ type: 'string', enum: values });
const BREAD_FIELDS = { breadTexture: word(['crisp', 'soft', '']), breadGrain: word(['white', 'coarse', '']), breadShape: word(['flat', 'loaf', '']) };

export const BREAD_SYSTEM_PROMPT = [
  'You classify one food name for a nutrition-tracking app: a product or dish a person has logged before.',
  '- bread: true only if the food is itself a bread (loaf, roll, flatbread, crispbread, rusk), not a sandwich or a dish.',
  '- breadTexture, breadGrain, breadShape: for bread, "crisp" or "soft"; "white" or "coarse" (wholemeal, wholegrain, rye, bran), only when the name itself says which, never from what such a product is usually made of; for soft bread "flat" (flatbread) or "loaf". "" when the food is not bread or you do not know.',
  'Answer with JSON only, matching the schema.',
].join('\n');

export const BREAD_SCHEMA = {
  name: 'bread_kind',
  strict: true,
  schema: { type: 'object', additionalProperties: false, required: ['bread', 'breadTexture', 'breadGrain', 'breadShape'], properties: { bread: { type: 'boolean' }, ...BREAD_FIELDS } },
} as const;

/** Asked when a photo with words is read without the person's list: whether it has to be read again with it. */
export const REFERS_BACK_RULE =
  '- refersBack (once, beside the items): true if their words point to something they ate or made before that cannot be known from the words and the photo alone: another one, more of the same, the same as yesterday, the usual (in Swedish "en till", "samma som igår", "det vanliga"). A food that is simply named is not that.';

export const PIECES_RULE =
  '- pieces: how many separate pieces the amount is when one piece of the food is a clear thing that is counted: biscuits, buns, slices, eggs, fruit, sweets, packages, cups or glasses of a drink. A part of one is that part, never rounded up to one: half a clementine (in Swedish "en halv clementin") is 0.5, a quarter 0.25, one and a half 1.5. 0 when it is not counted that way, such as a dish on a plate, rice, pasta, sauce, a bowl of porridge or soup. grams is for all the pieces together.\n' +
  '- portionGrams: for food not counted in pieces, what one ordinary helping of it at one occasion weighs: the serving its producer states when you know the product, else a usual one by what you know of the food. It is a fact about the food, not about this meal: answer it as if you had not seen or read how much there was, so that a large or a second helping gives grams well above it and a taste well below (a bowl of meat soup is about 350 g, also when this one holds 600 g). 0 when pieces is above 0. ' + UNIT_EXAMPLES + '\n' +
  '- gramsLow and gramsHigh: the least and the most all of it could plausibly weigh, by what you see and read. A weight listed from before does not narrow it for anything whose size differs between makers.\n' +
  '- standard: true only for a factory-made product whose every piece weighs the same (a named packaged biscuit, bar or slice). false for anything baked, cooked or cut in a bakery, café or home, also when they have had it before.';

/** A habit says which food, never how many: one pepparkaka written is one, however many are usually had. */
const ONE_PIECE_RULE =
  'A food counted in pieces (a biscuit, a bun, a fruit, an egg, a sweet, a glass) with no specific number said and none to be counted in a photo is one piece: pieces 1 and grams one piece, also when they usually have more, and also when the word is plural ("pepparkakor", "några kex"), which gives no number. Words that point back to a meal ("the same as yesterday", "the usual") keep that meal\'s amount.';

/** What a person leaves unsaid about a sandwich, and often cannot be seen under the topping. */
const SPREAD_RULE =
  'One thing goes without saying: a slice of bread, roll or crispbread eaten with a topping such as cheese or ham has butter or margarine spread on it. List that too, as its own item in the usual thin amount, also when they name the toppings one by one, unless they say it had none. Not when something they name is itself spread on the bread, such as hummus, peanut butter, cream cheese, liver pâté or mashed avocado: that takes the place of the butter.';

/** With a note the prompt gains rules for using it; without one it is exactly the prompt the benchmark measured. */
export function recognitionSystemPrompt(locale: Locale, withNote = false, withPackages = false, separate = false): string {
  const language = languageName(locale);
  return [
    'You estimate the food in a photo for a nutrition-tracking app. The person is about to eat what is shown.',
    '',
    DISHES_RULE,
    '',
    'List each distinct food item that will be eaten. For each item give:',
    `- name: a short everyday name in ${language}, as a food database would list it, including how it is prepared when that matters for nutrition (e.g. "boiled potatoes", "fried egg", "white rice, boiled").`,
    '  Name each food in the state it is eaten in. Pasta, rice, other grains and dried beans or lentils are eaten boiled: name them boiled (in Swedish "kokt").',
    '- grams: your best estimate of the edible weight of that item as served. Exclude plates, packaging and inedible parts such as bones or peel. Judge size from the plate, cutlery, hands and typical portions.',
    '- confidence: 0 to 1, how sure you are of both the identification and the weight.',
    DISH_OF_RULE,
    '- kind: "primitive" for a single food that a food composition database lists directly (including simple prepared forms such as "boiled pasta"); "composite" for a mixed dish that should be broken into ingredients (e.g. lasagne, stew, a dressed salad, a sandwich).',
    '',
    'Include visible sauces, dressings, butter, oil and drinks. Do not split a composite dish into its ingredients yourself; that happens later. If there is no food in the photo, return an empty list.',
    ...(separate
      ? [`Bread with something on it is the exception: list the bread, what is spread on it and each topping as separate items of kind primitive, and name the bread in ${language} by what it is, as seen, always saying whether it is soft or a crispbread (in Swedish such as "mjukt vitt bröd", "mjukt rågbröd" or "knäckebröd").`, ...(withNote ? [SPREAD_RULE] : [])]
      : []),
    ...(withNote
      ? [
          '',
          'The person also wrote a note about the photo. Trust it over your own impression about what the food is, what it contains, and how much of it is eaten. Use the dish names it gives. Judge everything it does not mention from the photo. Add a food that is not visible only if the note says it is eaten too, and leave out what the note says is not eaten.',
          '- amountFrom: "stated" if the note gives the weight or volume of that food (grams, decilitres and the like), converted exactly; "words" if it gives the amount another way (pieces, slices, a cup, a pack) and you judged the weight of exactly that amount from the usual size; otherwise "photo".',
        ]
      : []),
    ...(withNote || withPackages ? [PIECES_RULE, BREAD_RULE] : []),
    mealNameRule(language),
    ...(separate && withNote ? [REFERS_BACK_RULE] : []),
    ...(withPackages ? PACKAGE_RULES : []),
    ...(withNote || withPackages ? STATED_RULES : []),
    'Answer with JSON only, matching the schema.',
  ].join('\n');
}

const quoted = (s: string) => `"${s.replace(/"/g, "'")}"`;

/** Whether `earlier` has anything to show: recent meals count only when the person's words may refer back to them. */
export const hasEarlier = (earlier: Earlier | undefined, withWords: boolean): earlier is Earlier => !!earlier && ((withWords && earlier.meals.length > 0) || (earlier.usual?.length ?? 0) > 0 || (earlier.saved?.length ?? 0) > 0);

const pieceWord = (n: number) => (n === 1 ? 'piece' : 'pieces');

/** How many pieces an item is, to half a piece, when it is counted in pieces; "" otherwise, or when the count is not meaningful. */
function piecesOf(item: { readonly grams: number; readonly unit?: { readonly kind: 'piece' | 'portion'; readonly grams: number } }): number | undefined {
  if (item.unit?.kind !== 'piece' || !(item.unit.grams > 0)) return undefined;
  const n = Math.round((item.grams / item.unit.grams) * 2) / 2;
  return n > 0 ? n : undefined;
}

const pieceCount = (item: Parameters<typeof piecesOf>[0]): string => {
  const n = piecesOf(item);
  return n === undefined ? '' : ` (${n} ${pieceWord(n)})`;
};

/** A usual item's amount: for a counted food what one piece weighs, never how many (that is said each time), else its typical grams. */
function usualAmount(item: Parameters<typeof piecesOf>[0]): string {
  if (item.unit?.kind !== 'piece' || !(item.unit.grams > 0)) return `usually ${Math.round(item.grams)} g`;
  return `${Math.round(item.unit.grams * 10) / 10} g a piece`;
}

/**
 * What the person's words and photos are read against, every item numbered: their recent meals, so that words
 * referring back to one ("en till skorpa") can be answered with the item itself (only with words), and what they usually
 * have and the dishes they have saved as recipes, so that "pepparkaka" means the gingerbread they always log, and a photo of it is named the same. Empty without any.
 */
export function earlierText(earlier: Earlier | undefined, withWords: boolean, withPhoto = false): string[] {
  if (!hasEarlier(earlier, withWords)) return [];
  const labels = earlierLabels(earlier);
  const out: string[] = [];
  let n = 0;
  const meals = earlier.meals.map((m, i) => {
    const line = `Meal ${String.fromCharCode(65 + i)}, ${m.when}${m.text ? ` (they wrote: ${quoted(m.text)})` : ''}: ${m.items.map((e) => `${labels[n++]} ${e.item.label} ${Math.round(e.item.grams)} g${pieceCount(e.item)}`).join('; ')}`;
    return line;
  });
  if (withWords && meals.length) {
    out.push(
      `The person's recent meals, newest first. It is now ${earlier.now}.`,
      ...meals,
      'When their words refer back to something they had before (another one, more of, the same as; in Swedish "en till", "mer", "samma som igår"), list each earlier item it means with repeats set to its label (such as B2), its name as listed, and grams set to its earlier weight times how many now. A food that was eaten with something on or in it comes with it again: what was spread on it, topped on it, filled or poured in it (butter, cheese, jam, sauce, milk in coffee), unless the words say otherwise. So "en till skorpa", after a rusk with butter and cheese, repeats the rusk, the butter and the cheese. Nothing else from that meal comes along unless the words say so. Words that simply name a food are that food alone, also when they wrote the same words for a whole meal before or the food was part of one. Take the latest such meal unless the words say which.',
    );
  }
  const usual = earlier.usual ?? [];
  if (usual.length) {
    out.push(
      'What the person usually has, most often first, with how many times and in their own words:',
      ...usual.map((u, i) => `U${i + 1} ${u.item.label}${withPhoto ? '' : `, ${usualAmount(u.item)}`}, ${u.count} times${u.words.length ? `, when they wrote ${u.words.map(quoted).join(', ')}` : ''}`),
    );
    if (withWords) {
      out.push(
        'Read their words the way someone who knows their habits would. When the words name something that, going by this list, they always or nearly always have in one particular form (a brand, a product, a variety, a mix), they mean that form: "pepparkaka", when the only gingerbread they ever log is Annas Pepparkakor, means Annas Pepparkakor; words they have written before mean the foods those words meant then, so "julkalendergodis" means the items listed with "julkalendergodis". How many is never taken from the list or from earlier words: it is what they say now, else one for a food counted in pieces. For such an item set repeats to its label (such as U2), use its name as listed, and grams for the amount their words give; when they give none, one piece for a food counted in pieces and otherwise its usual weight. For an item counted in pieces, grams is the number of pieces times its piece weight, unless the photo shows otherwise or it is something baked, cooked or cut, whose size differs from one maker to the next: then judge it. Words that say otherwise win. A word that names a kind of food is not met by another kind, however often they have that one: toast (in Swedish "rostmacka", "rostat bröd") is made from a sliced toasting loaf, never a flatbread or crispbread such as polarbröd, so their usual bread of another kind is not it and repeats is "". A brand, chain, maker or shop they name is never an item of another one, however often they have that item: a chain\'s fries are not the frozen fries they buy, and repeats is "". So too when they name another brand, maker, shop or kind ("pepparkaka från Ikea", "hembakad"), or "a different one", it is not that item and repeats is "".',
      );
    }
    out.push('In the photo, when a food you see matches something on this list, it is that item: name it as listed and set repeats to its label, and judge the weight from the photo.');
  }
  const saved = earlier.saved ?? [];
  if (saved.length) {
    out.push(
      'Dishes the person has made before, saved as recipes:',
      ...saved.map((s, i) => `R${i + 1} ${s.item.label}, ${Math.round(s.item.grams)} g in all`),
      'When the words or the photo show one of these dishes, it is that dish, whatever the differences of singular and plural, spelling or capital letters ("julmustfralla" is "Julmustfrallor"): list it once, with its name exactly as listed, repeats set to its label (such as R2), and grams for the amount, judged from the photo or given by the words, not the recipe\'s total. But words naming another dish, brand or kind ("från Ikea", "köpt") say it is not that dish, and repeats is "".',
    );
  }
  out.push('For every other item, repeats is "". ownName: for an item with repeats, the name you would give it without this list, by what the words or the photo say ("rostbröd"); else "".');
  return out;
}

/** Tells the model which dish the recipe is, so that it lists it under exactly the recipe's title. */
export const recipeTitleText = (title: string, whole?: { readonly grams: number; readonly servings?: number }): string =>
  (whole ? `The whole recipe, all that was cooked, weighs about ${whole.grams} g.${whole.servings ? ` It is ${whole.servings} servings. "Portion" or "serving" always means one of those, ${Math.round(whole.grams / whole.servings)} g, never the whole: "half the portion" (in Swedish "halva portionen") is ${Math.round(whole.grams / whole.servings / 2)} g.` : ''} Use this for an amount the person states as a share or a count.\\n` : '') +
  `The dish was made from the recipe ${quoted(title)}. List it as exactly one composite item named exactly ${quoted(title)}, with kind composite, and judge its weight like any other food; everything else on the plate is listed as usual.`;

export function recognitionUserText(hints: readonly string[], note?: string, earlier?: Earlier, recipeTitle?: string): string {
  const ask = ['Estimate the food in this photo.', ...(note ? [`The person's note about it: ${note}`] : []), ...earlierText(earlier, !!note, true), ...(recipeTitle ? [recipeTitleText(recipeTitle)] : [])];
  if (hints.length === 0) return ask.join('\n');
  return [
    ...ask,
    `For reference, the person often logs: ${hints.join('; ')}.`,
    'These are hints only. The photo takes precedence: use a hint\'s name only when it clearly matches what you see.',
  ].join('\n');
}

/** Added to the prompts that read a meal. */
export const mealNameRule = (language: string): string =>
  `- mealName (once, beside the items): what a person would call this meal as a whole, a few words in ${language}, as said at home or written on a menu: bread with its toppings is named as that sandwich, a plate by its main dish and what it comes with. "" when there is only one item.`;

export const RECOGNITION_SCHEMA = {
  name: 'food_recognition',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['dishes', 'mealName', 'items'],
    properties: {
      dishes: DISHES,
      mealName: { type: 'string' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'dish', 'grams', 'confidence', 'kind'],
          properties: {
            name: { type: 'string' },
            dish: NUMBER,
            grams: { type: 'number' },
            confidence: { type: 'number' },
            kind: { type: 'string', enum: ['primitive', 'composite'] },
          },
        },
      },
    },
  },
} as const;

export function recallSystemPrompt(locale: Locale, withPhotos = false): string {
  const language = languageName(locale);
  return [
    'You turn what a person remembers eating or drinking into a list of foods for a nutrition-tracking app. They write in their own words and units, possibly with photos.',
    '',
    ...(withPhotos ? [DISHES_RULE, ''] : []),
    'List each distinct food or drink. For each item give:',
    `- name: a short everyday name in ${language}, as a food database would list it, including how it is prepared when that matters for nutrition.`,
    '  Name each food in the state it is eaten in. Pasta, rice, other grains and dried beans or lentils are eaten boiled: name them boiled (in Swedish "kokt") unless the person says the weight is dry or uncooked, and give the boiled weight.',
    '- grams: the edible weight. When the person states an amount in any unit (pieces, cups, packs, decilitres, grams), convert exactly that amount, using the usual size of that food or the standard size of a named product. Never adjust a stated amount. When no amount is stated, estimate it from a photo if one shows it, otherwise use a typical portion.',
    `- ${ONE_PIECE_RULE}`,
    '- amountFrom: "stated" if the person gives the weight or volume itself (grams, decilitres and the like); "photo" if you judged the weight from a photo; otherwise "words" (pieces, cups, packs or a typical portion, whose weight you judged).',
    '- confidence: 0 to 1, how sure you are of both the food and the weight.',
    ...(withPhotos ? [DISH_OF_RULE] : []),
    '- kind: "primitive" for a single food that a food composition database lists directly; "composite" for a mixed dish that should be broken into ingredients.',
    '',
    'Include only what the person says they ate or drank. A photo illustrates the text; do not add foods from it that the text excludes. If there is no text, list the food in the photos. Do not split a composite dish into its ingredients. If nothing was eaten, return an empty list.',
    SPREAD_RULE,
    PIECES_RULE,
    BREAD_RULE,
    mealNameRule(language),
    ...PACKAGE_RULES,
    ...STATED_RULES,
    'Answer with JSON only, matching the schema.',
  ].join('\n');
}

export function recallUserText(text: string, hints: readonly string[], earlier?: Earlier, recipeTitle?: string, recipeWhole?: Parameters<typeof recipeTitleText>[1], photos = 0): string {
  return [
    `What the person wrote:\n${text.trim() || '(no text, see the photos)'}`,
    ...(hasEarlier(earlier, text.trim() !== '') ? [earlierText(earlier, text.trim() !== '', photos > 0).join('\n')] : []),
    ...(recipeTitle ? [recipeTitleText(recipeTitle, recipeWhole)] : []),
    ...(hints.length ? [`For reference, the person often logs: ${hints.join('; ')}. These are hints for naming only.`] : []),
  ].join('\n\n');
}

const PACKAGE_FIELDS = {
  packageProduct: { type: 'string' },
  packageBrand: { type: 'string' },
  packageSize: { type: 'string' },
  packageShowsLabel: { type: 'boolean' },
  packageCount: { type: 'number' },
};

/** A list of items with more fields per item than the plain recognition. */
/** Added to either prompt when a recipe is looked for, in the one call that reads the meal anyway. */
export const FIND_RECIPE_RULE = [
  '- recipe: whether what you are given holds a recipe to cook a dish from, that is the ingredients of a whole dish with their amounts, from a page, a book or a note, or typed out by the person. pictures: the numbers, from 1 in the order given, of the pictures that show its text ([] if none). inText: true if the person\'s words contain it. eaten: what their words say they ATE: how much of the dish, with what that is a share of when they say it ("I had a quarter", "three of the twelve pancakes"), and anything else eaten with it. What the recipe makes or serves is not that, nor are its title, ingredients or steps, nor text in a picture. "" when they say nothing of what they ate.',
  '  Not recipes: the ingredient list or nutrition table of a package, a product or menu page of a shop or restaurant, a photo of food or of a package, and words that only say what was eaten, also with amounts ("2 dl milk and 30 g oats", "a sandwich with butter and cheese"). Without a recipe: pictures [], inText false, eaten "". With one, items may be left empty.',
].join('\n');

const RECIPE_FOUND = {
  type: 'object',
  additionalProperties: false,
  required: ['pictures', 'inText', 'eaten'],
  properties: { pictures: { type: 'array', items: { type: 'integer' } }, inText: { type: 'boolean' }, eaten: { type: 'string' } },
};

export function itemSchema(name: string, add: { readonly amountFrom?: boolean; readonly packages?: boolean; readonly repeats?: boolean; readonly findRecipe?: boolean; readonly refersBack?: boolean; readonly dishes?: boolean }) {
  const { name: itemName, dish, ...rest } = RECOGNITION_SCHEMA.schema.properties.items.items.properties;
  const base = { name: itemName, ...(add.dishes ? { dish } : {}), ...rest };
  const properties = {
    ...base,
    ...(add.amountFrom ? { amountFrom: { type: 'string', enum: ['photo', 'words', 'stated'] } } : {}),
    ...(add.packages ? PACKAGE_FIELDS : {}),
    ...(add.repeats ? { repeats: { type: 'string' }, ownName: { type: 'string' } } : {}),
    ...BREAD_FIELDS,
    pieces: { type: 'number' },
    portionGrams: { type: 'number' },
    gramsLow: { type: 'number' },
    gramsHigh: { type: 'number' },
    standard: { type: 'boolean' },
  };
  return {
    name,
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: [...(add.dishes ? ['dishes'] : []), 'mealName', 'items', 'nutrition', ...(add.findRecipe ? ['recipe'] : []), ...(add.refersBack ? ['refersBack'] : [])],
      properties: { ...(add.dishes ? { dishes: DISHES } : {}), mealName: { type: 'string' }, items: { type: 'array', items: { type: 'object', additionalProperties: false, required: Object.keys(properties), properties } }, nutrition: STATED, ...(add.findRecipe ? { recipe: RECIPE_FOUND } : {}), ...(add.refersBack ? { refersBack: { type: 'boolean' } } : {}) },
    },
  };
}

export const LABEL_SYSTEM_PROMPT = [
  'You read photos of one food package for a nutrition-tracking app: its front, nutrition table, ingredient list, barcode, or several of these. Combine what they show. Copy what is printed. Never estimate or calculate a value, and never fill in a value from memory.',
  '- product: product name and variant without the brand, "" if not visible. Keep the language of the package. brand: "" if not visible.',
  '- size: net content of the whole package as printed (e.g. "200 g"), "" if not visible.',
  '- barcode: the digits printed under the barcode, all of them, "" if not fully readable.',
  '- ingredients: the printed ingredient list, copied in the language it is printed in (one language only), "" if not readable.',
  '- per: what the numbers you copy refer to. Use the column per 100 g or per 100 ml when there is one; otherwise "portion", with the portion as printed in portion (e.g. "30 g"), else "".',
  '- kcal, proteinG, fatG, saturatedFatG, carbohydrateG, sugarsG, fibreG, saltG: the printed numbers, null for any that is not readable. kcal is the number marked kcal, not kJ. "<0.5" counts as 0.5, and "0" or "traces" as 0.',
  '- sodiumMg: sodium in mg as printed, null if not printed (labels that give salt usually do not).',
  '- alcoholPercent: alcohol by volume in percent, null if not printed.',
  '- pieceGrams: weight in grams of ONE piece (biscuit, slice, bar) when the package prints it, e.g. "1 kaka ca 4,5 g" gives 4.5; null if not printed. Never the weight of the whole package or of a portion of several pieces.',
  '- nutritionFacts: true if the table is a North American "Nutrition Facts" panel (its carbohydrate is Total Carbohydrate, fibre included), else false.',
  'Answer with JSON only, matching the schema.',
].join('\n');

const LABEL_TEXTS = ['product', 'brand', 'size', 'barcode', 'ingredients', 'portion'] as const;
const LABEL_NUMBERS = ['kcal', 'proteinG', 'fatG', 'saturatedFatG', 'carbohydrateG', 'sugarsG', 'fibreG', 'saltG', 'sodiumMg', 'alcoholPercent', 'pieceGrams'] as const;

export const LABEL_SCHEMA = {
  name: 'package_label',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['per', 'nutritionFacts', ...LABEL_TEXTS, ...LABEL_NUMBERS],
    properties: {
      per: { type: 'string', enum: ['100g', '100ml', 'portion'] },
      nutritionFacts: { type: 'boolean' },
      ...Object.fromEntries(LABEL_TEXTS.map((k) => [k, { type: 'string' }])),
      ...Object.fromEntries(LABEL_NUMBERS.map((k) => [k, { type: ['number', 'null'] }])),
    },
  },
};

/**
 * Grams, not shares, and without the served weights: asked for the share of a stated weight, the model overstates what
 * is left when most was eaten (tested 2026-11-24 on 25 benchmark photos with known weights).
 */
export const AMOUNT_SYSTEM_PROMPT = [
  'You estimate how much of some foods is in one meal, for a nutrition-tracking app. The person added those foods to the meal themselves. You get their names, the meal\'s other foods with their weights, what the person wrote, and photos of the meal when there are any.',
  'foods: one entry for each added food, by its number.',
  '- grams: the edible weight of that food alone, as eaten. When the person\'s words state its amount, convert exactly that and set stated to true. Otherwise set stated to false and judge it: from the photos, by how much of it can be seen or must be there, against the plate, cutlery, hands and the other foods. Without photos, or when it cannot be seen, give what one usually has of it in such a meal: cheese on a slice of bread is a few slices, not a block. A food eaten by the piece on its own (a biscuit, a bun, a fruit, an egg) is then one piece.',
  '- A standardized product eaten whole (a chocolate bar, a can, a single-portion pot) weighs its size, whatever a photo suggests: give that and set stated to true. A known serving of anything else (sauce, crisps, a spread) is what one usually has of it: it says something about the proportions, and is the amount only when the photos do not show how much was taken.',
  '- pieces: how many pieces that is when one piece of the food is a clear thing that is counted (slices, biscuits, eggs, bars), else 0. portionGrams: else what one ordinary helping of it at one occasion weighs, as its producer states it or as is usual, whatever the amount here; 0 when pieces is above 0. ' + UNIT_EXAMPLES,
  '- replaces: when the added food is one of the other foods under a more exact name (a scanned "Bregott Normalsaltat" for a row "smör"), the number of that other food, whose place it takes; give the added food the whole amount of it. 0 otherwise, also when the meal plainly holds both.',
  '- For an ingredient of a dish, give how much of it is in the whole portion of that dish that was eaten.',
  'others: the other foods whose weight changes now that the added ones are known, by their numbers, with the new grams; for instance one that was judged to fill a bowl which it shares with an added food. Never one marked as set by the person, nor one that is replaced. Usually an empty list.',
  'Answer with JSON only, matching the schema.',
].join('\n');

export function amountUserText(request: Omit<AmountRequest, 'images' | 'locale'> & { readonly images: readonly unknown[] }): string {
  const { dish } = request;
  return [
    dish ? `Ingredients added to the dish ${quoted(dish.name)} (${Math.round(dish.grams)} g):` : 'Foods added to the meal:',
    ...request.foods.map((f, i) => `${i + 1}. ${f.name}${f.known ? ` (a product; its known serving is ${Math.round(f.known)} g)` : ''}`),
    ...(request.note?.trim() ? [`What the person wrote about the meal: ${request.note.trim()}`] : []),
    ...(request.others.length ? ['Also in the meal:', ...request.others.map((o, i) => `${i + 1}. ${o.name} ${Math.round(o.grams)} g${o.set ? ' (set by the person)' : ''}`)] : []),
    request.images.length ? 'The photos show the meal.' : 'There is no photo of the meal.',
  ].join('\n');
}

/** With photos, what the food is in is answered first. Not for an ingredient, which is a part of what is in the dish. */
export const amountSystemPrompt = (withPhotos: boolean): string => (withPhotos ? AMOUNT_SYSTEM_PROMPT.replace('\nfoods:', () => `\n${DISHES_RULE}\n- others: the numbers of the meal's other foods that are in it; an empty list when there are none.\nfoods:`).replace('\n- grams:', () => `\n${DISH_OF_RULE}\n- grams:`) : AMOUNT_SYSTEM_PROMPT);

export const amountSchema = (withPhotos: boolean) => ({
  name: 'amounts',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: [...(withPhotos ? ['dishes'] : []), 'foods', 'others'],
    properties: {
      ...(withPhotos ? { dishes: objects({ ...DISH_FIELDS, others: { type: 'array', items: NUMBER } }) } : {}),
      foods: objects({ food: NUMBER, ...(withPhotos ? { dish: NUMBER } : {}), grams: NUMBER, stated: { type: 'boolean' }, pieces: NUMBER, portionGrams: NUMBER, replaces: NUMBER }),
      others: objects({ other: NUMBER, grams: NUMBER }),
    },
  },
});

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

export function decompositionUserText({ dishName, grams, note, usual, printed }: Omit<DecompositionRequest, 'locale'>): string {
  return [
    `Dish: ${dishName}`,
    `Total weight: ${grams} g`,
    ...(note ? [`What the person wrote about the whole meal: ${note}`, 'Where that says what this dish contains or how it was made, follow it. Ignore what concerns other foods.'] : []),
    ...(usual ? [`The person usually makes it with these proportions: ${usual.map((u) => `${u.name} ${u.grams} g`).join('; ')}. Keep them, scaled to the total weight, except where the person wrote something else.`] : []),
    ...(printed ? [`It is a packaged product with this printed ingredient list, in falling order of weight: ${printed}. Use these ingredients and any printed percentages.`] : []),
  ].join('\n');
}

export function decompositionSystemPrompt(locale: Locale): string {
  const language = languageName(locale);
  return [
    'You break a dish into its ingredients for a nutrition-tracking app.',
    `Given a dish name and its total weight in grams, list the ingredients as a typical home or restaurant version would contain them. Name each ingredient in ${language} as a food composition database would list it, in the state it is in the finished dish (e.g. "pasta, cooked", "olive oil"). Name fats, dairy, spices and sauces without a cooking state ("butter", not "butter, fried"), and give the fat content of cream, milk and cheese where it matters. Give grams per ingredient so that they add up to about the total weight. Include fats, sauces and sugar used in cooking.`,
    'Salt is its own ingredient, never combined with pepper or other spices. Give the amount that makes the finished dish taste as it normally does: cooked savoury food holds about 0.8-1% salt by weight, all sources together, so add less when ham, cheese, stock, sausage or salted butter already bring some; porridge, soups and dressed salads about 0.5%; sweet baking at most 0.3%. Salt and spices may be fractions of a gram (0.2 g); never round them up to 1 g.',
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

export function recipeReaderSystemPrompt(locale: Locale): string {
  const language = languageName(locale);
  return [
    'You read a recipe for a nutrition-tracking app, from the text of a web page and/or screenshots of a recipe. The text may contain navigation, comments and advertising around the recipe; read only the recipe.',
    'The pictures may mix screenshots of the recipe or product page with photos of the food itself, in any order. Look through all of them and read it from whichever show it; a photo of food first does not mean there is none.',
    '- found: false, with an empty title, servings 0 and no ingredients, when there is no recipe, dish or food product to read. Otherwise true.',
    '- readyMade: true when it is a finished product sold by the serving (a restaurant\'s burger, a shop\'s sandwich, a product or nutrition page) rather than a recipe to cook. Then title is its name as the page or screenshot writes it, in full, servings 1, and ingredients are your breakdown of one serving as served, or empty when the page or screenshot shows only its nutrition values.',
    '- servingGrams: the total weight of one serving as served: as stated when it is, else your estimate.',
    '- valuesLink: for a readyMade product shown WITHOUT nutrition values, when the text is followed by a numbered list of the page\'s links: the number of the link that leads to its maker\'s nutrition values. 0 when none does, and in every other case.',
    '- recipeImages: the numbers, from 1 in the order given, of the pictures that show the recipe or product page itself (its text, ingredient list or nutrition table). A photo of food or of a package is not one of them. Empty when there are no pictures.',
    '- nutrition: the nutrition values shown for the dish or product, as one entry with item 1; empty when none are shown. Copy the numbers; never estimate or calculate one, and null for any not shown; ingredients is the ingredient list shown for it, copied as written, "" when there is none. per: "portion" when they are for one serving or piece, "100g" per 100 g or 100 ml, "total" for the whole recipe or package.',
    `- title: the dish's short everyday name in ${language}, without the site name and without adjectives like "best" or "easy".`,
    '- servings: the number of servings the recipe makes, as the recipe states it (for "makes 4 portions", 4; for "about 75 toffees" or "ca 75 st", 75). A range takes its lower number. 0 when it does not say; never invent one.',
    '- servingsArePieces: true when that number counts separate pieces one picks up and eats (toffees, cookies, buns, pralines, meatballs, "st"), not portions of a meal.',
    `- ingredients: for the WHOLE recipe, each with a name in ${language} as a food composition database would list it (e.g. "pasta, cooked", "olive oil", "cream 13% fat") and its weight in grams. Convert every unit (dl, msk, tsk, cups, pieces, cloves) to grams using the usual density or size of that food. Use exactly the quantities the recipe gives and never adjust them.`,
    '  Name and weigh each ingredient in the state it has in the FINISHED dish. Dry rice or pasta that is boiled in the recipe is listed as the boiled food at its boiled weight, so that the listed grams add up to the weight of the finished dish. An ingredient that is only a garnish "to taste" with no amount gets a small typical amount. Leave out water that is only used for boiling and drained, and anything inedible.',
    'Answer with JSON only, matching the schema.',
  ].join('\n');
}

export function recipeReaderUserText(text?: string, links?: readonly string[], product?: string): string {
  if (!text?.trim()) return 'Read the recipe in the screenshots.';
  if (product)
    return `The person ate the product ${quoted(product)}. These are rows of its maker's tables of nutrition values. Read the values of that product only, never of a similar one with a word more or less, and found false when it is not among them:\n\n${text.trim()}`;
  const list = links?.length ? `\n\nLinks on the page:\n${links.map((l, i) => `${i + 1}. ${l}`).join('\n')}` : '';
  return `Read the recipe from this page text:\n\n${text.trim()}${list}`;
}

export const STATED_FIELDS = ['kcal', 'kj', 'proteinG', 'fatG', 'saturatedFatG', 'carbohydrateG', 'sugarsG', 'fibreG', 'saltG'] as const;

const STATED = {
  type: 'array',
  items: {
    type: 'object',
    additionalProperties: false,
    required: ['item', 'per', 'ingredients', ...STATED_FIELDS],
    properties: { item: { type: 'integer' }, ingredients: { type: 'string' }, per: { type: 'string', enum: ['portion', 'total', '100g'] }, ...Object.fromEntries(STATED_FIELDS.map((k) => [k, { type: ['number', 'null'] }])) },
  },
};

export const SEARCH_SYSTEM_PROMPT = [
  'You find the nutrition values of a product someone bought, for a nutrition-tracking app, in web search results given to you. A wrong value shown as the maker\'s is far worse than none.',
  '- found: true only when a result shows the values of exactly that product: never a similar one with a word more or less, another size or another variant. Otherwise false, with null values.',
  '- makersOwnSite: true only when that result is on the website of the company that makes or sells the product under its own name, in the edition for the person\'s country. A calorie database, a fan or menu-price site, a blog, a reseller, another restaurant and the same chain\'s site for another country are all false.',
  '- url: the address of that result, exactly as given; "" when not found.',
  '- per: "100g" when the values are per 100 g or 100 ml, "portion" when they are for one piece, serving or package. When a table gives both, give the portion\'s.',
  '- servingGrams: the weight of that one portion as the result states it; 0 when it states none. Never estimate it.',
  '- kcal and the rest: copy the numbers, never estimate, calculate or recall one; null for any not shown.',
  'Answer with JSON only, matching the schema.',
].join('\n');

export const searchUserText = (name: string, locale: Locale): string =>
  `Find the maker's nutrition values for ${quoted(name)}. The person writes ${languageName(locale)}${locale === 'sv' ? ' and buys in Sweden' : ''}.`;

export const SEARCH_SCHEMA = {
  name: 'product_search',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['found', 'makersOwnSite', 'url', 'per', 'servingGrams', ...STATED_FIELDS],
    properties: {
      found: { type: 'boolean' },
      makersOwnSite: { type: 'boolean' },
      url: { type: 'string' },
      per: { type: 'string', enum: ['portion', '100g'] },
      servingGrams: { type: 'number' },
      ...Object.fromEntries(STATED_FIELDS.map((k) => [k, { type: ['number', 'null'] }])),
    },
  },
} as const;

export const RECIPE_SCHEMA = {
  name: 'recipe_reading',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['found', 'title', 'servings', 'servingsArePieces', 'ingredients', 'readyMade', 'servingGrams', 'nutrition', 'recipeImages', 'valuesLink'],
    properties: {
      found: { type: 'boolean' },
      title: { type: 'string' },
      servings: { type: 'number' },
      servingsArePieces: { type: 'boolean' },
      readyMade: { type: 'boolean' },
      servingGrams: { type: 'number' },
      nutrition: STATED,
      recipeImages: { type: 'array', items: { type: 'integer' } },
      valuesLink: { type: 'integer' },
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

/** Tested 2026-11-25 against word rules and against the whole food list (spec: Nutrition data). */
export const LINK_SYSTEM_PROMPT = [
  'You link food names to foods in a food composition database, for a nutrition-tracking app. Each numbered name has its own numbered list of foods. Give the number of the food that is the named one. When nothing listed is, give 0: the app then looks the name up in a product database and, failing that, estimates it, so a near miss is worse than 0.',
  'Prefer the same food in the same state (cooked or raw, fat content). If it is not listed, the same food in another state, fat content or cut will do (another cut of the same animal), and so will the generic food the named one is a variety of (manchego: a hard cheese). Another food of the same group never will, however close: vörtbröd is not vetebröd or any other bread, cod is not salmon, a cinnamon bun is not a cardamom bun. Fried means pan-fried; take a breaded or deep-fried food only if the name says so. Never take a dish for an ingredient, and never dry for cooked. A name that gives no state means the food as it is usually eaten: pasta, rice, other grains and dried beans or lentils boiled. Take a dry or uncooked food only if the name says dry or uncooked. Meat is not a stand-in for shellfish, nor pasta for a paste. Bread is a stand-in only for bread of the same kind: toast is toasted sliced bread such as a white or wholemeal loaf, never a tortilla, flatbread, scone, crispbread or a sandwich with fillings. Take the plain, everyday version of a food unless the name says otherwise (white bread: an ordinary white loaf, not gluten-free).',
  '- plainer: with food 0, give the plainest common name for the generic food the named one is a variety of, in the language of the name, as a database of generic foods would list it: no brand, variety, shape or cut (manchego: hard cheese; baby carrots: carrot; flaked almonds: almond; fond: stock; toast: white bread). Give "" for a food that is a kind of its own (vörtbröd), and otherwise "".',
  'A name may give, in brackets, what was eaten when it is itself the plainer name of it: pick for what was eaten.',
  'A name marked (package) was read off a package, with its brand, and its list holds products from a product database. Give the number of the one that is the same product: brand words and word order may differ, and so may the package size, but the variant must be the same (Zero, light, sugar-free, lactose-free, flavour, fat content). Give 0 if none is, with plainer as above for the generic food it is.',
  'A name marked (products) is a generic food with no match among generic foods, and its list holds products from a product database. Give the number of a product that is that food itself, of any brand: never one that only contains it or tastes of it (cherries: not a cherry yoghurt). Give 0 if none is.',
  'A food may list in brackets after "also:" what people call it.',
  'Names may be abbreviated: in Swedish "m." is with, "u." is without, "el." is or; in English "w/" is with, "w/o" is without.',
  'A food marked (chosen before for "...") is the one the user chose for that other name. Take it when the two names mean the same food; otherwise judge it like the rest.',
  'Answer with JSON only, matching the schema.',
].join('\n');

export const MATCH_USUAL_SYSTEM_PROMPT = [
  'You match foods seen in a photo to what a person has had before, for a nutrition-tracking app. You get the photo, the foods seen in it and, numbered apart from them, what the person usually has, has eaten lately (with when) and has saved. For each seen food give the number of the one of theirs that is that food, or 0.',
  'The names of the seen foods are a first reading made without knowing the person, often plainer than what they had: look at the photo again. A seen soft dark bread may well be the vörtbröd they ate yesterday, and a seen bun their julmustfralla, when the picture agrees.',
  'It is that food when it is the same kind of food, and the usual one is the particular brand, variety or recipe the person has of it: a seen gingerbread biscuit is their Annas Pepparkakor, hard cheese is their usual hard cheese.',
  'What they wrote about this meal says what the foods are and wins over habit: another brand, maker or kind named there is not their usual one. Words they have written before for a usual item help tell which they mean, but never make another kind of food the same.',
  'Part of a dish is not the dish: a food that is only one of the things in their dish is not that dish, also when the dish is named after it. Seen roasted sweet potato is not their "beef, sweet potato and carrots", nor a piece of fish alone their "fish with potatoes and sauce": either would log food that is not there. Give a dish only to a seen food that is that whole dish, its main ingredients included. Several dishes on one plate, as with leftovers, are each their own: give every one of them its dish.',
  'Another kind of food never is, however close: soft bread is not their crispbread or flatbread (polarbröd), also when the names share a word (soft rye bread is not a rye crispbread such as Falu rågrut), coffee with milk is not black coffee. When nothing fits, give 0.',
  'Answer with JSON only, matching the schema.',
].join('\n');

export const matchUsualUserText = (seen: readonly string[], usual: readonly UsualName[], said?: string): string =>
  [
    'Seen in the photo:',
    ...seen.map((s, i) => `${i + 1}. ${s}`),
    '',
    'What the person has had:',
    ...usual.map((u, i) => `${i + 1}. ${u.name}${u.when ? ` (eaten ${u.when})` : ''}${u.words.length ? ` (they have written: ${u.words.map(quoted).join(', ')})` : ''}`),
    ...(said ? ['', `What the person wrote about this meal: ${quoted(said)}`] : []),
  ].join('\n');

export const MATCH_USUAL_SCHEMA = {
  name: 'usual_matches',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['matches'],
    properties: {
      matches: {
        type: 'array',
        items: { type: 'object', additionalProperties: false, required: ['seen', 'usual'], properties: { seen: { type: 'integer' }, usual: { type: 'integer' } } },
      },
    },
  },
} as const;

export const JUDGE_USUAL_SYSTEM_PROMPT = [
  'A person wrote what they ate, for a nutrition-tracking app. The app took some foods in it to be things the person usually has, and you check each against their words. For each numbered usual thing give "number", "said" and "back".',
  '- back is true only when their words for that food point back to something eaten before instead of naming it: another one, more of the same, the same as yesterday, the usual (in Swedish "en till", "samma som igår", "det vanliga"). A food that is named, however shortly or loosely, is not that.',
  '- said is "" when their words for that food mean that thing and add nothing to it: a shorter, looser, inflected, colloquial or nickname form ("bulle" for their kanelbulle), another everyday, slang, childish or playful word for the same food however unlike the usual name it looks ("fikabröd" or "snurra" for their kanelbulle), a fuller name they leave to the app, a reference back ("en till", "samma som igår"), or words that do not mention it apart from the usual thing.',
  '- Otherwise their words say something the usual thing does not cover: another brand, chain, maker, shop or place, another kind or variety, or a named product or dish that is more than the plain food ("laxburgare från Sjöboden" is more than hamburgare, "kockens korv" more than korv). Then said is the food as their words name it, complete with that name, without the amount.',
].join('\n');

export const judgeUsualUserText = (said: string, pairs: readonly { readonly usual: string }[]): string =>
  [`They wrote: ${said}`, 'Taken to be their usual:', ...pairs.map((p, i) => `${i + 1}. ${p.usual}`)].join('\n');

export const JUDGE_USUAL_SCHEMA = {
  name: 'usual_checks',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['checks'],
    properties: {
      checks: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['number', 'said', 'back'], properties: { number: { type: 'integer' }, said: { type: 'string' }, back: { type: 'boolean' } } } },
    },
  },
} as const;

export function linkUserText(items: readonly { readonly name: string; readonly options: readonly string[]; readonly product?: 'package' | 'food' }[]): string {
  return items.map((it, i) => [`${i + 1}. ${it.name}${it.product === 'package' ? ' (package)' : it.product === 'food' ? ' (products)' : ''}`, ...it.options.map((o, k) => `   ${k + 1}: ${o}`)].join('\n')).join('\n');
}

export const LINK_SCHEMA = {
  name: 'food_links',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['links'],
    properties: {
      links: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['item', 'food', 'plainer'],
          properties: { item: { type: 'integer' }, food: { type: 'integer' }, plainer: { type: 'string' } },
        },
      },
    },
  },
} as const;

/**
 * Nutrients per 100 g for names no food fits (spec: Nutrition model). Tested 2026-11-29 on 200 database foods: energy
 * within 25% for 86%, the macros for 63-77%, vitamins and minerals rougher. The definitions are the app's own, so an
 * estimate counts the same way as a database food.
 */
export const ESTIMATE_NUTRIENTS = {
  ENERC_KCAL: 'energy (kcal)', PROT: 'protein (g)', FAT: 'fat (g)', CHO: 'available carbohydrate (g)', FIBT: 'dietary fibre (g)', SUGAR: 'total sugars (g)',
  FASAT: 'saturated fat (g)', FAMS: 'monounsaturated fat (g)', FAPU: 'polyunsaturated fat (g)', ALC: 'alcohol (g)', WATER: 'water (g)', NACL: 'salt (g)',
  CHORL: 'cholesterol (mg)', VITA: 'vitamin A (µg RAE)', VITD: 'vitamin D (µg)', VITE: 'vitamin E (mg)', THIA: 'thiamin (mg)', RIBF: 'riboflavin (mg)',
  NIA: 'niacin (mg)', VITB6: 'vitamin B6 (mg)', FOL: 'folate (µg)', VITB12: 'vitamin B12 (µg)', VITC: 'vitamin C (mg)', CA: 'calcium (mg)', FE: 'iron (mg)',
  K: 'potassium (mg)', MG: 'magnesium (mg)', P: 'phosphorus (mg)', SE: 'selenium (µg)', ZN: 'zinc (mg)', ID: 'iodine (µg)',
} as const;

export const ESTIMATE_SYSTEM_PROMPT = [
  'You estimate the nutrient content of foods for a nutrition-tracking app, per 100 g of the food as named (as eaten if it says cooked or fried, raw if raw). The foods are missing from its database, so give your best estimate of the typical, everyday version.',
  'Use the Nordic and EU definitions: carbohydrate is available carbohydrate, excluding dietary fibre (never total carbohydrate by difference); fibre is total dietary fibre, given separately; energy counts protein and carbohydrate at 4 kcal/g, fat 9, alcohol 7 and fibre 2. Salt is sodium × 2.5.',
  `For each numbered name give every field as a number: ${Object.entries(ESTIMATE_NUTRIENTS).map(([k, v]) => `${k} = ${v}`).join('; ')}. Give your best estimate even when unsure; 0 only when the food has essentially none.`,
  'Answer with JSON only, matching the schema.',
].join('\n');

export const ESTIMATE_SCHEMA = {
  name: 'nutrient_estimates',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['foods'],
    properties: {
      foods: {
        type: 'array',
        items: { type: 'object', additionalProperties: false, required: Object.keys(ESTIMATE_NUTRIENTS), properties: Object.fromEntries(Object.keys(ESTIMATE_NUTRIENTS).map((k) => [k, { type: 'number' }])) },
      },
    },
  },
};

/** One helping of a packaged product whose package states none (spec: Packaged goods). */
export const PORTION_SYSTEM_PROMPT = [
  'You say how much of a packaged food one person eats or uses at one time, for a nutrition-tracking app that logs a scanned product. Err small: give the small end of a usual helping, because the person steps the amount up from there, and a too-large default is the worse mistake.',
  'Judge from what the product is: a condiment or sauce is used by the spoonful (ketchup, barbecue sauce, mayonnaise: 15-30 g), butter and spreads on a slice (10-15 g), cheese on a sandwich (20-30 g), a snack or sweet by the handful or bar (25-50 g), cereal a bowl (40-60 g), yoghurt or a ready meal its usual single pot or tray, a drink a glass or one can or bottle (200-500 ml). Never the whole package unless the package is itself one helping.',
  'Give the amount in the unit asked for (grams or millilitres), as a number. Answer with JSON only, matching the schema.',
].join('\n');

export const PORTION_SCHEMA = {
  name: 'portion_estimate',
  strict: true,
  schema: { type: 'object', additionalProperties: false, required: ['amount'], properties: { amount: { type: 'number' } } },
};

/**
 * The week in review (spec: Week in review). The numbers come worked out against the Nordic Nutrition Recommendations
 * 2023; the model judges the food list against the food-based advice, which code cannot, and writes the advice.
 */
export function weekReviewSystemPrompt(locale: Locale): string {
  return [
    `You review one week of a person's logged eating and write short, practical advice in ${languageName(locale)}, addressed to them as "you".`,
    'You get: how many days were logged and marked complete, average kcal a day against their target, the change in their weight trend, nutrients averaged over complete days compared with the Nordic Nutrition Recommendations 2023, and the foods eaten on complete days with grams and kcal for the week.',
    'Nutrient status: for energy nutrients and fats, low, ok or high against the recommended range. For vitamins and minerals, recommended is the recommended intake, which covers nearly everyone, averageRequirement is what half of people need, and upperLimit the most that is safe: low means under the average requirement, where too little is likely; under means between the two, probably enough for most; high means over the upper limit. A low vitamin or mineral matters more than an under one; mention an under one only when nothing more important is left. Name foods from the Nordic diet that supply it, preferably ones that also fit the other advice. notSure lists nutrients the logged foods had too few values for: say nothing about those.',
    'The numbers are from food alone: supplements are not logged. Vitamin D is hard to reach from food, especially in winter; if it is low, suggest fatty fish and fortified dairy or spreads, and add that a vitamin D supplement is commonly advised in the Nordic winter, without dosing.',
    'Also judge the food list against the Nordic food-based advice: plenty of vegetables, fruit and berries (about 500-800 g a day together); whole grain rather than refined; legumes, nuts and seeds often; fish two to three times a week; little red meat (at most about 350 g cooked a week) and as little processed meat as possible; low-fat dairy; vegetable oils rather than butter; few sweets, sugary drinks, salty snacks and alcohol.',
    '- wentWell: one to three specific things that were good this week, tied to the numbers or foods.',
    '- consider: one to three concrete changes with the biggest health gain, each naming a food or habit from their week and a realistic swap or addition (e.g. "Swap the white bread at breakfast for a whole grain one: it lifts fibre, which was low."). The most important first.',
    '- fixes: nutrient by nutrient, a concrete fix for every nutrient with status low or high, and also for those with status under when there are three or fewer low or high ones. Say what to eat more or less of, how much in portions people know with grams (a handful, about 30 g; two slices; a glass, 2 dl), and how often (e.g. "Salmon or mackerel for dinner twice a week, about 125 g each time: that covers most of your vitamin D and omega-3."). For too much of something, start from the foods it mostly came from this week (sources) and give a swap that keeps the meal. Prefer foods the person already eats or that fit their week. One fix may cover several nutrients when one change solves them together: list every nutrient id it addresses. Every fix gives an amount and how often. Each food a fix names must be a rich source of every nutrient it lists, in the Nordic diet (selenium and B12: fish, eggs, meat, dairy; calcium: milk, yoghurt, cheese or fortified plant drinks, more of them rather than other ones); split a fix rather than stretch it. Leave out under ones when there are more than three low or high. Do not state exact nutrient contents of foods; say "covers most of" or "about half of" instead. The most important first, at most eight. consider is the big picture; fixes need not repeat it word for word but may come back to the same food.',
    'Each point is one or two short sentences. Be calm and kind, never moralising, and make no medical claims or diagnoses. Do not comment on calories or weight unless the average is far from the target; the app handles those.',
    'Judge only what is logged. If few days are complete or the list is short, say so in one point instead of guessing.',
    'Answer with JSON only, matching the schema.',
  ].join('\n');
}

export const WEEK_REVIEW_SCHEMA = {
  name: 'week_review',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['wentWell', 'consider', 'fixes'],
    properties: {
      wentWell: { type: 'array', items: { type: 'string' } },
      consider: { type: 'array', items: { type: 'string' } },
      fixes: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['nutrients', 'text'],
          properties: { nutrients: { type: 'array', items: { type: 'string' } }, text: { type: 'string' } },
        },
      },
    },
  },
} as const;

export function weekReviewUserText(summary: WeekSummary, sex: FormulaSex, ageYears: number): string {
  const r = (n: number, d = 0) => Number(n.toFixed(d));
  return JSON.stringify({
    person: { sex, ageYears },
    days: summary.days,
    loggedDays: summary.loggedDays,
    completeDays: summary.completeDays,
    avgKcalPerLoggedDay: summary.avgKcal === undefined ? null : r(summary.avgKcal),
    targetKcal: summary.target === undefined ? null : r(summary.target),
    trendChangeKg: summary.trendChangeKg === undefined ? null : r(summary.trendChangeKg, 1),
    // Where each nutrient came from this week, as percent of its total.
    nutrientsPerCompleteDay: summary.measures.map((m) => {
      const sources = (x: typeof m) => x.sources.map((s) => `${s.name} ${Math.round(s.share * 100)}%`);
      const unit = m.unit === 'E%' ? 'percent of energy' : `${m.unit} a day`;
      const amount = (n: number | undefined) => (n === undefined ? null : Number(n.toPrecision(3)));
      return m.ar === undefined
        ? { nutrient: m.id, value: amount(m.value), unit, recommended: { min: amount(m.low), max: amount(m.high) }, status: m.status, sources: sources(m) }
        : { nutrient: m.id, value: amount(m.value), unit, recommended: amount(m.low), averageRequirement: amount(m.ar), upperLimit: amount(m.high), status: m.status, sources: sources(m) };
    }),
    notSure: summary.unknown,
    foodsOnCompleteDays: summary.foods.map((f) => ({ name: f.name, grams: r(f.grams), kcal: r(f.kcal) })),
  });
}
