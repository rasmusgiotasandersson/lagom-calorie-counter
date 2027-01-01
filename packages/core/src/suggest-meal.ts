/**
 * From photo to an editable meal suggestion, through core's interfaces only (spec: Core user flow, steps 2–4).
 *
 * 1. The vision model lists items with grams; the model profile's gram correction is applied (suggestedItems).
 *    Weights judged from words get none. Once each item is linked, a food the user has corrected before gets their own
 *    factor instead, whether photos or words gave its weight (amounts.ts).
 * 2. A primitive item is linked to a food (linkFoods). With no food of its kind it is left for the user to pick from
 *    the candidates, rather than silently attaching the wrong nutrients.
 * 3. A composite dish is decomposed into ingredients by a model, each ingredient linked the same way, and saved as
 *    a recipe the user can view and edit. Decompositions run in parallel; one failing leaves only that item
 *    unresolved.
 * 4. A packaged product is looked up instead: among the products the user has logged before, then in a product
 *    database. A sure match is linked with its label's nutrients and its package's size; otherwise
 *    the model is asked which it is, in the same call that links foods. If it finds none, the plain food stands in and
 *    the candidates are offered. With no candidate it is treated as a primitive item.
 *    When the photos show the label of the one package in them, the label is read instead of looked up.
 * Every model call's usage is returned, for the usage ledger.
 */

import { otherBread, type BreadKind } from './bread';
import { learnedFactor, nameWords, type PastAmount } from './amounts';
import { againstDishes } from './dishes';
import { dryForCooked, foodMatchScore } from './food-match';
import { ingredientTotal } from './recipe-edit';
import { AUTO_MATCH_THRESHOLD, nameMatchScore } from './match';
import { pickText } from './resolve';
import type { Food, Locale, MealItem, Recipe } from './model';
import { earlierItems, type Earlier, type EarlierItem, type FoodDatabase, type FoodLinker, type FoodMatch, type ImageInput, type LabelReader, type LinkChoice, type NutrientEstimator, type ProductSearcher, type ProductSource, type RecallModel, type RecallRequest, type RecipeDecomposer, type RecipeFound, type RecipeReading, type RecognitionRequest, type RecognitionResult, type TokenUsage, type UsualJudge, type UsualMatcher, type UsualName, type VisionModel } from './ports';
import { labelIsPlausible, labelPer100, packageAmount, packageLabel, productFromLabel, productFromStated, productName, rankProducts, sureProduct, type LabelReading, type PackageReading, type Product } from './products';
import { suggestedItems, unitFor, type ModelProfile } from './suggest';
import type { NutrientVector } from './nutrients';

export interface SuggestDeps {
  readonly vision: VisionModel;
  readonly decomposer: RecipeDecomposer;
  readonly linker?: FoodLinker;
  /** With it, a photo without words is read before what the person usually has is brought in. */
  readonly matcher?: UsualMatcher;
  /** Asked whether the words say more than the item a repeat points at. */
  readonly judge?: UsualJudge;
  /** The kind of bread of something the database has no kind for, so that the wrong bread is not copied from a habit. */
  readonly breadKindOf?: (name: string) => Promise<BreadKind | undefined>;
  readonly foods: FoodDatabase;
  readonly profile: ModelProfile;
  readonly products?: { own(): Promise<readonly Product[]>; readonly source: ProductSource };
  readonly labels?: LabelReader;
  /** With it, a bought product found nowhere else is searched for on the web. */
  readonly searcher?: ProductSearcher;
  /** The user's own version of a dish, edited earlier. */
  readonly ownRecipe?: (dishName: string) => Promise<Recipe | undefined>;
  /** For names no food fits: the model's own estimate of the nutrients, which becomes a food of its own. */
  readonly estimator?: NutrientEstimator;
  /** Foods the user chose for names before, and estimates made for them, in the user's language. */
  readonly choices?: (locale: Locale) => Promise<readonly LinkChoice[]>;
  /**
   * Asks the person whether a food is one they had before (`usual`), which the app read as `read`. Nothing of theirs is
   * used for a food without a yes. Left out (tests, measurements), it is used unasked.
   */
  readonly confirmUsual?: (question: UsualQuestion) => Promise<boolean>;
  /** Items the user photographed before, newest first: their corrections teach each food's amounts. */
  readonly pastAmounts?: () => Promise<readonly PastAmount[]>;
  readonly newId: () => string;
  readonly now: () => number;
}

export interface UsualQuestion {
  readonly usual: string;
  readonly read: string;
}

export interface ModelCall {
  readonly purpose: 'recognize' | 'decompose' | 'recall' | 'leftovers' | 'amount' | 'activity' | 'label' | 'link' | 'estimate' | 'review' | 'recipe' | 'search';
  readonly modelId: string;
  readonly usage: TokenUsage;
}

export interface SuggestedItem {
  readonly item: MealItem;
  readonly kind: 'primitive' | 'composite';
  /** Best candidates for the user to choose from when the item is unresolved or to switch to. */
  readonly candidates: readonly FoodMatch[];
  /** For a packaged product: what was read on it, and the products it may be, best first. */
  readonly pack?: PackageReading;
  /** Ingredients of a dish that matched no food; the recipe leaves them out until the user picks one. */
  readonly missing?: readonly { readonly name: string; readonly grams: number }[];
  readonly products?: readonly Product[];
  /** For a package whose label was photographed and gave no values: why, so the person is not asked for that photo again. */
  readonly labelGap?: LabelGap;
}

/** `ingredients`: only an ingredient list was read; `noValues`: neither that nor values; `failed`: the reading call failed. */
export type LabelGap = 'ingredients' | 'noValues' | 'failed';

export interface MealSuggestion {
  readonly items: readonly SuggestedItem[];
  /** What the meal as a whole is called; only for two or more items. */
  readonly title?: string;
  /** New recipes for composite dishes; save them together with the meal. */
  readonly recipes: readonly Recipe[];
  /** Foods estimated by the model for names no food fitted (source "estimate"); items and recipes may point at them. */
  readonly foods: readonly Food[];
  /** Ingredient names from decompositions that matched no food and were left out of their recipe. */
  readonly unmatchedIngredients: readonly string[];
  readonly calls: readonly ModelCall[];
  readonly modelId: string;
  /** A recipe was found among what was given: nothing else was resolved, so read it and ask again with it. */
  readonly recipeFound?: RecipeFound;
}

const CANDIDATES = 5;

const foodName = (f: Food, locale: Locale): string => pickText(f.names, locale) ?? f.id;

/**
 * Search the food database and re-rank with the core matcher, so ranking is the same on every platform. Products are
 * left out unless asked for: a plate's cherries or a recipe's chocolate must not become a branded product by name. Asking
 * for them is the user searching, who may have typed half a word, so any resemblance counts then.
 */
export async function findFoods(foods: FoodDatabase, name: string, locale: Locale, limit = CANDIDATES, withProducts = false): Promise<FoodMatch[]> {
  const raw = await foods.search(name, locale, 50);
  return raw
    .filter((m) => withProducts || m.food.source !== 'product')
    .map((m) => {
      const names = Object.values(m.food.names);
      const own = m.food.names[locale];
      const rate = (n: string) => (withProducts ? Math.max(nameMatchScore(name, n), foodMatchScore(name, n)) : foodMatchScore(name, n));
      const score = Math.max(own !== undefined ? rate(own) : Math.max(0, ...names.map(rate)), ...(m.food.aliases?.[locale] ?? []).map(rate), ...(m.food.everydayNames?.[locale] ?? []).map(rate));
      return { food: m.food, score };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** For the label of a package: the photos in the detail small print needs, and the barcode if it was scanned. */
export interface PackageHelp {
  readonly details?: readonly ImageInput[];
  readonly barcode?: string;
}

/** What resolving names to foods needs: everything but the photo model. */
export type ResolveDeps = Omit<SuggestDeps, 'vision'>;

export async function suggestMeal(deps: SuggestDeps, request: RecognitionRequest, help: PackageHelp = {}, recipe?: RecipeReading): Promise<MealSuggestion> {
  const asked = recipe ? { ...request, recipeTitle: recipe.title } : request;
  const { earlier, ...blind } = asked;
  const note = request.note?.trim();
  // What could be read into the photo: everything had lately, the usual foods and the saved dishes, each name once.
  const offered: (UsualName & { readonly at: number })[] = [];
  if (!recipe && earlier) {
    const whens = earlier.meals.flatMap((m) => m.items.map(() => m.when));
    const names = new Set<string>();
    for (const [at, e] of earlierItems(earlier).entries()) {
      const key = e.item.label.trim().toLowerCase();
      if (names.has(key)) continue;
      names.add(key);
      // Without words there is nothing the person's own words for a usual item could be matched with.
      offered.push({ at, name: e.item.label, words: note && 'words' in e ? (e.words as readonly string[]) : [], ...(whens[at] ? { when: whens[at] } : {}) });
    }
  }
  const matcher = offered.length ? deps.matcher : undefined;
  let answer = await deps.vision.recognize(matcher ? { ...blind, separate: true } : asked);
  if (!recipe && answer.recipeFound) return toRead(answer, 'recognize');
  const asBefore = () => resolveSuggestion(deps, answer, request.locale, 'recognize', request.note, help, earlier, recipe);
  if (!matcher) return asBefore();
  if (note && answer.refersBack) {
    // "En till" says nothing without what came before, so the photo is read again with it.
    const first: ModelCall = { purpose: 'recognize', modelId: answer.modelId, usage: answer.usage };
    answer = await deps.vision.recognize(asked);
    const suggestion = await asBefore();
    return { ...suggestion, calls: [first, ...suggestion.calls] };
  }
  const matched = await matchUsual(matcher, answer, offered, request);
  const suggestion = await resolveSuggestion(deps, matched.answer, request.locale, 'recognize', request.note, help, earlier);
  return matched.call ? { ...suggestion, calls: [...suggestion.calls, matched.call] } : suggestion;
}

/** Marks each seen food that is one of the usual ones as a repeat of it. Failing, the foods stay as they were seen. */
async function matchUsual(matcher: UsualMatcher, answer: RecognitionResult, usual: readonly (UsualName & { readonly at: number })[], request: RecognitionRequest): Promise<{ answer: RecognitionResult; call?: ModelCall }> {
  if (!answer.items.length || !usual.length) return { answer };
  try {
    const seen = answer.items.map((i) => (i.pack ? `${i.name} (package: ${[i.pack.brand, i.pack.product].filter(Boolean).join(' ')})` : i.name));
    const said = request.note?.trim();
    const m = await matcher.matchUsual({ seen, usual: usual.map(({ at, ...u }) => u), image: request.image, ...(said ? { said } : {}), locale: request.locale });
    const items = answer.items.map((item, i) => {
      const pick = m.picks[i];
      // A photographed label says more than a habit, and so does a brand: that product is looked up, among the person's
      // own first. The matcher took a chain's burger, named in full, for their usual one.
      return pick === undefined || item.pack?.showsLabel || item.pack?.brand ? item : { ...item, repeats: usual[pick]!.at + 1 };
    });
    return { answer: { ...answer, items }, call: { purpose: 'link', modelId: m.modelId, usage: m.usage } };
  } catch {
    return { answer };
  }
}

const askedOf = (recipe: RecipeReading) => ({
  recipeTitle: recipe.title,
  // A product known only by its values has no ingredients to add up.
  recipeWhole: { grams: Math.round(recipe.ingredients.length ? recipeTotalGrams(recipe) : recipeServingGrams(recipe) * (recipe.servings || 1)), ...(recipe.servings ? { servings: recipe.servings } : {}) },
});

/** Items listed before the recipe is read would be thrown away, so none are resolved. */
const toRead = (answer: RecognitionResult, purpose: 'recognize' | 'recall'): MealSuggestion => ({
  items: [],
  recipes: [],
  foods: [],
  unmatchedIngredients: [],
  calls: [{ purpose, modelId: answer.modelId, usage: answer.usage }],
  modelId: answer.modelId,
  recipeFound: answer.recipeFound!,
});

/** What the recipe's whole finished dish weighs: its ingredients are in the state they have in the dish. */
export const recipeTotalGrams = (recipe: RecipeReading): number => recipe.ingredients.reduce((sum, i) => sum + i.grams, 0);

/** What one serving of the recipe weighs, rounded to a tenth; the whole recipe when it states no servings. */
export function recipeServingGrams(recipe: RecipeReading): number {
  // A product known only by its values has no ingredients to add up; with values, a stated weight is the maker's own.
  if (!recipe.ingredients.length) return recipe.servingGrams ?? 300;
  if (recipe.readyMade && recipe.nutrition && recipe.servingGrams) return recipe.servingGrams;
  const total = recipeTotalGrams(recipe);
  return Math.round((recipe.servings !== undefined && recipe.servings > 0 ? total / recipe.servings : total) * 10) / 10;
}

/**
 * A recipe read from a page or screenshots, with no photo and no words: one item named by its title, one serving of it
 * (the whole recipe when it states no servings), taking the recipe's ingredients like a photographed dish does.
 */
export async function suggestFromRecipe(deps: ResolveDeps, recipe: RecipeReading, locale: Locale): Promise<MealSuggestion> {
  const named: RecognitionResult = { items: [{ name: recipe.title, grams: Math.round(recipeServingGrams(recipe)), confidence: 1, kind: 'composite', amountFrom: 'stated' }], modelId: '', usage: { inputTokens: 0, outputTokens: 0 } };
  const s = await resolveSuggestion(deps, named, locale, 'recall', undefined, {}, undefined, recipe);
  return { ...s, calls: s.calls.slice(1) }; // the first is the recognition that never happened
}

/**
 * One item the user renamed, resolved alone through the same path as a meal's items (remembered choices, the matcher, the
 * linking model, a breakdown for a dish, an estimate when nothing fits). Its amount is the user's and stays as it is.
 * Renaming one item changes only that item; recognizing the whole meal again is a separate, explicit act.
 */
export async function suggestNamed(deps: ResolveDeps, item: { readonly name: string; readonly grams: number; readonly kind: 'primitive' | 'composite' }, locale: Locale): Promise<MealSuggestion> {
  const named: RecognitionResult = { items: [{ name: item.name, grams: item.grams, confidence: 1, kind: item.kind, amountFrom: 'stated' }], modelId: '', usage: { inputTokens: 0, outputTokens: 0 } };
  const s = await resolveSuggestion(deps, named, locale, 'recall', undefined, {});
  return { ...s, calls: s.calls.slice(1) }; // the first is the recognition that never happened
}

/** The same suggestion from the user's own words (spec: Day completion, filling gaps). */
export async function suggestFromRecall(deps: ResolveDeps & { readonly recall: RecallModel }, request: RecallRequest, help: PackageHelp = {}, recipe?: RecipeReading): Promise<MealSuggestion> {
  const asked = recipe ? { ...request, ...askedOf(recipe) } : request;
  const answer = await deps.recall.recall(asked);
  if (!recipe && answer.recipeFound) return toRead(answer, 'recall');
  return resolveSuggestion(deps, answer, request.locale, 'recall', request.text, help, request.earlier, recipe);
}

/** Own products first: they are confirmed, instant and work offline. A failing lookup is the same as finding nothing. */
async function findProducts(deps: ResolveDeps, reading: PackageReading, locale: Locale): Promise<{ options: Product[]; sure?: Product }> {
  if (!deps.products) return { options: [] };
  const own = await deps.products.own().catch(() => [] as readonly Product[]);
  const known = rankProducts(reading, own);
  const sureOwn = sureProduct(known);
  if (sureOwn) return { options: [sureOwn, ...known.map((m) => m.product).filter((p) => p !== sureOwn)], sure: sureOwn };
  const found = await deps.products.source.search(reading, locale).catch(() => [] as readonly Product[]);
  const ownIds = new Set(own.map((p) => p.id));
  const matches = rankProducts(reading, [...own, ...found.filter((p) => !ownIds.has(p.id))]);
  const sure = sureProduct(matches);
  return { options: matches.map((m) => m.product), ...(sure ? { sure } : {}) };
}

/** Each search costs money, so a meal makes only so many. */
const MAX_SEARCHES = 3;

/**
 * A bought product that is neither the person's own nor surely in the product database, searched for on the web. It is
 * saved as theirs with the meal, so it is searched for once. Only what has a brand: ordinary food is never searched for.
 */
async function searchPackage(deps: ResolveDeps, pack: PackageReading, grams: number, count: number, locale: Locale, calls: ModelCall[]): Promise<{ product: Product; grams: number } | undefined> {
  if (!deps.searcher || !pack.brand) return undefined;
  try {
    const r = await deps.searcher.searchProduct({ name: [packageLabel(pack), pack.size].filter(Boolean).join(', '), locale });
    calls.push({ purpose: 'search', modelId: r.modelId, usage: r.usage });
    if (!r.found) return undefined;
    const { nutrition, servingGrams } = r.found;
    const made = productFromStated(packageLabel(pack), nutrition, servingGrams ? count * servingGrams : grams, count, undefined, deps.newId, deps.now());
    if (!made || !labelIsPlausible(made.product.per100g)) return undefined;
    // Kept under what was read on it, so that the same package is known next time.
    return { grams: made.grams, product: { ...made.product, source: 'web', aliases: [packageLabel(pack)] } };
  } catch {
    return undefined; // the product database and the estimate are still there
  }
}

interface ReadPackage {
  /** Absent when the reading failed. */
  readonly label?: LabelReading;
  readonly product?: Product;
}

/** Only for a single package: with several, it is unknown which one the label belongs to. */
async function readPackage(deps: ResolveDeps, recognition: RecognitionResult, locale: Locale, help: PackageHelp, calls: ModelCall[]): Promise<ReadPackage | undefined> {
  // An item with values given needs no label read.
  const packs = recognition.items.flatMap((i) => (i.pack && !i.stated ? [i.pack] : []));
  const pack = packs[0];
  if (!deps.labels || !pack || packs.length !== 1 || !help.details?.length || !(pack.showsLabel || help.barcode)) return undefined;
  try {
    const r = await deps.labels.readLabel({ images: help.details, locale });
    calls.push({ purpose: 'label', modelId: r.modelId, usage: r.usage });
    const barcode = help.barcode ?? r.label.barcode;
    const label: LabelReading = {
      ...r.label,
      product: r.label.product ?? pack.product,
      ...(r.label.brand ?? pack.brand ? { brand: (r.label.brand ?? pack.brand)! } : {}),
      ...(r.label.size ?? pack.size ? { size: (r.label.size ?? pack.size)! } : {}),
      ...(barcode ? { barcode } : {}),
    };
    const own = (await deps.products?.own().catch(() => undefined)) ?? [];
    // A known product is updated rather than duplicated. Without a barcode only a sure name match is the same product.
    const known = barcode
      ? (own.find((p) => p.barcode === barcode) ?? (await deps.products?.source.byBarcode(barcode, locale).catch(() => undefined)))
      : sureProduct(rankProducts(pack, own));
    const product = productFromLabel(label, known, packageLabel(pack), deps.newId, deps.now());
    return { label, ...(product ? { product } : {}) };
  } catch {
    return {}; // the product can still be found by name
  }
}

/** The dish's ingredients: the user's own version when there is one, else from the model. */
async function dishIngredients(deps: ResolveDeps, dishName: string, grams: number, locale: Locale, note: string | undefined, printed: string | undefined, calls: ModelCall[]) {
  const own = printed ? undefined : await deps.ownRecipe?.(dishName).catch(() => undefined);
  if (own && (!note || note.toLowerCase() === dishName.toLowerCase())) return { own };
  let usual: { name: string; grams: number }[] | undefined;
  if (own) {
    const foods = await deps.foods.getMany(own.ingredients.map((i) => i.foodId));
    usual = own.ingredients.flatMap((i) => {
      const food = foods.get(i.foodId);
      const name = food && pickText(food.names, locale);
      return name ? [{ name, grams: Math.round(i.grams) }] : [];
    });
  }
  const d = await deps.decomposer.decompose({ dishName, grams, locale, ...(note ? { note } : {}), ...(usual?.length ? { usual } : {}), ...(printed ? { printed } : {}) });
  calls.push({ purpose: 'decompose', modelId: d.modelId, usage: d.usage });
  return { ingredients: d.ingredients };
}

type Draft =
  | { readonly done: SuggestedItem }
  | {
      readonly item: MealItem;
      readonly extra: { readonly kind: 'primitive' | 'composite'; readonly pack?: PackageReading; readonly products?: readonly Product[] };
      /** The name to link to a food, when it is not the label: for a package, what the model called it before it was named by its label. */
      readonly linkName?: string;
      /** A package whose product is not sure from its name: the model is asked which of these it is. */
      readonly ask?: readonly Product[];
      readonly ingredients?: readonly { readonly name: string; readonly grams: number }[];
      readonly candidates?: readonly FoodMatch[];
    };

interface Link {
  readonly foodId?: string;
  readonly candidates: readonly FoodMatch[];
}

/** Only a food named with the same words leaves nothing to choose; any word more can be another kind of food. */
const words = nameWords;
/** The food's name and its aliases (a repeating food's names) in the locale. */
const namesIn = (food: Food, locale: Locale): string[] => [foodName(food, locale), ...(food.aliases?.[locale] ?? [])];
/** Also what people call it: enough to be offered, not to be linked without a judgement. */
const searchNames = (food: Food, locale: Locale): string[] => [...namesIn(food, locale), ...(food.everydayNames?.[locale] ?? [])];
const sameWords = (name: string, food: FoodMatch | undefined, locale: Locale): boolean =>
  food !== undefined && namesIn(food.food, locale).some((n) => words(name) === words(n));
const BY_KIND = 8;
const BY_NAME = 5;
/** Foods from the gap-filling source (USDA) added after the primary source's list. */
const BY_GAP = 4;
/** How alike a name must be to a remembered one for that food to be offered to the model. */
const CLOSE_CHOICE = 0.5;

/**
 * Each name to a food. The matcher makes a short list of the same kind of food plus those with a similar name; the
 * model picks from it, since it knows what words mean. Whole-database lists were tried and were worse and dearer
 * (spec: Nutrition data). The matcher only vetoes dry for cooked: a veto on the kind of food was wrong every time it
 * overruled the model (white toast: toast with cheese and ham; sour cream: whipping cream). The pick must be the named
 * food, never a near one (vörtbröd is not sött vetebröd). When nothing in the list is, an item's name is looked up among
 * products, any brand (own products, then the product source), and the model picks one that is that food; otherwise it
 * gives a plainer name (manchego: hårdost) and picks once more from that name's list. Both go in a second call for all
 * such names. Ingredients of dishes are not looked up among products, since a recipe holds only database foods. Without
 * a linker, or when its first call fails, the matcher's best is used; a "none" from the model stands.
 */
interface ProductAsk {
  /** The draft it belongs to. */
  readonly at: number;
  readonly pack: PackageReading;
  readonly options: readonly Product[];
  /** The generic food's name, linked by the matcher alone, for when the model finds no product or fails. */
  readonly stand: string;
}

/** What the reading on a package says, for the model: the size printed may differ from the product's. */
const askName = (pack: PackageReading) => [packageLabel(pack), pack.size].filter(Boolean).join(', ');
const optionName = (p: Product) => [productName(p), p.packageAmount !== undefined ? `${p.packageAmount} ${p.basis}` : undefined].filter(Boolean).join(', ');

/** Products offered for a generic food that no database food is. */
const GENERIC_PRODUCTS = 6;

type LinkAsk = Parameters<FoodLinker['link']>[0]['items'][number];
type LinkPick = Awaited<ReturnType<FoodLinker['link']>>['picks'][number];

/**
 * Every name asked about on its own, side by side: asked together, one name in five got another food when the names
 * beside it changed (plans/97). By position; undefined for a name that got no answer, also when asked again. One entry in `calls` for them all.
 */
async function linkEach(linker: FoodLinker, items: readonly LinkAsk[], locale: Locale, calls: ModelCall[]): Promise<(LinkPick | undefined)[]> {
  const ask = (item: LinkAsk) => linker.link({ items: [item], locale });
  const answers = await Promise.all(items.map((item) => ask(item).catch(() => ask(item)).catch(() => undefined)));
  const got = answers.filter((a) => a !== undefined);
  if (got[0]) {
    const costs = got.flatMap((a) => (a.usage.costUsd === undefined ? [] : [a.usage.costUsd]));
    const sum = (of: (a: (typeof got)[number]) => number) => got.reduce((n, a) => n + of(a), 0);
    calls.push({ purpose: 'link', modelId: got[0].modelId, usage: { ...got[0].usage, inputTokens: sum((a) => a.usage.inputTokens), outputTokens: sum((a) => a.usage.outputTokens), ms: Math.max(...got.map((a) => a.usage.ms ?? 0)), output: got.map((a) => a.usage.output ?? '').join('\n'), ...(costs.length ? { costUsd: costs.reduce((a, b) => a + b, 0) } : {}) } });
  }
  return answers.map((a) => (a ? (a.picks[0] ?? {}) : undefined));
}

async function linkFoods(
  deps: ResolveDeps,
  all: readonly string[],
  locale: Locale,
  calls: ModelCall[],
  productAsks: readonly ProductAsk[] = [],
  /** Names of items rather than ingredients: those may become a product when no database food is them. */
  items: ReadonlySet<string> = new Set(),
  /** By name: the kind of bread it is, so that no other kind is offered for it. */
  breads: ReadonlyMap<string, BreadKind> = new Map(),
  /** Ingredients of a finished product someone else made: never the person's own bread or an estimate from before. */
  bought: ReadonlySet<string> = new Set(),
): Promise<{
  readonly links: ReadonlyMap<string, Link>;
  /** By draft: the product the model chose, or the generic food it named when none is the same product. */
  readonly products: ReadonlyMap<number, Product>;
  readonly plainer: ReadonlyMap<number, Link>;
  /** By name: a product that is the generic food, with the products offered. */
  readonly generic: ReadonlyMap<string, { readonly product: Product; readonly options: readonly Product[] }>;
}> {
  const picked = new Map<number, Product>();
  const generic = new Map<string, { product: Product; options: readonly Product[] }>();
  /** Names the model answered for: its "none" is not overruled by the matcher. */
  const judged = new Set<string>();
  const plainer = new Map<number, Link>();
  const names = [...new Set([...all, ...productAsks.map((p) => p.stand)])];
  const asked = new Set(all);
  // The primary source's list as it always was, then USDA's best few, which fill its gaps (tamarind, black pepper) and
  // never crowd it out (spec: Food database).
  const shortlist = async (name: string): Promise<FoodMatch[]> => {
    const all = (await findFoods(deps.foods, name, locale, 70)).filter(
      (m) => !otherBread(breads.get(name), m.food.bread) && !(bought.has(name) && (m.food.source === 'estimate' || m.food.source === 'user')),
    );
    const found = all.filter((m) => m.food.source !== 'usda');
    const kind = found.slice(0, BY_KIND);
    const alike = found
      .map((m) => ({ m, s: Math.max(...searchNames(m.food, locale).map((n) => nameMatchScore(name, n))) }))
      .filter((x) => x.s > 0 && !kind.includes(x.m))
      .sort((a, b) => b.s - a.s)
      .slice(0, BY_NAME);
    return [...kind, ...alike.map((x) => x.m), ...all.filter((m) => m.food.source === 'usda').slice(0, BY_GAP)];
  };
  const lists = await Promise.all(names.map(shortlist));
  const chosen = new Map<string, FoodMatch>();
  // What the user chose before (and earlier estimates): the same words link at once, and a name close to a remembered
  // one gets that food at the head of its list, marked, for the model to judge (spec: photo names vary).
  const remembered = (await deps.choices?.(locale).catch(() => undefined)) ?? [];
  const before = remembered.length ? await deps.foods.getMany([...new Set(remembered.map((c) => c.foodId))]).catch(() => new Map<string, Food>()) : new Map<string, Food>();
  const notes = new Map<string, Map<string, string>>();
  names.forEach((name, i) => {
    const own = (c: LinkChoice) => ['estimate', 'user', 'product'].includes(before.get(c.foodId)!.source);
    const known = remembered.filter((c) => before.has(c.foodId) && !(bought.has(name) && own(c)));
    const same = known.find((c) => words(c.label) === words(name));
    if (same && asked.has(name)) return void chosen.set(name, { food: before.get(same.foodId)!, score: 1 });
    // A bought product's ingredient takes only what was chosen for the very same words.
    const close = (bought.has(name) ? [] : known)
      .map((c) => ({ c, s: nameMatchScore(name, c.label) }))
      .filter((x) => x.s >= CLOSE_CHOICE)
      .sort((a, b) => b.s - a.s)
      .slice(0, 2);
    if (!close.length) return;
    const ids = new Set(close.map((x) => x.c.foodId));
    lists[i] = [...close.map((x) => ({ food: before.get(x.c.foodId)!, score: x.s })), ...lists[i]!.filter((m) => !ids.has(m.food.id))];
    notes.set(name, new Map(close.map((x) => [x.c.foodId, x.c.label])));
  });
  const option = (name: string, m: FoodMatch) => {
    const was = notes.get(name)?.get(m.food.id);
    const called = m.food.everydayNames?.[locale];
    const named = called?.length ? `${foodName(m.food, locale)} (also: ${called.join(', ')})` : foodName(m.food, locale);
    return was ? `${named} (chosen before for "${was}")` : named;
  };
  // A food named with exactly the same words leaves nothing to choose, wherever it is in the list (the gap-filling
  // source's "Svartpeppar" after the primary source's dried spices); the primary source comes first, so it wins a tie.
  const exactIn = (name: string, list: readonly FoodMatch[]) => list.find((m) => sameWords(name, m, locale));
  names.forEach((name, i) => {
    const exact = asked.has(name) && !chosen.has(name) ? exactIn(name, lists[i]!) : undefined;
    if (exact) chosen.set(name, exact);
  });
  const ask = names.map((name, i) => ({ name, list: lists[i]! })).filter((a) => asked.has(a.name) && !chosen.has(a.name));
  if (deps.linker && (ask.length || productAsks.length)) {
    try {
      const picks = await linkEach(
        deps.linker,
        [
          ...ask.map((a) => ({ name: a.name, options: a.list.map((m) => option(a.name, m)) })),
          ...productAsks.map((p) => ({ name: askName(p.pack), options: p.options.map(optionName), product: 'package' as const })),
        ],
        locale,
        calls,
      );
      ask.forEach((a, i) => void (picks[i] && judged.add(a.name)));
      await Promise.all(
        productAsks.map(async (p, k) => {
          const { option, plainer: plain } = picks[ask.length + k] ?? {};
          const product = option === undefined ? undefined : p.options[option];
          if (product) return void picked.set(p.at, product);
          // None is the same product: the generic food the model names stands in, if the matcher agrees on its kind.
          const food = plain ? (await findFoods(deps.foods, plain, locale, 1))[0] : undefined;
          if (food && food.score >= AUTO_MATCH_THRESHOLD) plainer.set(p.at, { foodId: food.food.id, candidates: [food] });
        }),
      );
      // The model's pick stands, except dry for cooked, which the words tell for certain and costs several times the energy.
      const take = (name: string, list: readonly FoodMatch[], option: number | undefined): FoodMatch | undefined => {
        const pick = option === undefined ? undefined : list[option];
        return pick && !dryForCooked(name, foodName(pick.food, locale)) ? pick : undefined;
      };
      const missed: { name: string; plainer?: string }[] = [];
      for (const [i, a] of ask.entries()) {
        const answer = picks[i];
        if (!answer) continue; // no answer: the matcher's choice stands
        const { option, plainer } = answer;
        const pick = take(a.name, a.list, option);
        if (pick) chosen.set(a.name, pick);
        else if (option === undefined) missed.push({ name: a.name, ...(plainer ? { plainer } : {}) });
      }
      // No database food is it. An item is looked for among products first (vörtbröd: Pågen's), any brand.
      const offered = await Promise.all(
        missed.map(async (m) => (items.has(m.name) ? (await findProducts(deps, { product: m.name }, locale)).options.slice(0, GENERIC_PRODUCTS) : [])),
      );
      const byProduct = missed.flatMap((m, i) => (offered[i]!.length ? [{ name: m.name, options: offered[i]! }] : []));
      const again = missed.flatMap((m, i) => (!offered[i]!.length && m.plainer ? [{ name: m.name, plainer: m.plainer, list: [] as FoodMatch[] }] : []));
      for (const g of again) g.list = await shortlist(g.plainer);
      const exact = (g: (typeof again)[number]) => exactIn(g.plainer, g.list) !== undefined;
      for (const g of again) if (exact(g)) chosen.set(g.name, exactIn(g.plainer, g.list)!);
      const second = again.filter((g) => g.list.length && !exact(g));
      if (second.length || byProduct.length) {
        const picks2 = await linkEach(
          deps.linker,
          [
            // Asked by the plainer name, with the name it stands for, so the model still knows what was eaten.
            ...second.map((g) => ({ name: `${g.plainer} (${g.name})`, options: g.list.map((m) => foodName(m.food, locale)) })),
            ...byProduct.map((p) => ({ name: p.name, options: p.options.map(optionName), product: 'food' as const })),
          ],
          locale,
          calls,
        );
        second.forEach((g, k) => {
          const answer = picks2[k];
          // Unanswered: the plainer name's best, where the matcher is sure of its kind. A "none" from the model stands.
          const pick = answer ? take(g.plainer, g.list, answer.option) : (g.list[0]?.score ?? 0) >= AUTO_MATCH_THRESHOLD ? g.list[0] : undefined;
          if (pick) chosen.set(g.name, pick);
        });
        byProduct.forEach((p, k) => {
          const option = picks2[second.length + k]?.option;
          const product = option === undefined ? undefined : p.options[option];
          if (product) generic.set(p.name, { product, options: p.options });
        });
      }
    } catch {
      // the matcher's choice stands
    }
  }
  const links = new Map(
    names.map((name, i) => {
      const list = lists[i]!;
      const top = chosen.get(name) ?? (!judged.has(name) && list[0] && list[0].score >= AUTO_MATCH_THRESHOLD ? list[0] : undefined);
      const candidates = [...(top ? [top] : []), ...list.filter((m) => m !== top)].slice(0, CANDIDATES);
      return [name, { ...(top ? { foodId: top.food.id } : {}), candidates }] as const;
    }),
  );
  return { links, products: picked, plainer, generic };
}

/** The kind of bread an earlier item is: the database's for its food, else asked by its name. */
async function kindOf(deps: ResolveDeps, from: EarlierItem): Promise<BreadKind | undefined> {
  const food = from.item.ref?.kind === 'food' ? await deps.foods.get(from.item.ref.foodId) : undefined;
  return food ? food.bread : deps.breadKindOf?.(from.item.label).catch(() => undefined);
}

/**
 * An earlier item the user's words refer back to, copied with its food, or with a copy of its dish so that editing one
 * meal never changes the other. The amount is given: the model's own for words, the corrected photo weight for a photo.
 */
function repeated(deps: ResolveDeps, from: EarlierItem, item: MealItem, grams: number): { item: MealItem; recipe?: Recipe } | undefined {
  const ref = from.item.ref;
  if (!ref || !(grams > 0)) return undefined;
  const copy = { ...item, label: from.item.label, grams: Math.round(grams) };
  if (ref.kind === 'food') return { item: { ...copy, ref } };
  if (!from.recipe) return undefined;
  const t = deps.now();
  const recipe: Recipe = { ...from.recipe, id: deps.newId(), createdAt: t, updatedAt: t };
  return { item: { ...copy, ref: { kind: 'recipe', recipeId: recipe.id } }, recipe };
}

/**
 * The person's usual fills in what their words leave out and never overrides them. The model marks a repeat while also
 * reading what was said (a chain's burger as "the usual burger"), so a repeat is asked about on its own unless the
 * words are just its name. Without that answer, a brand whose product is not the item's name drops the repeat.
 */
async function holdToWords(deps: ResolveDeps, recognition: RecognitionResult, before: readonly EarlierItem[], said: string | undefined, calls: ModelCall[]): Promise<{ recognition: RecognitionResult; pointedBack: ReadonlySet<number> }> {
  const doubtful = recognition.items.flatMap((r, i) => {
    const from = r.repeats === undefined ? undefined : before[r.repeats - 1];
    // Only words that are the item's name and nothing else need no asking: what the reading says it would have called
    // the food is no guide, having said plain "hamburger" for a chain's named one.
    return !from || (said && nameWords(said) === nameWords(from.item.label)) ? [] : [{ i, usual: from.item.label }];
  });
  if (!doubtful.length) return { recognition, pointedBack: new Set() };
  const answer = said ? await deps.judge?.judgeUsual({ said, pairs: doubtful }).catch(() => undefined) : undefined;
  if (answer) calls.push({ purpose: 'link', modelId: answer.modelId, usage: answer.usage });
  const items = recognition.items.map((r, i) => {
    const at = doubtful.findIndex((d) => d.i === i);
    const more = answer?.more[at];
    const usual = doubtful[at]?.usual;
    const branded = !!r.pack?.brand && ![r.pack.product, packageLabel(r.pack)].some((n) => usual && nameWords(n) === nameWords(usual));
    if (at < 0 || (answer ? !more : !branded)) return r;
    const { repeats: _, ...rest } = r;
    return { ...rest, name: more ?? r.ownName ?? r.name };
  });
  const pointedBack = new Set(doubtful.flatMap((d, at) => (answer?.back[at] && !answer.more[at] ? [d.i] : [])));
  return { recognition: { ...recognition, items }, pointedBack };
}

/** Whether `name` stands in the words as it is. */
const written = (said: string, name: string): boolean => {
  const spaced = (t: string) => ` ${t.toLocaleLowerCase().split(/[^\p{L}\p{N}%]+/u).filter(Boolean).join(' ')} `;
  return spaced(said).includes(spaced(name));
};

/** What was turned down, so that no other way of remembering brings it back. */
interface TurnedDown {
  readonly foods: ReadonlySet<string>;
  readonly dishes: ReadonlySet<string>;
}

/**
 * Asks about each food taken to be an earlier one, one at a time, unless the person wrote its name or pointed back to it
 * themselves. A no leaves the food as it would be read had they never had it.
 */
async function confirmUsuals(deps: ResolveDeps, recognition: RecognitionResult, before: readonly EarlierItem[], said: string | undefined, pointedBack: ReadonlySet<number>): Promise<{ recognition: RecognitionResult; turnedDown: TurnedDown }> {
  const foods = new Set<string>();
  const dishes = new Set<string>();
  const items = [...recognition.items];
  for (const [i, r] of items.entries()) {
    const from = r.repeats === undefined ? undefined : before[r.repeats - 1];
    if (!deps.confirmUsual || !from || pointedBack.has(i) || (said && written(said, from.item.label))) continue;
    // The usual of another kind of bread is refused without asking.
    if (r.bread && otherBread(r.bread, await kindOf(deps, from))) continue;
    const read = r.ownName || r.name;
    if (await deps.confirmUsual({ usual: from.item.label, read })) continue;
    const { repeats: _, ...rest } = r;
    items[i] = { ...rest, name: read };
    if (from.item.ref?.kind === 'food') foods.add(from.item.ref.foodId);
    if (from.recipe) dishes.add(nameWords(from.recipe.name));
  }
  return { recognition: { ...recognition, items }, turnedDown: { foods, dishes } };
}

/** The lookups without what was turned down: a remembered name or a saved dish would otherwise bring it straight back. */
const without = (deps: ResolveDeps, { foods, dishes }: TurnedDown): ResolveDeps => {
  const { choices, ownRecipe } = deps;
  return {
    ...deps,
    ...(choices ? { choices: async (locale: Locale) => (await choices(locale)).filter((c) => !foods.has(c.foodId)) } : {}),
    ...(ownRecipe ? { ownRecipe: async (name: string) => (dishes.has(nameWords(name)) ? undefined : ownRecipe(name)) } : {}),
  };
};

async function resolveSuggestion(given: ResolveDeps, answered: RecognitionResult, locale: Locale, purpose: 'recognize' | 'recall', userText: string | undefined, help: PackageHelp, earlier?: Earlier, recipe?: RecipeReading): Promise<MealSuggestion> {
  const note = userText?.trim();
  const before = earlierItems(earlier);
  const calls: ModelCall[] = [{ purpose, modelId: answered.modelId, usage: answered.usage }];
  const held = await holdToWords(given, againstDishes(answered, given.profile.gramsFactor), before, note, calls);
  const { recognition, turnedDown } = await confirmUsuals(given, held.recognition, before, note, held.pointedBack);
  const deps = without(given, turnedDown);
  // Words and photos are two ways to say what was eaten; whether it is logged afterwards is the caller's to mark.
  const base = suggestedItems(recognition, deps.profile, deps.newId, { via: 'live', at: deps.now() });
  const recipes: Recipe[] = [];
  const unmatchedIngredients: string[] = [];
  const read = await readPackage(deps, recognition, locale, help, calls);
  /** What the model judged an item weighs, from a photo or from words; none when the words state it. */
  const seenGrams = (i: number, item: MealItem): number | undefined => (recognition.items[i]!.amountFrom === 'stated' ? undefined : item.grams);
  // Amounts the model judged, from a photo or from words, scaled by what the user logged for the same food before, in
  // place of the general correction. Stated amounts, package sizes and repeats by words are known rather than
  // judged (a repeat judged from a photo is corrected like any food); a package whose amount is still the judged one (a loose biscuit of a known brand, no count) learns like any food.
  const past = deps.pastAmounts ? await deps.pastAmounts().catch(() => []) : [];
  const learn = (item: MealItem, i: number): MealItem => {
    const r = recognition.items[i]!;
    if (r.stated) return item;
    const sized = r.pack !== undefined && item.grams !== base[i]!.grams;
    if (!past.length || r.amountFrom === 'stated' || sized || (r.repeats !== undefined && (r.amountFrom ?? 'photo') !== 'photo') || item.suggested === undefined) return item;
    const prior = (r.amountFrom ?? 'photo') === 'photo' ? deps.profile.gramsFactor : 1;
    const f = learnedFactor(past, item, recognition.modelId, prior);
    return f === undefined ? item : { ...item, grams: Math.round(item.suggested.grams * f) };
  };

  /**
   * Whether a piece weight known from before (an earlier item, a product) holds for this one. It does for a
   * standardized product. Otherwise never with a photo, which says more about this one's size than any earlier one;
   * without one it is the best there is, unless it gives a weight the model finds implausible ("a big one"). The
   * model's range is scaled as its estimate was (corrections, learned factor).
   */
  const holds = (i: number, pieceGrams: number, item: MealItem): boolean => {
    const r = recognition.items[i]!;
    if (r.standard) return true;
    if (purpose === 'recognize') return false;
    if (!r.range) return true;
    const scale = item.grams / r.grams;
    const total = (r.pieces ?? r.pack?.count ?? 1) * pieceGrams;
    return total >= r.range.low * scale && total <= r.range.high * scale;
  };

  /** The one item that takes the recipe's ingredients: the first composite named exactly by its title (the model was told it). */
  const recipeTitle = recipe?.title.trim().toLowerCase();
  let recipeAt: number | undefined;

  // The user's own products made from labels and given values: found again by name, packaged or not.
  const labelled = (await deps.products?.own().catch(() => undefined))?.filter((p) => (p.source === 'label' || p.source === 'web') && !turnedDown.foods.has(p.id)) ?? [];
  const namedAs = (name: string) => labelled.find((p) => nameWords(productName(p)) === nameWords(name));
  const stated = new Map<number, number>();
  let searches = 0;

  // First what each item is made of, then all names are linked to foods at once, in a single call for the whole meal.
  const drafts = await Promise.all(
    base.map(async (item, i): Promise<Draft> => {
      const { kind, pack, repeats } = recognition.items[i]!;
      const r = recognition.items[i]!;
      const count = r.pieces ?? pack?.count ?? 1;
      const own = namedAs(item.label);
      // A recipe that is a finished product, or comes with its values: one serving each, whatever the photo suggests.
      const title = recipe?.title.trim().toLowerCase();
      const isRecipeItem = recipe !== undefined && (recipe.readyMade || recipe.nutrition !== undefined) && recipeAt === undefined && (item.label.trim().toLowerCase() === title || base.length === 1);
      if (isRecipeItem) {
        recipeAt = i;
        const grams = Math.round(count * recipeServingGrams(recipe));
        const values = r.stated ?? recipe.nutrition;
        const made = values && productFromStated(recipe.title, values, grams, count, namedAs(recipe.title), deps.newId, deps.now());
        if (made) {
          stated.set(i, made.product.pieceGrams!);
          return { done: { item: { ...item, label: recipe.title, grams: made.grams, ref: { kind: 'food', foodId: made.product.id } }, kind: 'primitive', candidates: [], pack: { product: recipe.title, count }, products: [made.product] } };
        }
        stated.set(i, Math.round((grams / count) * 10) / 10);
        const whole = { ...item, label: recipe.title, grams };
        return { item: whole, extra: { kind: 'composite' }, ingredients: recipe.ingredients.map((x) => ({ name: x.name, grams: x.grams })), candidates: await findFoods(deps.foods, recipe.title, locale) };
      }
      const given = r.stated && productFromStated(item.label, r.stated, r.grams, count, own, deps.newId, deps.now());
      if (given) {
        stated.set(i, given.product.pieceGrams!);
        return { done: { item: { ...item, grams: given.grams, ref: { kind: 'food', foodId: given.product.id } }, kind: 'primitive', candidates: [], pack: { product: item.label, count }, products: [given.product] } };
      }
      let from = repeats !== undefined ? before[repeats - 1] : undefined;
      // A habit never changes the kind of bread that was said or seen (a rostmacka is not the usual polarbröd).
      if (from && r.bread && otherBread(r.bread, await kindOf(deps, from))) {
        from = undefined;
        item = { ...item, label: r.ownName ?? item.label };
      }
      if (!from && !pack && own) {
        const grams = r.amountFrom !== 'stated' && own.pieceGrams !== undefined && holds(i, own.pieceGrams, learn(item, i)) ? Math.round(count * own.pieceGrams) : item.grams;
        return { done: { item: { ...item, grams, ref: { kind: 'food', foodId: own.id } }, kind: 'primitive', candidates: [], products: [own] } };
      }
      if (from) {
        // Judged from the photo: the weight gets the same corrections as any food. Stated or from words: the model's own.
        const grams = (recognition.items[i]!.amountFrom ?? 'photo') === 'photo' ? learn(item, i).grams : recognition.items[i]!.grams;
        const r = repeated(deps, from, item, grams);
        if (r) {
          if (r.recipe) recipes.push(r.recipe);
          return { done: { item: r.item, kind, candidates: [] } };
        }
        item = { ...item, label: from.item.label }; // never linked: look its name up like any other
      }
      if (pack) {
        const seen = seenGrams(i, item);
        // A package's weight is known rather than judged from the photo, so the photo correction does not apply.
        if (pack.count !== undefined) item = { ...item, grams: Math.round(recognition.items[i]!.grams) };
        const { options, sure } = read?.product ? { options: [read.product], sure: read.product } : await findProducts(deps, pack, locale);
        if (!sure && pack.brand && searches < MAX_SEARCHES) {
          searches++;
          const web = await searchPackage(deps, pack, item.grams, count, locale, calls);
          if (web) return { done: { item: { ...item, label: packageLabel(pack), grams: web.grams, ref: { kind: 'food', foodId: web.product.id } }, kind: 'primitive', candidates: [], pack, products: [web.product, ...options] } };
        }
        if (options.length) {
          const grams = packageAmount(pack, sure ?? options[0], seen) ?? item.grams;
          const named = { ...item, label: packageLabel(pack), grams };
          if (sure) return { done: { item: { ...named, ref: { kind: 'food', foodId: sure.id } }, kind: 'primitive', candidates: [], pack, products: options } };
          // Not sure from the name: the model is asked which product it is. Until one is chosen the plain food stands in,
          // so the item counts, and the products are offered to choose.
          return { item: named, extra: { kind: 'primitive', pack, products: options }, linkName: item.label, ask: options };
        }
        item = { ...item, grams: packageAmount(pack, undefined, seen) ?? item.grams };
      }
      // No values anywhere, but a printed ingredient list: break it down like a dish.
      const printed = pack && read && read.label && !labelPer100(read.label) ? read.label.ingredients : undefined;
      const extra = { kind, ...(pack ? { pack } : {}) };
      if ((kind === 'primitive' || pack) && !printed) return { item, extra };
      if (!pack) item = learn(item, i);
      const candidates = await findFoods(deps.foods, item.label, locale);
      if (recipe && recipeAt === undefined && kind === 'composite' && !pack && item.label.trim().toLowerCase() === recipeTitle) {
        recipeAt = i;
        // As given: the recipe machinery scales its ingredients by proportion to the item's amount.
        return { item, extra, ingredients: recipe.ingredients.map((x) => ({ name: x.name, grams: x.grams })), candidates };
      }
      try {
        const d = await dishIngredients(deps, item.label, item.grams, locale, note, printed, calls);
        if (d.own) {
          recipes.push(d.own);
          return { done: { item: { ...item, ref: { kind: 'recipe', recipeId: d.own.id } }, kind, candidates } };
        }
        return { item, extra, ingredients: d.ingredients, candidates };
      } catch {
        return { done: { item, kind, candidates } }; // decomposition failed: the user can pick a food or retry
      }
    }),
  );
  const names = drafts.flatMap((d) => ('done' in d || d.ask ? [] : d.ingredients ? d.ingredients.map((x) => x.name) : [d.linkName ?? d.item.label]));
  const asks = drafts.flatMap((d, i) => ('ask' in d && d.ask && d.extra.pack ? [{ at: i, pack: d.extra.pack, options: d.ask, stand: d.linkName ?? d.item.label }] : []));
  const itemNames = new Set(drafts.flatMap((d) => ('done' in d || d.ask || d.ingredients ? [] : [d.linkName ?? d.item.label])));
  const ingredientNames = new Set(drafts.flatMap((d) => ('done' in d || !d.ingredients ? [] : d.ingredients.map((x) => x.name))));
  const breads = new Map(drafts.flatMap((d, i) => ('done' in d || d.ask || d.ingredients || !recognition.items[i]!.bread ? [] : [[d.linkName ?? d.item.label, recognition.items[i]!.bread!] as const])));
  const bought = new Set(recipe?.readyMade && recipeAt !== undefined ? drafts.flatMap((d, i) => (i === recipeAt && !('done' in d) ? (d.ingredients ?? []).map((x) => x.name) : [])) : []);
  const linked = await linkFoods(deps, names, locale, calls, asks, itemNames, breads, bought);
  const { products, plainer, generic } = linked;
  // A name that became a product needs no estimate, unless a dish's breakdown uses it too.
  const { links, foods } = await estimateMissing(deps, linked.links, locale, calls, new Set([...generic.keys()].filter((n) => !ingredientNames.has(n))));

  const items = drafts.map((d): SuggestedItem => {
    if ('done' in d) return d.done;
    const { item, extra } = d;
    if (!d.ingredients) {
      const chosen = products.get(drafts.indexOf(d));
      if (chosen && extra.pack) {
        const grams = packageAmount(extra.pack, chosen, seenGrams(drafts.indexOf(d), base[drafts.indexOf(d)]!)) ?? item.grams;
        return { item: { ...item, grams, ref: { kind: 'food', foodId: chosen.id } }, candidates: [], ...extra };
      }
      const name = d.linkName ?? item.label;
      const product = extra.pack ? undefined : generic.get(name);
      // A product that is the food: its values, the item's own amount.
      if (product) return { item: { ...item, ref: { kind: 'food', foodId: product.product.id } }, candidates: links.get(name)!.candidates, ...extra, products: product.options };
      const link = plainer.get(drafts.indexOf(d)) ?? links.get(name)!;
      return { item: link.foodId ? { ...item, ref: { kind: 'food', foodId: link.foodId } } : item, candidates: link.candidates, ...extra };
    }
    const missing: { name: string; grams: number }[] = [];
    const ingredients: { foodId: string; grams: number }[] = [];
    for (const { name, grams } of d.ingredients) {
      const foodId = links.get(name)!.foodId;
      if (foodId) ingredients.push({ foodId, grams });
      else missing.push({ name, grams });
    }
    unmatchedIngredients.push(...missing.map((m) => m.name));
    if (ingredients.length === 0) return { item, candidates: d.candidates ?? [], kind: extra.kind };
    const t = deps.now();
    const recipe: Recipe = { id: deps.newId(), name: item.label, ingredients, createdAt: t, updatedAt: t };
    recipes.push(recipe);
    // What has no values is left out of the weight: a recipe is scaled to it, so the rest would grow to fill the gap.
    const counted = ingredientTotal(ingredients);
    const grams = missing.length ? Math.round(item.grams * (counted / (counted + missing.reduce((sum, m) => sum + m.grams, 0)))) : item.grams;
    return { item: { ...item, grams, ref: { kind: 'recipe', recipeId: recipe.id } }, candidates: d.candidates ?? [], ...(missing.length ? { missing } : {}), ...extra };
  });

  // A food is known only once linked; a dish was scaled before its breakdown, so its recipe has the same weight.
  const learned = items.map((s, i) => (s.item.ref?.kind === 'recipe' || stated.has(i) ? s : { ...s, item: learn(s.item, i) }));

  // The unit last, from the final grams: whatever adjusted an amount, one step stays one piece or one plate of it. A
  // weight of one piece that is known (the earlier item repeated, else the product's own) wins over the model's guess
  // when it counted pieces: the amount is then the count times that weight, unless the words stated the amount.
  const productById = new Map<string, Product>();
  for (const s of learned) for (const p of s.products ?? []) productById.set(p.id, p);
  for (const p of products.values()) productById.set(p.id, p);
  for (const { product } of generic.values()) productById.set(product.id, product);
  const withUnits = learned.map((s, i) => {
    const r = recognition.items[i]!;
    const { unit: _, ...item } = s.item;
    const givenPiece = stated.get(i);
    if (givenPiece !== undefined) return { ...s, item: { ...item, unit: { kind: 'piece' as const, grams: givenPiece } } };
    const repeatedUnit = r.repeats !== undefined ? before[r.repeats - 1]?.item.unit : undefined;
    const ref = item.ref;
    const known = repeatedUnit?.kind === 'piece' ? repeatedUnit.grams : ref?.kind === 'food' ? productById.get(ref.foodId)?.pieceGrams : undefined;
    const fits = known !== undefined && known > 0 && item.grams > 0 && holds(i, known, item);
    if (fits && r.pieces !== undefined && r.pieces > 0) {
      const grams = r.amountFrom === 'stated' ? item.grams : Math.round(r.pieces * known * 10) / 10;
      return { ...s, item: { ...item, grams, unit: { kind: 'piece' as const, grams: known } } };
    }
    // The words counted pieces of what the recipe makes (four of 75 toffees): counted in those, not in its servings.
    if (recipe && i === recipeAt && item.ref?.kind === 'recipe' && r.pieces !== undefined && r.pieces > 0) {
      const serving = recipe.servings !== undefined && recipe.servings > 0 ? recipeServingGrams(recipe) : undefined;
      const usesServing = r.amountFrom !== 'stated' && serving !== undefined && holds(i, serving, item);
      const piece = Math.round((usesServing ? serving : item.grams / r.pieces) * 10) / 10;
      const grams = usesServing ? Math.round(r.pieces * serving * 10) / 10 : item.grams;
      return { ...s, item: { ...item, grams, unit: { kind: 'piece' as const, grams: piece } } };
    }
    if (recipe && i === recipeAt && recipe.servings !== undefined && recipe.servings > 0 && item.ref?.kind === 'recipe') {
      const one = recipeServingGrams(recipe);
      if (!recipe.inPieces) return { ...s, item: { ...item, unit: { kind: 'portion' as const, grams: one } } };
      // One piece from a link alone was rounded to whole grams on the way here; it weighs what the recipe says.
      const grams = r.amountFrom === 'stated' && Math.abs(item.grams - one) <= 0.5 ? one : item.grams;
      return { ...s, item: { ...item, grams, unit: { kind: 'piece' as const, grams: one } } };
    }
    const serving = ref?.kind === 'food' ? productById.get(ref.foodId)?.servingAmount : undefined;
    const unit = unitFor(item.grams, r, fits || repeatedUnit?.kind === 'portion' ? repeatedUnit : undefined, serving);
    return { ...s, item: unit ? { ...item, unit } : item };
  });

  // One package at most had its label read.
  const gap: LabelGap | undefined = !read ? undefined : !read.label ? 'failed' : labelPer100(read.label) ? undefined : read.label.ingredients ? 'ingredients' : 'noValues';
  const told = gap ? withUnits.map((s) => (s.pack ? { ...s, labelGap: gap } : s)) : withUnits;

  return { items: told, ...(recognition.title && withUnits.length > 1 ? { title: recognition.title } : {}), recipes, foods, unmatchedIngredients, calls, modelId: recognition.modelId };
}

/** A failed or unusable estimate is asked once more. */
const ESTIMATE_TRIES = 2;

/**
 * Names still without a food get the model's own estimate, in one call for the meal, so an item never counts as nothing
 * when a food is merely missing from the database. The estimate becomes a food of its own, kept with the user's data,
 * and stays first among candidates the user can switch to. A call that fails, or leaves names without energy, is made
 * again for those. Without an estimator, or when that fails too, the names stay for the user to choose.
 */
async function estimateMissing(deps: ResolveDeps, links: ReadonlyMap<string, Link>, locale: Locale, calls: ModelCall[], skip: ReadonlySet<string> = new Set()): Promise<{ links: ReadonlyMap<string, Link>; foods: Food[] }> {
  let missing = [...links].filter(([name, l]) => !l.foodId && !skip.has(name)).map(([name]) => name);
  if (!deps.estimator || !missing.length) return { links, foods: [] };
  const out = new Map(links);
  const foods: Food[] = [];
  for (let attempt = 0; attempt < ESTIMATE_TRIES && missing.length; attempt++) {
    try {
      const r = await deps.estimator.estimate({ names: missing, locale });
      calls.push({ purpose: 'estimate', modelId: r.modelId, usage: r.usage });
      missing = missing.filter((name, i) => {
        const per100g = r.per100g[i];
        if (!per100g || !(per100g.ENERC_KCAL! >= 0)) return true;
        const food = estimatedFood(`estimate:${deps.newId()}`, name, locale, per100g);
        foods.push(food);
        out.set(name, { foodId: food.id, candidates: [{ food, score: 1 }, ...links.get(name)!.candidates].slice(0, CANDIDATES) });
        return false;
      });
    } catch {
      // asked again, or left for the user
    }
  }
  return { links: out, foods };
}

/** A model's estimate as a food. Energy in kJ follows from kcal, and sodium from salt, where the model gave only one. */
export function estimatedFood(id: string, name: string, locale: Locale, per100g: NutrientVector): Food {
  const n: Record<string, number> = { ...(per100g as Record<string, number>) };
  if (n.ENERC_KCAL !== undefined && n.ENERC_KJ === undefined) n.ENERC_KJ = Math.round(n.ENERC_KCAL * 4.184 * 10) / 10;
  if (n.NACL !== undefined && n.NA === undefined) n.NA = Math.round(n.NACL * 400 * 10) / 10;
  return { id, source: 'estimate', names: { [locale]: name }, per100g: n as NutrientVector };
}
