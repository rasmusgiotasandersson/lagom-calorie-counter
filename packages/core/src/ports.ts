/**
 * The swappable interfaces (spec: Architecture). Implementations live outside core: provider adapters, the
 * on-device food database, a model-backed recipe decomposer. Core logic depends only on these shapes.
 */

import type { Food, Locale } from './model';

/** One item the vision model sees in a photo. */
export interface RecognizedItem {
  /** In the requested locale. */
  readonly name: string;
  readonly grams: number;
  /** 0..1 */
  readonly confidence: number;
  /** Primitive foods are looked up directly; composite dishes go through recipe decomposition. */
  readonly kind: 'primitive' | 'composite';
}

export interface TokenUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** When the provider reports it. */
  readonly costUsd?: number;
}

export interface RecognitionRequest {
  readonly image: { readonly base64: string; readonly mimeType: 'image/jpeg' | 'image/png' | 'image/webp' };
  readonly locale: Locale;
  /** Recently and frequently logged item names, passed as hints the photo overrides (spec: Context hints). */
  readonly hints: readonly string[];
}

export interface RecognitionResult {
  readonly items: readonly RecognizedItem[];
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

export interface FoodMatch {
  readonly food: Food;
  /** 0..1, higher is better. */
  readonly score: number;
}

export interface FoodDatabase {
  /** Match a name in `locale` against food names in that locale. */
  search(query: string, locale: Locale, limit: number): Promise<readonly FoodMatch[]>;
  get(id: string): Promise<Food | undefined>;
  getMany(ids: readonly string[]): Promise<ReadonlyMap<string, Food>>;
}
