/** Mapping failures from the suggestion flow to what the user can do about them. Pure. */

import { ProviderError } from '@scc/providers';

export type SuggestErrorKind = 'noKey' | 'invalidKey' | 'noCredits' | 'network' | 'server';

export class NoApiKeyError extends Error {
  constructor() {
    super('No API key');
    this.name = 'NoApiKeyError';
  }
}

export function classifyError(e: unknown): SuggestErrorKind {
  if (e instanceof NoApiKeyError) return 'noKey';
  if (e instanceof ProviderError) {
    if (e.status === 401 || e.status === 403) return 'invalidKey';
    if (e.status === 402) return 'noCredits';
    if (e.status === undefined || e.status === 408 || e.status === 429 || e.status >= 500) return 'network';
    return 'server';
  }
  return 'network'; // fetch failures (TypeError), aborts on timeout
}

/** Only transient failures are worth a retry button. */
export const isRetryable = (k: SuggestErrorKind): boolean => k === 'network' || k === 'server';
