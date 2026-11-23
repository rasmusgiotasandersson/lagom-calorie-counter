/**
 * Model profiles: which OpenRouter model to use and its gram correction. Factors come from the benchmark
 * (tools/model-bench/bench/results.md, 2026-11-24): total true weight / total predicted over 80 Nutrition5k dishes.
 * Changing the model means changing the profile, so the factor always matches the model it was measured on.
 */

import type { ModelProfile } from '@scc/core';

export const GEMINI_3_1_FLASH_LITE: ModelProfile = { modelId: 'google/gemini-3.1-flash-lite', gramsFactor: 1.12 };
export const GEMINI_3_5_FLASH_LITE: ModelProfile = { modelId: 'google/gemini-3.5-flash-lite', gramsFactor: 1.19 };

export const DEFAULT_MODEL: ModelProfile = GEMINI_3_1_FLASH_LITE;
/** Used if the default is retired. */
export const FALLBACK_MODEL: ModelProfile = GEMINI_3_5_FLASH_LITE;
