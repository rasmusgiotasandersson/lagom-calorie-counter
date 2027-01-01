/**
 * The swappable interfaces (spec: Architecture). Implementations live outside core: provider adapters, the
 * on-device food database, a model-backed recipe decomposer. Core logic depends only on these shapes.
 */

import type { BreadKind } from './bread';
import type { Food, Locale, MealItem, Recipe } from './model';
import type { LabelReading, PackageReading, Product } from './products';
import type { NutrientVector } from './nutrients';
import type { ActivityFields } from './profile';

export type AmountFrom = 'photo' | 'words' | 'stated';

/** One item the vision model sees in a photo. */
/** What food is served in, as measured from the photo. */
export interface ServingDish {
  readonly widthCm: number;
  /** 0 when its sides hold nothing in: a plate, a board. */
  readonly depthCm: number;
  /** 1 is level with the rim. */
  readonly fullness: number;
  readonly gramsPerMl: number;
  /** Of added foods: the positions in the request's `others` of those that are in it. */
  readonly others?: readonly number[];
}

export interface RecognizedItem {
  /** In the requested locale. */
  readonly name: string;
  readonly grams: number;
  /** 0..1 */
  readonly confidence: number;
  /** Primitive foods are looked up directly; composite dishes go through recipe decomposition. */
  readonly kind: 'primitive' | 'composite';
  /**
   * How the weight came about, whatever the input: judged from a photo, judged from words (pieces, a cup, a typical
   * portion: the model chose the weight), or stated (the words give the weight or volume itself). Absent means photo.
   */
  readonly amountFrom?: AmountFrom;
  /** Set when it is a packaged product, which is looked up rather than estimated. */
  readonly pack?: PackageReading;
  /** How many separate pieces the amount is, for food that is counted (biscuits, slices, eggs, packages); absent when it is not counted that way. */
  readonly pieces?: number;
  /** The lowest and highest `grams` could plausibly be, by what the model saw and read. */
  readonly range?: { readonly low: number; readonly high: number };
  /** A factory-made product whose every piece weighs the same, so a known piece weight holds for it. */
  readonly standard?: boolean;
  /** What one ordinary helping weighs, for food not counted in pieces: the producer's serving, else a usual one. */
  readonly portion?: number;
  /** The user's words refer back to this earlier item ("en till skorpa"): its number in the request's `earlier`, from 1. */
  readonly repeats?: number;
  /** With `repeats`: what the item would be called without the person's list, used when the list's item turns out to be another bread. */
  readonly ownName?: string;
  /** Of bread: its kind as the words or the photo give it. */
  readonly bread?: BreadKind;
  /** The position in `dishes` of what it is served in. */
  readonly dish?: number;
  /** Nutrition values the user gave for it. They are logged as they stand, in place of any database food or estimate. */
  readonly stated?: StatedNutrition;
}

/** Values the user typed, pasted or showed: for one piece or serving, for all that was eaten, or per 100 g. */
export interface StatedNutrition {
  readonly per: 'portion' | 'total' | '100g';
  readonly nutrients: NutrientVector;
  /** The ingredient list shown with them. */
  readonly ingredients?: string;
}

/** Something logged before, with its dish when it is one, so that a repeat is a copy rather than a new guess. */
export interface EarlierItem {
  readonly item: MealItem;
  readonly recipe?: Recipe;
}

/**
 * The user's recent meals, newest first, which their words may refer back to. Times are local and in words the model
 * need not work out ("today 08:05", "yesterday 12:00", "Wednesday 25 November 12:00"): given dates, it took today's
 * lunch for yesterday's (2026-11-27).
 */
export interface Earlier {
  readonly now: string;
  /** `text` is the person's own words for the meal, when they wrote any. At most 20 meals, so that letters never reach U. */
  readonly meals: readonly { readonly when: string; readonly text?: string; readonly items: readonly EarlierItem[] }[];
  /** What the person has logged often over the last weeks, most often first: what their words and photos usually mean. */
  readonly usual?: readonly UsualItem[];
  /** Dishes the person has made before, from their saved recipes: each an item pointing at its recipe, its amount the recipe's total weight. */
  readonly saved?: readonly EarlierItem[];
}

/** An item the person logs often. `item` is its latest instance, with the grams they typically have. */
export interface UsualItem extends EarlierItem {
  /** In how many meals it was logged. */
  readonly count: number;
  /** The person's own words for meals it was in, newest first, at most three. */
  readonly words: readonly string[];
}

/** Earlier items in the order they are numbered for the model: the recent meals' items, then the usual ones, then the saved dishes. */
export const earlierItems = (earlier: Earlier | undefined): readonly EarlierItem[] => [...(earlier?.meals.flatMap((m) => m.items) ?? []), ...(earlier?.usual ?? []), ...(earlier?.saved ?? [])];

/**
 * What the model calls an earlier item: the meal's letter and the item's place in it, "B2"; usual items "U1", "U2"
 * and so on; saved dishes "R1", "R2" and so on. Short labels tied to the meal, since with one running count it pointed at the wrong item (2026-11-27).
 * Up to 20 meals, so that no letter reaches U.
 */
export const earlierLabels = (earlier: Earlier | undefined): readonly string[] => [
  ...(earlier?.meals.flatMap((m, i) => m.items.map((_, k) => `${String.fromCharCode(65 + i)}${k + 1}`)) ?? []),
  ...(earlier?.usual ?? []).map((_, i) => `U${i + 1}`),
  ...(earlier?.saved ?? []).map((_, i) => `R${i + 1}`),
];

export interface TokenUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** When the provider reports it. */
  readonly costUsd?: number;
  /** What the call took and returned, to look into a slow or wrong answer: milliseconds from request to answer. */
  readonly ms?: number;
  /** The provider's id for the call (OpenRouter's generation id), to find it on the provider's activity page. */
  readonly callId?: string;
  /** The model's answer as it came, before it was read. */
  readonly output?: string;
}

export interface ImageInput {
  readonly base64: string;
  readonly mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

export interface RecognitionRequest {
  readonly image: ImageInput;
  readonly locale: Locale;
  /** What the user wrote about the photo, e.g. the dish's name. Authoritative about what the food is. */
  readonly note?: string;
  /** List bread, what is spread on it and each topping as items of their own, so that each can be matched to what the person usually has. */
  readonly separate?: boolean;
  /** Also read the packages in the photo. Off in the benchmark, whose photos have none. */
  readonly packages?: boolean;
  /** More photos of the same meal or package. */
  readonly more?: readonly ImageInput[];
  /** Recently and frequently logged item names, passed as hints the photo overrides (spec: Context hints). */
  readonly hints: readonly string[];
  /** What a note may refer back to (recent meals, only with a note) and what the person usually has (also for a photo alone). */
  readonly earlier?: Earlier;
  /** The title of the recipe the meal's dish was made from: the dish is listed as one composite item with exactly this name. */
  readonly recipeTitle?: string;
  /** Also say whether the photos or words hold a recipe to cook from. */
  readonly findRecipe?: boolean;
}

/** A recipe to cook from, among what was given: it is read before the meal is estimated from it. */
export interface RecipeFound {
  /** The pictures that show it, by position from 0. */
  readonly pictures: readonly number[];
  readonly inText: boolean;
  /** What the words say besides the recipe, such as how much was eaten; "" when nothing. */
  readonly words: string;
}

export interface RecognitionResult {
  /** With `separate` and a note: the words point back to something eaten before, which only the earlier meals tell. */
  readonly refersBack?: boolean;
  readonly items: readonly RecognizedItem[];
  readonly dishes?: readonly ServingDish[];
  /** What the meal as a whole is called; absent for a single item. */
  readonly title?: string;
  /** Only when asked for (`findRecipe`) and there is one. */
  readonly recipeFound?: RecipeFound;
  readonly modelId: string;
  readonly usage: TokenUsage;
}

export interface VisionModel {
  readonly modelId: string;
  recognize(request: RecognitionRequest): Promise<RecognitionResult>;
}

export interface DecompositionRequest {
  readonly dishName: string;
  readonly grams: number;
  /** What the user wrote about the whole meal; only some of it may concern this dish. */
  readonly note?: string;
  /** The user's own version of this dish, to start from where the note says nothing else. */
  readonly usual?: readonly { readonly name: string; readonly grams: number }[];
  /** The ingredient list printed on the package. */
  readonly printed?: string;
  readonly locale: Locale;
}

export interface DecompositionResult {
  /** Ingredient names in the request locale, matched against the food database afterwards. */
  readonly ingredients: readonly { readonly name: string; readonly grams: number }[];
  readonly modelId: string;
  readonly usage: TokenUsage;
}

export interface RecipeDecomposer {
  decompose(request: DecompositionRequest): Promise<DecompositionResult>;
}

/**
 * Which of the person's usual foods each food seen in a photo is. Asked after the photo has been read without the list:
 * given it, the model saw what was on it (soft bread logged as the usual crispbread, 2026-12-27).
 */
export interface UsualName {
  readonly name: string;
  /** What the person has written for meals it was in; given only when they wrote something this time. */
  readonly words: readonly string[];
  /** When it was last eaten, for one from the recent meals. */
  readonly when?: string;
}

export interface UsualMatcher {
  matchUsual(request: { readonly seen: readonly string[]; readonly usual: readonly UsualName[]; /** What they wrote about this meal. */ readonly said?: string; /** The photo the foods were seen in. */ readonly image?: ImageInput; readonly locale: Locale }): Promise<{
    /** By position of the seen food: an index into `usual`, or none. */
    readonly picks: readonly (number | undefined)[];
    readonly modelId: string;
    readonly usage: TokenUsage;
  }>;
}

/**
 * Whether the person's words for a food say something more than the item of theirs it was taken to be (another maker, a
 * named product, a more exact kind). The words as given decide then, not the habit.
 */
export interface UsualJudge {
  judgeUsual(request: { readonly said: string; readonly pairs: readonly { readonly usual: string }[] }): Promise<{
    /** By position of the pair: the food as the words have it, when they say more than `usual` does. */
    readonly more: readonly (string | undefined)[];
    /** By position: the words point back to something eaten before ("the same as yesterday"), so the person has said it is that. */
    readonly back: readonly boolean[];
    readonly modelId: string;
    readonly usage: TokenUsage;
  }>;
}

/** The kind of bread a name means, for a product or saved dish, which the database has no kind for; {} when not bread. */
export interface BreadClassifier {
  classifyBread(request: { readonly name: string }): Promise<{ readonly bread: BreadKind; readonly modelId: string; readonly usage: TokenUsage }>;
}

/**
 * Chooses, for each name, the food that is the named one, or none: never another food of the same kind. An item marked
 * as a package is a product read off its package, and its options are products: there the same product is wanted, or none.
 */
export interface FoodLinker {
  link(request: {
    /** product: the options are products, either for a package that was read ('package') or for a generic food that no
     * generic food fits ('food'), where any brand of that food will do. */
    readonly items: readonly { readonly name: string; readonly options: readonly string[]; readonly product?: 'package' | 'food' }[];
    readonly locale: Locale;
  }): Promise<{
    /** By position of the item: an index into its options, or, when none is close, a plainer name to look up. */
    readonly picks: readonly { readonly option?: number; readonly plainer?: string }[];
    readonly modelId: string;
    readonly usage: TokenUsage;
  }>;
}

/**
 * A model's estimate of what foods contain, per 100 g, for names no food fits. Asked in the app's definitions: available
 * carbohydrate with fibre apart, energy with fibre at 2 kcal/g (spec: Nutrition model). By position of the name;
 * undefined where it gave nothing usable.
 */
export interface NutrientEstimator {
  estimate(request: { readonly names: readonly string[]; readonly locale: Locale }): Promise<{
    readonly per100g: readonly (NutrientVector | undefined)[];
    readonly modelId: string;
    readonly usage: TokenUsage;
  }>;
}

/**
 * A model's guess at one helping of a packaged product, in the product's own unit (g or ml), for a product whose
 * package states no serving: a tablespoon of barbecue sauce, a can of cola, a few biscuits. Undefined when it gave
 * nothing usable.
 */
export interface PortionEstimator {
  estimatePortion(request: {
    readonly name: string;
    readonly basis: 'g' | 'ml';
    readonly kcalPer100?: number;
    readonly packageAmount?: number;
    readonly locale: Locale;
  }): Promise<{ readonly amount: number | undefined; readonly modelId: string; readonly usage: TokenUsage }>;
}

/** A food the user chose for a name, or that was estimated for it: the next time the name comes, it is the same food. */
export interface LinkChoice {
  readonly label: string;
  readonly foodId: string;
}

export interface FoodMatch {
  readonly food: Food;
  /** 0..1, higher is better. */
  readonly score: number;
}

export interface FoodDatabase {
  /**
   * Match a name in `locale` against food names in that locale: up to `limit` from the primary source, then up to a
   * third as many from a gap-filling source (USDA), so the primary source's results do not depend on the other's.
   */
  search(query: string, locale: Locale, limit: number): Promise<readonly FoodMatch[]>;
  get(id: string): Promise<Food | undefined>;
  getMany(ids: readonly string[]): Promise<ReadonlyMap<string, Food>>;
}

/**
 * A recipe as a model read it, from a page's text or from screenshots (spec: Core user flow, recipe from a link). The
 * ingredients are for the whole recipe, in grams, in the state they have in the finished dish (cooked rice, not dry
 * rice and water), the convention a dish's breakdown follows, so that their weight is the finished dish's weight and
 * cooking loss never distorts the nutrients.
 */
export interface RecipeReading {
  /** In the user's language; the dish is listed under exactly this name. */
  readonly title: string;
  /** How many servings the recipe makes, when it says so. */
  readonly servings?: number;
  readonly ingredients: readonly { readonly name: string; readonly grams: number }[];
  /** The servings are pieces (75 toffees), so one is counted as a piece. */
  readonly inPieces?: boolean;
  /** A finished product sold by the serving (a restaurant's burger), not something cooked: eaten by the whole, so a photo does not set its amount. */
  readonly readyMade?: boolean;
  /** The reader's estimate of what one serving weighs, for when there are no ingredients to add up. */
  readonly servingGrams?: number;
  /** Values the page or screenshot gives for it. */
  readonly nutrition?: StatedNutrition;
}

/** What a reader is given: text taken from a page, or screenshots of the recipe, or both. */
export interface RecipeReadRequest {
  readonly text?: string;
  readonly images?: readonly ImageInput[];
  readonly locale: Locale;
  /** The one product to read the values of, when the text is rows of a maker's table of many. */
  readonly product?: string;
  /** What the page's links are called, so that the reader can say which leads to the maker's nutrition values. */
  readonly links?: readonly string[];
}

export interface RecipeReadResult {
  /** Absent when there is no recipe in what was given. */
  readonly recipe?: RecipeReading;
  /** Which of the pictures show that recipe, by position from 0; the others (a plate, say) do not. */
  readonly recipeImages?: readonly number[];
  /** For a finished product shown without values: which of the links, by position from 0, leads to them. */
  readonly valuesLink?: number;
  readonly modelId: string;
  readonly usage: TokenUsage;
}

export interface ProductSearchResult {
  /** The maker's values for exactly that product, when the web search showed them. */
  readonly found?: { readonly nutrition: StatedNutrition; readonly servingGrams?: number };
  readonly modelId: string;
  readonly usage: TokenUsage;
}

/** Looks a bought product's values up on the web (spec: a product searched for). */
export interface ProductSearcher {
  searchProduct(request: { readonly name: string; readonly locale: Locale }): Promise<ProductSearchResult>;
}

export interface RecipeReader {
  readRecipe(request: RecipeReadRequest): Promise<RecipeReadResult>;
}

/** Filling gaps: what the user remembers eating, in their own words and units, with optional photos. */
export interface RecallRequest {
  readonly text: string;
  readonly images: readonly ImageInput[];
  readonly locale: Locale;
  readonly hints: readonly string[];
  readonly earlier?: Earlier;
  /** The title of the recipe the meal's dish was made from: the dish is listed as one composite item with exactly this name. */
  readonly recipeTitle?: string;
  /** What the whole recipe weighs and serves, so that "a quarter of it" is an amount. Words only: with a photo, the number pulls the plate's weight. */
  readonly recipeWhole?: { readonly grams: number; readonly servings?: number };
  /** Also say whether the photos or words hold a recipe to cook from. */
  readonly findRecipe?: boolean;
}

export interface RecallModel {
  recall(request: RecallRequest): Promise<RecognitionResult>;
}

/** A database of packaged goods. */
export interface ProductSource {
  search(reading: PackageReading, locale: Locale): Promise<readonly Product[]>;
  byBarcode(barcode: string, locale: Locale): Promise<Product | undefined>;
}

export interface LabelResult {
  readonly label: LabelReading;
  readonly modelId: string;
  readonly usage: TokenUsage;
}

/** Reads photos of one package: its front, nutrition table, ingredient list, barcode, or any of them. */
export interface LabelReader {
  readLabel(request: { readonly images: readonly ImageInput[]; readonly locale: Locale }): Promise<LabelResult>;
}

/** Foods added to a meal by hand or scanned, whose amounts the model is asked for, all in one judgement. */
export interface AmountRequest {
  /** `known`, for a product: one helping as already known. */
  readonly foods: readonly { readonly name: string; readonly known?: number }[];
  /** The meal's photos, when they are still kept. */
  readonly images: readonly ImageInput[];
  /** What the person wrote about the meal. */
  readonly note?: string;
  /** The meal's other foods. Unless `set` by the person, their weights may be judged again with the added ones. */
  readonly others: readonly { readonly name: string; readonly grams: number; readonly set?: boolean }[];
  /** For an ingredient added to a dish: that dish. */
  readonly dish?: { readonly name: string; readonly grams: number };
  readonly locale: Locale;
}

export interface AmountEstimate {
  /** The model's raw estimate; absent when it gave nothing usable. */
  readonly grams?: number;
  /** The words state the amount, or it is the fixed size of a standardized product: no correction applies to it. */
  readonly stated: boolean;
  /** How many pieces that is, for food that is counted. */
  readonly pieces?: number;
  /** Else what one ordinary helping of it weighs. */
  readonly portion?: number;
  /** The position in `others` of the same food under a vaguer name, whose place it takes. */
  readonly replaces?: number;
  /** The position in `dishes` of what it is served in. */
  readonly dish?: number;
}

export interface AmountResult {
  /** In the order of the foods asked about. */
  readonly foods: readonly AmountEstimate[];
  /** New raw estimates for others, by position. */
  readonly others: readonly { readonly index: number; readonly grams: number }[];
  readonly dishes?: readonly ServingDish[];
  readonly modelId: string;
  readonly usage: TokenUsage;
}

export interface AmountEstimator {
  estimateAmounts(request: AmountRequest): Promise<AmountResult>;
}

export interface LeftoversRequest {
  readonly image: ImageInput;
  readonly locale: Locale;
  /** What was served, as the user confirmed it. The order identifies the items. */
  readonly names: readonly string[];
}

export interface LeftoversResult {
  /** Weight of each item still there, in the order of the request; the model's raw estimate. */
  readonly grams: readonly number[];
  readonly modelId: string;
  readonly usage: TokenUsage;
}

export interface LeftoversEstimator {
  estimateLeftovers(request: LeftoversRequest): Promise<LeftoversResult>;
}

export interface ActivityResult {
  readonly activity: ActivityFields;
  readonly modelId: string;
  readonly usage: TokenUsage;
}

export interface ActivityReader {
  readActivity(request: { readonly text: string; readonly locale: Locale }): Promise<ActivityResult>;
}
