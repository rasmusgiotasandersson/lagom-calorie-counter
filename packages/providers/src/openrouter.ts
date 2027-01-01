/**
 * OpenRouter adapter for core's VisionModel and RecipeDecomposer. One key reaches many providers' models, and
 * OpenRouter reports the cost of each call, which feeds the usage ledger.
 *
 * In the app this runs in BYOK mode with the user's key; the hosted proxy will later call the same code server-side.
 */

import type { BreadKind,
  Earlier,
  ActivityFields,
  ActivityReader,
  ActivityResult,
  DecompositionRequest,
  DecompositionResult,
  FoodLinker, UsualJudge, UsualMatcher, BreadClassifier,
  ImageInput,
  Intensity,
  LabelReader,
  LabelReading,
  LabelResult,
  LeftoversEstimator,
  AmountEstimator,
  AmountRequest,
  AmountResult, AmountEstimate,
  LeftoversRequest,
  LeftoversResult,
  NutrientEstimator,
  PortionEstimator,
  Locale,
  NutrientVector,
  PackageReading,
  RecallModel,
  RecallRequest,
  RecipeDecomposer,
  ProductSearcher,
  ProductSearchResult,
  RecipeReadRequest,
  RecipeReader,
  RecipeReadResult,
  RecipeFound,
  RecipeReading,
  RecognitionRequest,
  RecognitionResult,
  RecognizedItem,
  ServingDish,
  StatedNutrition,
  TokenUsage,
  VisionModel,
  ReviewMeasure,
  WeekAdvice,
  WeekReviewer,
} from '@scc/core';
import { availableFromTotal, earlierLabels, normalizeBarcode } from '@scc/core';
import {
  WEEK_REVIEW_SCHEMA,
  weekReviewSystemPrompt,
  weekReviewUserText,
  ACTIVITY_SCHEMA,
  DECOMPOSITION_SCHEMA,
  ESTIMATE_NUTRIENTS,
  ESTIMATE_SCHEMA,
  ESTIMATE_SYSTEM_PROMPT,
  PORTION_SCHEMA,
  PORTION_SYSTEM_PROMPT,
  LINK_SCHEMA,
  LINK_SYSTEM_PROMPT,
  linkUserText,
  amountSchema,
  amountSystemPrompt,
  amountUserText,
  LEFTOVERS_SCHEMA,
  LEFTOVERS_SYSTEM_PROMPT,
  LABEL_SCHEMA,
  LABEL_SYSTEM_PROMPT,
  RECIPE_SCHEMA,
  SEARCH_SCHEMA,
  SEARCH_SYSTEM_PROMPT,
  searchUserText,
  FIND_RECIPE_RULE,
  RECOGNITION_SCHEMA,
  recipeReaderSystemPrompt,
  recipeReaderUserText,
  activitySystemPrompt,
  decompositionSystemPrompt,
  decompositionUserText,
  hasEarlier,
  itemSchema,
  BREAD_SCHEMA,
  BREAD_SYSTEM_PROMPT,
  JUDGE_USUAL_SCHEMA,
  JUDGE_USUAL_SYSTEM_PROMPT,
  judgeUsualUserText,
  MATCH_USUAL_SCHEMA,
  MATCH_USUAL_SYSTEM_PROMPT,
  matchUsualUserText,
  leftoversUserText,
  recallSystemPrompt,
  recallUserText,
  recognitionSystemPrompt,
  recognitionUserText,
} from './prompts';

export interface OpenRouterOptions {
  readonly apiKey: string;
  readonly modelId: string;
  readonly baseUrl?: string;
  /** Injected for tests. */
  readonly fetch?: typeof fetch;
  /** Sampling temperature; low by default, since consistency matters more than variety. */
  readonly temperature?: number;
  readonly timeoutMs?: number;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly body?: string,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

interface ChatResponse {
  id?: string;
  model?: string;
  choices?: { message?: { content?: string | null; annotations?: { url_citation?: { url?: string; content?: string } }[] } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
}

const imagePart = (image: ImageInput) => ({ type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.base64}` } });
/** Each picture numbered, or the model judges them all by the first one (a plate before a screenshot read as no recipe). */
const numberedParts = (images: readonly ImageInput[]) => images.flatMap((image, i) => [{ type: 'text', text: `Picture ${i + 1}:` }, imagePart(image)]);

/** The recipe the answer says is there; only pictures that were sent count, and words only if a recipe was found. */
export function parseRecipeFound(json: unknown, pictures: number): RecipeFound | undefined {
  const r = isObj(json) && isObj(json.recipe) ? json.recipe : undefined;
  if (!r) return undefined;
  const shown = (Array.isArray(r.pictures) ? r.pictures : []).flatMap((n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= pictures ? [n - 1] : []));
  const inText = r.inText === true;
  return shown.length || inText ? { pictures: shown, inText, words: str(r.eaten) ?? '' } : undefined;
}

export class OpenRouterModel implements VisionModel, RecipeDecomposer, RecipeReader, RecallModel, LeftoversEstimator, AmountEstimator, ActivityReader, LabelReader, FoodLinker, UsualJudge, UsualMatcher, BreadClassifier, NutrientEstimator, ProductSearcher, PortionEstimator, WeekReviewer {
  readonly modelId: string;
  private readonly opts: OpenRouterOptions;

  constructor(opts: OpenRouterOptions) {
    this.opts = opts;
    this.modelId = opts.modelId;
  }

  async recognize(request: RecognitionRequest): Promise<RecognitionResult> {
    const { image, locale, hints } = request;
    const note = request.note?.trim() || undefined;
    // Labels are read against the whole of it, so that a repeat's number is the one the resolution counts.
    const earlier = hasEarlier(request.earlier, note !== undefined) ? request.earlier : undefined;
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: [recognitionSystemPrompt(locale, note !== undefined, request.packages, request.separate), ...(request.findRecipe ? [FIND_RECIPE_RULE] : [])].join('\n') },
        {
          role: 'user',
          content: [
            { type: 'text', text: recognitionUserText(hints, note, earlier, request.recipeTitle) },
            ...(request.findRecipe && request.more?.length ? numberedParts([image, ...request.more]) : [image, ...(request.more ?? [])].map(imagePart)),
          ],
        },
      ],
      note || request.packages || earlier || request.findRecipe ? itemSchema(note ? 'noted_food_recognition' : 'food_recognition', { dishes: true, amountFrom: note !== undefined, packages: request.packages === true, repeats: earlier !== undefined, findRecipe: request.findRecipe === true, refersBack: request.separate === true && note !== undefined }) : RECOGNITION_SCHEMA,
    );
    const recipeFound = request.findRecipe ? parseRecipeFound(json, 1 + (request.more?.length ?? 0)) : undefined;
    const refersBack = isObj(json) && json.refersBack === true;
    return { items: parseRecognition(json, earlier), ...parseDishes(json), ...(refersBack ? { refersBack } : {}), ...parseMealName(json), ...(recipeFound ? { recipeFound } : {}), modelId, usage };
  }

  async decompose(request: DecompositionRequest): Promise<DecompositionResult> {
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: decompositionSystemPrompt(request.locale) },
        { role: 'user', content: decompositionUserText(request) },
      ],
      DECOMPOSITION_SCHEMA,
    );
    return { ingredients: parseDecomposition(json), modelId, usage };
  }

  async searchProduct(request: { readonly name: string; readonly locale: Locale }): Promise<ProductSearchResult> {
    const { json, sources, modelId, usage } = await this.chat(
      [
        { role: 'system', content: SEARCH_SYSTEM_PROMPT },
        { role: 'user', content: searchUserText(request.name, request.locale) },
      ],
      SEARCH_SCHEMA,
      { plugins: [SEARCH_PLUGIN] },
    );
    const found = parseSearch(json, sources);
    return { ...(found ? { found } : {}), modelId, usage };
  }

  async readRecipe(request: RecipeReadRequest): Promise<RecipeReadResult> {
    const images = request.images ?? [];
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: recipeReaderSystemPrompt(request.locale) },
        { role: 'user', content: [{ type: 'text', text: recipeReaderUserText(request.text, request.links, request.product) }, ...numberedParts(images)] },
      ],
      RECIPE_SCHEMA,
    );
    const recipe = parseRecipeReading(json);
    const shown = isObj(json) && Array.isArray(json.recipeImages) ? json.recipeImages : [];
    const recipeImages = shown.flatMap((n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= images.length ? [n - 1] : []));
    const link = isObj(json) ? json.valuesLink : undefined;
    const valuesLink = typeof link === 'number' && Number.isInteger(link) && link >= 1 && link <= (request.links?.length ?? 0) ? link - 1 : undefined;
    return { ...(recipe ? { recipe, recipeImages, ...(valuesLink !== undefined ? { valuesLink } : {}) } : {}), modelId, usage };
  }

  async link(request: Parameters<FoodLinker['link']>[0]): ReturnType<FoodLinker['link']> {
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: LINK_SYSTEM_PROMPT },
        { role: 'user', content: linkUserText(request.items) },
      ],
      LINK_SCHEMA,
    );
    return { picks: parseLinks(json, request.items.map((i) => i.options.length)), modelId, usage };
  }

  async classifyBread(request: { readonly name: string }): ReturnType<BreadClassifier['classifyBread']> {
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: BREAD_SYSTEM_PROMPT },
        { role: 'user', content: request.name },
      ],
      BREAD_SCHEMA,
    );
    return { bread: isObj(json) && json.bread === true ? (parseBread(json) ?? {}) : {}, modelId, usage };
  }

  async judgeUsual(request: Parameters<UsualJudge['judgeUsual']>[0]): ReturnType<UsualJudge['judgeUsual']> {
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: JUDGE_USUAL_SYSTEM_PROMPT },
        { role: 'user', content: judgeUsualUserText(request.said, request.pairs) },
      ],
      JUDGE_USUAL_SCHEMA,
    );
    const checks = isObj(json) && Array.isArray(json.checks) ? json.checks.filter(isObj) : [];
    const more = request.pairs.map((_, i) => {
      const said = checks.find((c) => c.number === i + 1)?.said;
      return typeof said === 'string' && said.trim() ? said.trim() : undefined;
    });
    const back = request.pairs.map((_, i) => checks.find((c) => c.number === i + 1)?.back === true);
    return { more, back, modelId, usage };
  }

  async matchUsual(request: Parameters<UsualMatcher['matchUsual']>[0]): ReturnType<UsualMatcher['matchUsual']> {
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: MATCH_USUAL_SYSTEM_PROMPT },
        {
          role: 'user',
          content: [...(request.image ? [imagePart(request.image)] : []), { type: 'text', text: matchUsualUserText(request.seen, request.usual, request.said) }],
        },
      ],
      MATCH_USUAL_SCHEMA,
    );
    return { picks: parseMatches(json, request.seen.length, request.usual.length), modelId, usage };
  }

  async estimate(request: Parameters<NutrientEstimator['estimate']>[0]): ReturnType<NutrientEstimator['estimate']> {
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: ESTIMATE_SYSTEM_PROMPT },
        { role: 'user', content: request.names.map((n, i) => `${i + 1}. ${n}`).join('\n') },
      ],
      ESTIMATE_SCHEMA,
    );
    return { per100g: parseEstimates(json, request.names.length), modelId, usage };
  }

  async estimatePortion(request: Parameters<PortionEstimator['estimatePortion']>[0]): ReturnType<PortionEstimator['estimatePortion']> {
    const unit = request.basis === 'ml' ? 'millilitres' : 'grams';
    const facts = [`Product: ${request.name}`, `Unit: ${unit}`, request.kcalPer100 !== undefined ? `Energy: ${request.kcalPer100} kcal per 100 ${request.basis}` : '', request.packageAmount !== undefined ? `Package: ${request.packageAmount} ${request.basis}` : ''];
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: PORTION_SYSTEM_PROMPT },
        { role: 'user', content: facts.filter(Boolean).join('\n') },
      ],
      PORTION_SCHEMA,
    );
    return { amount: parsePortion(json), modelId, usage };
  }

  async recall(request: RecallRequest): Promise<RecognitionResult> {
    const earlier = hasEarlier(request.earlier, request.text.trim() !== '') ? request.earlier : undefined;
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: [recallSystemPrompt(request.locale, request.images.length > 0), ...(request.findRecipe ? [FIND_RECIPE_RULE] : [])].join('\n') },
        { role: 'user', content: [{ type: 'text', text: recallUserText(request.text, request.hints, earlier, request.recipeTitle, request.recipeWhole, request.images.length) }, ...(request.findRecipe && request.images.length > 1 ? numberedParts(request.images) : request.images.map(imagePart))] },
      ],
      itemSchema('food_recall', { dishes: request.images.length > 0, amountFrom: true, packages: true, repeats: earlier !== undefined, findRecipe: request.findRecipe === true }),
    );
    // Without photos no weight can come from one, whatever the model says: it judged it from the words.
    const items = parseRecognition(json, earlier).map((i): RecognizedItem => {
      const from = i.amountFrom === 'photo' && !request.images.length ? 'words' : (i.amountFrom ?? 'words');
      return { ...(request.images.length ? i : withStatedSize(i, request.text)), amountFrom: from };
    });
    const recipeFound = request.findRecipe ? parseRecipeFound(json, request.images.length) : undefined;
    return { items, ...(request.images.length ? parseDishes(json) : {}), ...parseMealName(json), ...(recipeFound ? { recipeFound } : {}), modelId, usage };
  }

  async readLabel(request: { readonly images: readonly ImageInput[]; readonly locale: Locale }): Promise<LabelResult> {
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: LABEL_SYSTEM_PROMPT },
        { role: 'user', content: [{ type: 'text', text: 'Read this package.' }, ...request.images.map(imagePart)] },
      ],
      LABEL_SCHEMA,
    );
    return { label: parseLabel(json), modelId, usage };
  }

  async estimateAmounts(request: AmountRequest): Promise<AmountResult> {
    const dishes = request.images.length > 0 && !request.dish;
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: amountSystemPrompt(dishes) },
        { role: 'user', content: [{ type: 'text', text: amountUserText(request) }, ...request.images.map(imagePart)] },
      ],
      amountSchema(dishes),
    );
    return { ...parseAmounts(json, request.foods.length, request.others), modelId, usage };
  }

  async estimateLeftovers(request: LeftoversRequest): Promise<LeftoversResult> {
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: LEFTOVERS_SYSTEM_PROMPT },
        { role: 'user', content: [{ type: 'text', text: leftoversUserText(request.names) }, imagePart(request.image)] },
      ],
      LEFTOVERS_SCHEMA,
    );
    return { grams: parseLeftovers(json, request.names.length), modelId, usage };
  }

  async reviewWeek(request: Parameters<WeekReviewer['reviewWeek']>[0]): ReturnType<WeekReviewer['reviewWeek']> {
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: weekReviewSystemPrompt(request.locale) },
        { role: 'user', content: weekReviewUserText(request.summary, request.sex, request.ageYears) },
      ],
      WEEK_REVIEW_SCHEMA,
    );
    return { advice: parseWeekAdvice(json, request.summary.measures.map((m) => m.id)), modelId, usage };
  }

  async readActivity(request: { readonly text: string; readonly locale: Locale }): Promise<ActivityResult> {
    const { json, modelId, usage } = await this.chat(
      [
        { role: 'system', content: activitySystemPrompt(request.locale) },
        { role: 'user', content: request.text },
      ],
      ACTIVITY_SCHEMA,
    );
    return { activity: parseActivity(json), modelId, usage };
  }

  private async chat(messages: unknown[], schema: { name: string; strict: boolean; schema: object }, extra: object = {}) {
    const doFetch = this.opts.fetch ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.opts.timeoutMs ?? 60_000);
    const started = Date.now();
    let res: Response;
    try {
      res = await doFetch(`${this.opts.baseUrl ?? 'https://openrouter.ai/api/v1'}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.opts.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.opts.modelId,
          messages,
          temperature: this.opts.temperature ?? 0,
          response_format: { type: 'json_schema', json_schema: schema },
          usage: { include: true },
          ...extra,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    const text = await res.text();
    if (!res.ok) throw new ProviderError(`OpenRouter ${res.status}`, res.status, text);
    let body: ChatResponse;
    try {
      body = JSON.parse(text) as ChatResponse;
    } catch {
      throw new ProviderError('OpenRouter returned non-JSON', res.status, text);
    }
    const content = body.choices?.[0]?.message?.content;
    if (!content) throw new ProviderError('OpenRouter returned no content', res.status, text);
    const usage: TokenUsage = {
      inputTokens: body.usage?.prompt_tokens ?? 0,
      outputTokens: body.usage?.completion_tokens ?? 0,
      ...(body.usage?.cost !== undefined ? { costUsd: body.usage.cost } : {}),
      ms: Date.now() - started,
      ...(body.id ? { callId: body.id } : {}),
      output: content,
    };
    const sources = (body.choices?.[0]?.message?.annotations ?? []).flatMap((a) => (a.url_citation?.url ? [{ url: a.url_citation.url, content: a.url_citation.content ?? '' }] : []));
    return { json: parseJsonContent(content), sources, modelId: body.model ?? this.opts.modelId, usage };
  }
}

/** Models without strict schema support sometimes wrap JSON in a code fence or add a sentence; take the object. */
export function parseJsonContent(content: string): unknown {
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  if (start < 0 || end < start) throw new ProviderError('Model output contained no JSON object', undefined, content);
  try {
    return JSON.parse(content.slice(start, end + 1));
  } catch {
    throw new ProviderError('Model output was not valid JSON', undefined, content);
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function parseMealName(json: unknown): { title?: string } {
  const name = isObj(json) && typeof json.mealName === 'string' ? json.mealName.trim() : '';
  return name ? { title: name.slice(0, 80) } : {};
}

/** Validate and clamp; drop items that cannot be used rather than failing the whole photo. */
export function parseRecognition(json: unknown, earlier?: Earlier): RecognizedItem[] {
  if (!isObj(json) || !Array.isArray(json.items)) throw new ProviderError('Recognition output has no items array');
  const labels = earlierLabels(earlier);
  const out: RecognizedItem[] = [];
  const stated = parseStated(json.nutrition);
  for (const [i, it] of json.items.entries()) {
    if (!isObj(it) || typeof it.name !== 'string' || it.name.trim() === '' || !finite(it.grams) || it.grams <= 0) continue;
    out.push({
      name: it.name.trim(),
      grams: it.grams,
      confidence: finite(it.confidence) ? Math.min(1, Math.max(0, it.confidence)) : 0.5,
      kind: it.kind === 'composite' ? 'composite' : 'primitive',
      ...(it.amountFrom === 'photo' || it.amountFrom === 'words' || it.amountFrom === 'stated' ? { amountFrom: it.amountFrom } : {}),
      ...(finite(it.pieces) && it.pieces > 0 ? { pieces: it.pieces } : {}),
      ...(finite(it.gramsLow) && finite(it.gramsHigh) && it.gramsLow > 0 && it.gramsHigh >= it.gramsLow ? { range: { low: it.gramsLow, high: it.gramsHigh } } : {}),
      ...(it.standard === true ? { standard: true } : {}),
      ...(finite(it.portionGrams) && it.portionGrams > 0 && it.portionGrams <= 3000 ? { portion: it.portionGrams } : {}),
      ...repeatOf(it.repeats, labels),
      ...(str(it.ownName) ? { ownName: str(it.ownName)! } : {}),
      ...(parseBread(it) ? { bread: parseBread(it)! } : {}),
      ...dishOf(it.dish),
      ...parsePackage(it),
      ...(stated.has(i + 1) ? { stated: stated.get(i + 1)! } : {}),
    });
  }
  return out;
}

/** The model counts dishes from 1, and says 0 for none. */
const dishOf = (v: unknown): { dish: number } | object => (finite(v) && Number.isInteger(v) && v >= 1 ? { dish: v - 1 } : {});

/** Every entry is kept, since foods point at them by position; one without measures weighs nothing (core/dishes.ts). */
export function parseDishes(json: unknown, others = 0): { dishes: ServingDish[] } | object {
  if (!isObj(json) || !Array.isArray(json.dishes) || !json.dishes.length) return {};
  const number = (v: unknown) => (finite(v) ? v : 0);
  return {
    dishes: json.dishes.map((d: unknown): ServingDish => {
      const o = isObj(d) ? d : {};
      const within = Array.isArray(o.others) ? o.others.filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= others).map((n) => n - 1) : [];
      return { widthCm: number(o.widthCm), depthCm: number(o.depthCm), fullness: number(o.fullness), gramsPerMl: number(o.gramsPerMl), ...(within.length ? { others: within } : {}) };
    }),
  };
}

/** The label the model gave, as the earlier item's number from 1; unknown labels count as none. */
function repeatOf(v: unknown, labels: readonly string[]): { repeats: number } | object {
  const k = typeof v === 'string' ? labels.indexOf(v.trim().toUpperCase()) : -1;
  return k >= 0 ? { repeats: k + 1 } : {};
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/**
 * Asked about words alone, models fill in a package size from memory (tested 2026-11-25: "120 g" for a yoghurt whose
 * size nobody gave), which would outrank the product's real size. A size counts only if its number is in the words.
 */
function withStatedSize(item: RecognizedItem, text: string): RecognizedItem {
  const number = item.pack?.size?.match(/\d+(?:[.,]\d+)?/)?.[0];
  const stated = number && (text.match(/\d+(?:[.,]\d+)?/g) ?? []).some((n) => n.replace(',', '.') === number.replace(',', '.'));
  if (!item.pack?.size || stated) return item;
  const { size: _, ...pack } = item.pack;
  return { ...item, pack };
}

const STATED_IDS = [['kcal', 'ENERC_KCAL'], ['proteinG', 'PROT'], ['fatG', 'FAT'], ['saturatedFatG', 'FASAT'], ['carbohydrateG', 'CHO'], ['sugarsG', 'SUGAR'], ['fibreG', 'FIBT'], ['saltG', 'NACL']] as const;

/** The values the user gave, by item number. An entry without energy is left out: the food is then estimated as usual. */
function parseStated(json: unknown): ReadonlyMap<number, StatedNutrition> {
  const out = new Map<number, StatedNutrition>();
  for (const e of Array.isArray(json) ? json : []) {
    if (!isObj(e) || !finite(e.item)) continue;
    const n: Record<string, number> = {};
    for (const [key, id] of STATED_IDS) {
      const v = e[key];
      if (finite(v) && v >= 0) n[id] = v;
    }
    if (n.ENERC_KCAL === undefined && finite(e.kj) && e.kj >= 0) n.ENERC_KCAL = Math.round(e.kj / 4.184);
    if (n.ENERC_KCAL === undefined) continue;
    out.set(e.item, { per: e.per === '100g' || e.per === 'total' ? e.per : 'portion', nutrients: n as NutrientVector, ...(str(e.ingredients) ? { ingredients: str(e.ingredients)! } : {}) });
  }
  return out;
}

function parsePackage(it: Record<string, unknown>): { pack: PackageReading } | object {
  const product = str(it.packageProduct);
  if (!product) return {};
  const brand = str(it.packageBrand);
  const size = str(it.packageSize);
  const count = finite(it.packageCount) && it.packageCount > 0 ? Math.min(50, it.packageCount) : undefined;
  return { pack: { product, ...(brand ? { brand } : {}), ...(size ? { size } : {}), ...(it.packageShowsLabel === true ? { showsLabel: true } : {}), ...(count !== undefined ? { count } : {}) } };
}

/** A barcode with a wrong check digit was misread and is dropped. */
export function parseLabel(json: unknown): LabelReading {
  if (!isObj(json)) throw new ProviderError('Label output is not an object');
  const n: Record<string, number> = {};
  for (const [key, id] of [['kcal', 'ENERC_KCAL'], ['proteinG', 'PROT'], ['fatG', 'FAT'], ['saturatedFatG', 'FASAT'], ['carbohydrateG', 'CHO'], ['sugarsG', 'SUGAR'], ['fibreG', 'FIBT'], ['saltG', 'NACL']] as const) {
    const v = json[key];
    if (finite(v) && v >= 0) n[id] = v;
  }
  const texts = Object.fromEntries((['product', 'brand', 'size', 'ingredients', 'portion'] as const).flatMap((k) => (str(json[k]) ? [[k, str(json[k])!]] : [])));
  const barcode = str(json.barcode) ? normalizeBarcode(str(json.barcode)!) : undefined;
  const per = json.per === '100ml' || json.per === 'portion' ? json.per : '100g';
  // Alcohol by volume applies per 100 ml; a ml of alcohol weighs 0.789 g.
  if (per === '100ml' && finite(json.alcoholPercent) && json.alcoholPercent > 0) n.ALC = json.alcoholPercent * 0.789;
  // North American labels print sodium rather than salt, and total carbohydrate, fibre included.
  if (n.NACL === undefined && finite(json.sodiumMg) && json.sodiumMg >= 0) n.NACL = (json.sodiumMg * 2.5) / 1000;
  const nutrients = json.nutritionFacts === true ? availableFromTotal(n as NutrientVector) : (n as NutrientVector);
  const abv = finite(json.alcoholPercent) && json.alcoholPercent > 0 && json.alcoholPercent <= 100 ? { alcoholPercent: json.alcoholPercent } : {};
  const piece = finite(json.pieceGrams) && json.pieceGrams > 0 && json.pieceGrams <= 1000 ? { pieceGrams: json.pieceGrams } : {};
  return { ...texts, ...(barcode ? { barcode } : {}), per, nutrients, ...abv, ...piece };
}

export function parseDecomposition(json: unknown): { name: string; grams: number }[] {
  if (!isObj(json) || !Array.isArray(json.ingredients)) throw new ProviderError('Decomposition output has no ingredients array');
  return json.ingredients
    .filter((i): i is { name: string; grams: number } => isObj(i) && typeof i.name === 'string' && i.name.trim() !== '' && finite(i.grams) && i.grams > 0)
    .map((i) => ({ name: i.name.trim(), grams: i.grams }));
}

/** The cheapest search tried that found what there was to find: about a quarter of a cent a search (2026-12-31). */
const SEARCH_PLUGIN = { id: 'web', engine: 'parallel', mode: 'turbo', max_results: 5 };

/** A number as a page may write it: "1034", "1 034", "1,034" or with decimals. */
const written = (n: number, text: string): boolean => {
  const digits = String(Math.round(n));
  const grouped = digits.length > 3 ? `${digits.slice(0, -3)}[\\s.,\\u00a0]?${digits.slice(-3)}` : digits;
  // Nor the end of a longer number: 234 does not stand in "1 234".
  const whole = digits.length === 3 ? '(?<!(?<!\\d)\\d{1,2}[\\s.,\\u00a0])' : '';
  return new RegExp(`${whole}(?<!\\d)${grouped}(?!\\d)`).test(text);
};

/**
 * Values are taken only from the maker's own page, and only when the energy stands in the search result the model
 * names: a figure it recalled or worked out is not the maker's.
 */
export function parseSearch(json: unknown, sources: readonly { readonly url: string; readonly content: string }[]): ProductSearchResult['found'] {
  if (!isObj(json) || json.found !== true || json.makersOwnSite !== true) return undefined;
  // The same page, however it is addressed: the search gave http where the model wrote https, every other time.
  const bare = (u: string) => u.split('#')[0]!.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '').toLowerCase();
  const url = str(json.url);
  const source = url ? sources.filter((s) => bare(s.url) === bare(url)) : [];
  const nutrition = parseStated([{ ...json, item: 1 }]).get(1);
  if (!nutrition) return undefined;
  const shown = [json.kcal, json.kj].filter(finite);
  if (!source.some((s) => shown.some((n) => written(n, s.content)))) return undefined;
  const grams = finite(json.servingGrams) && json.servingGrams > 0 && json.servingGrams <= 3000 ? json.servingGrams : undefined;
  return { nutrition, ...(grams ? { servingGrams: grams } : {}) };
}

/** The recipe the model read; undefined when it found none or nothing usable. Servings are kept only when sensible. */
export function parseRecipeReading(json: unknown): RecipeReading | undefined {
  if (!isObj(json) || json.found !== true || !Array.isArray(json.ingredients)) return undefined;
  const title = str(json.title);
  const ingredients = json.ingredients.flatMap((i: unknown) => (isObj(i) && str(i.name) && finite(i.grams) && i.grams > 0 ? [{ name: str(i.name)!, grams: i.grams }] : []));
  const nutrition = parseStated(json.nutrition).get(1);
  if (!title || (!ingredients.length && !nutrition)) return undefined;
  return {
    title,
    ...(finite(json.servings) && json.servings > 0 ? { servings: Math.min(1000, json.servings), ...(json.servingsArePieces === true ? { inPieces: true } : {}) } : {}),
    ingredients,
    ...(json.readyMade === true ? { readyMade: true } : {}),
    ...(finite(json.servingGrams) && json.servingGrams > 0 && json.servingGrams <= 3000 ? { servingGrams: json.servingGrams } : {}),
    ...(nutrition ? { nutrition } : {}),
  };
}

/** Estimates by position; a food without a usable energy figure gives nothing, and a negative or odd value is left out. */
/**
 * The estimated vitamins and minerals are scaled up by this, because the model estimates a typical food and so
 * underestimates the foods rich in a nutrient: summed over 200 database foods its estimates came to about 75% of the
 * real totals (median over the 18 nutrients, in two runs; 72% against the labels of 99 products), where the typical
 * food was about right (spec: Nutrition model). The week in review adds amounts up, so it needs the total right.
 * Energy, macronutrients, fibre, fat classes, salt and cholesterol were not tested for this and stay as estimated.
 */
export const MICRONUTRIENT_FACTOR = 1 / 0.75;
const MICRONUTRIENTS = ['VITA', 'VITD', 'VITE', 'THIA', 'RIBF', 'NIA', 'VITB6', 'FOL', 'VITB12', 'VITC', 'CA', 'FE', 'K', 'MG', 'P', 'SE', 'ZN', 'ID'] as const;

export function parseEstimates(json: unknown, count: number): (NutrientVector | undefined)[] {
  if (!isObj(json) || !Array.isArray(json.foods)) throw new ProviderError('Estimate output has no foods array');
  return Array.from({ length: count }, (_, i) => {
    const f = (json.foods as unknown[])[i];
    if (!isObj(f) || !finite(f.ENERC_KCAL) || f.ENERC_KCAL < 0 || f.ENERC_KCAL > 900) return undefined;
    const n: Record<string, number> = {};
    for (const k of Object.keys(ESTIMATE_NUTRIENTS)) if (finite(f[k]) && f[k] >= 0) n[k] = f[k];
    for (const k of MICRONUTRIENTS) if (n[k] !== undefined) n[k] = Math.round(n[k]! * MICRONUTRIENT_FACTOR * 1000) / 1000;
    return n as NutrientVector;
  });
}

/** The amount of one helping; undefined when it is not a sensible positive number. */
export function parsePortion(json: unknown): number | undefined {
  if (!isObj(json) || !finite(json.amount) || json.amount <= 0 || json.amount > 5000) return undefined;
  return json.amount;
}

/** The choice by item; empty for none, or for a number outside the item's list. */
/** The bread fields of an item; undefined when they say nothing. */
function parseBread(it: Record<string, unknown>): BreadKind | undefined {
  const one = <T extends string>(v: unknown, values: readonly T[]) => values.find((x) => x === v);
  const texture = one(it.breadTexture, ['crisp', 'soft'] as const);
  const grain = one(it.breadGrain, ['white', 'coarse'] as const);
  const shape = one(it.breadShape, ['flat', 'loaf'] as const);
  return texture || grain || shape ? { ...(texture ? { texture } : {}), ...(grain ? { grain } : {}), ...(shape ? { shape } : {}) } : undefined;
}

/** By position of the seen food: the usual one it is, from 0; numbers outside either list count as none. */
export function parseMatches(json: unknown, seen: number, usual: number): (number | undefined)[] {
  const out = new Array<number | undefined>(seen).fill(undefined);
  if (!isObj(json) || !Array.isArray(json.matches)) throw new ProviderError('Match output has no matches array');
  for (const m of json.matches) {
    if (isObj(m) && Number.isInteger(m.seen) && Number.isInteger(m.usual) && (m.seen as number) >= 1 && (m.seen as number) <= seen && (m.usual as number) >= 1 && (m.usual as number) <= usual) out[(m.seen as number) - 1] = (m.usual as number) - 1;
  }
  return out;
}

export function parseLinks(json: unknown, optionCounts: readonly number[]): { option?: number; plainer?: string }[] {
  if (!isObj(json) || !Array.isArray(json.links)) throw new ProviderError('Link output has no links array');
  const out = optionCounts.map((): { option?: number; plainer?: string } => ({}));
  for (const l of json.links) {
    if (!isObj(l) || !Number.isInteger(l.item) || !Number.isInteger(l.food)) continue;
    const i = (l.item as number) - 1;
    const k = (l.food as number) - 1;
    if (i < 0 || i >= out.length) continue;
    if (k >= 0 && k < optionCounts[i]!) out[i] = { option: k };
    else if (k === -1 && typeof l.plainer === 'string' && l.plainer.trim()) out[i] = { plainer: l.plainer.trim() };
  }
  return out;
}

export function parseAmounts(json: unknown, count: number, others: AmountRequest['others']): Pick<AmountResult, 'foods' | 'others' | 'dishes'> {
  if (!isObj(json) || !Array.isArray(json.foods)) throw new ProviderError('Amount output has no foods array');
  const index = (v: unknown, length: number) => (finite(v) && Number.isInteger(v) && v >= 1 && v <= length ? v - 1 : undefined);
  const grams = (v: unknown) => (finite(v) && v > 0 && v <= 5000 ? v : undefined);
  const foods: AmountEstimate[] = Array.from({ length: count }, () => ({ stated: false }));
  const replaced = new Set<number>();
  for (const f of json.foods) {
    const i = isObj(f) ? index(f.food, count) : undefined;
    if (!isObj(f) || i === undefined) continue;
    const weight = grams(f.grams);
    const pieces = finite(f.pieces) && f.pieces > 0 ? f.pieces : undefined;
    const portion = finite(f.portionGrams) && f.portionGrams > 0 && f.portionGrams <= 3000 ? f.portionGrams : undefined;
    const at = index(f.replaces, others.length);
    // Two added foods cannot take one place.
    const replaces = at !== undefined && !replaced.has(at) ? at : undefined;
    if (replaces !== undefined) replaced.add(replaces);
    foods[i] = { ...(weight !== undefined ? { grams: weight } : {}), stated: f.stated === true, ...(pieces ? { pieces } : {}), ...(portion ? { portion } : {}), ...(replaces !== undefined ? { replaces } : {}), ...dishOf(f.dish) };
  }
  const changed = (Array.isArray(json.others) ? json.others : []).flatMap((o: unknown) => {
    if (!isObj(o)) return [];
    const i = index(o.other, others.length);
    const weight = grams(o.grams);
    return i === undefined || weight === undefined || others[i]!.set || replaced.has(i) ? [] : [{ index: i, grams: weight }];
  });
  return { foods, others: changed, ...parseDishes(json, others.length) };
}

/** Grams left by position; an item the model does not mention counts as eaten. */
export function parseLeftovers(json: unknown, count: number): number[] {
  if (!isObj(json) || !Array.isArray(json.items)) throw new ProviderError('Leftovers output has no items array');
  const out = Array.from({ length: count }, () => 0);
  for (const it of json.items) {
    if (!isObj(it) || !finite(it.number) || !finite(it.grams)) continue;
    const i = it.number - 1;
    if (Number.isInteger(i) && i >= 0 && i < count) out[i] = Math.max(0, it.grams);
  }
  return out;
}

/** Validate and clamp to plausible ranges; the user sees and corrects the fields anyway. */
/** At most three points each, empty strings dropped. */
/** Fixes keep only nutrient ids the summary shows; a fix naming none of them is dropped. */
export function parseWeekAdvice(json: unknown, shown: readonly ReviewMeasure[] = []): WeekAdvice {
  if (!isObj(json)) throw new ProviderError('Week review output is not an object');
  const points = (v: unknown) => (Array.isArray(v) ? v : []).flatMap((p: unknown) => (typeof p === 'string' && p.trim() ? [p.trim()] : [])).slice(0, 3);
  const known = new Set<string>(shown);
  const fixes = (Array.isArray(json.fixes) ? json.fixes : [])
    .flatMap((f: unknown) => {
      if (!isObj(f) || typeof f.text !== 'string' || !f.text.trim() || !Array.isArray(f.nutrients)) return [];
      const nutrients = [...new Set(f.nutrients.filter((n): n is ReviewMeasure => typeof n === 'string' && known.has(n)))];
      return nutrients.length ? [{ nutrients, text: f.text.trim() }] : [];
    })
    .slice(0, 8);
  const advice = { wentWell: points(json.wentWell), consider: points(json.consider), ...(fixes.length ? { fixes } : {}) };
  if (!advice.wentWell.length && !advice.consider.length) throw new ProviderError('Week review gave no advice');
  return advice;
}

export function parseActivity(json: unknown): ActivityFields {
  if (!isObj(json)) throw new ProviderError('Activity output is not an object');
  const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
  const sessions = (Array.isArray(json.sessions) ? json.sessions : []).flatMap((s: unknown) =>
    isObj(s) && typeof s.label === 'string' && finite(s.minutes) && finite(s.timesPerWeek) && s.minutes > 0 && s.timesPerWeek > 0
      ? [
          {
            label: s.label.trim(),
            minutes: clamp(s.minutes, 600),
            timesPerWeek: clamp(s.timesPerWeek, 28),
            intensity: (s.intensity === 'light' || s.intensity === 'vigorous' ? s.intensity : 'moderate') as Intensity,
            countedInSteps: s.countedInSteps === true,
          },
        ]
      : [],
  );
  return {
    ...(finite(json.stepsPerDay) && json.stepsPerDay > 0 ? { stepsPerDay: Math.round(clamp(json.stepsPerDay, 60_000)) } : {}),
    work: json.work === 'standing' || json.work === 'physical' ? json.work : 'seated',
    sessions,
  };
}
