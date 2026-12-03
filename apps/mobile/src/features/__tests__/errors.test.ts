import { describe, expect, it } from 'vitest';
import { ProviderError } from '@scc/providers';
import { classifyError, isRetryable, NoApiKeyError } from '../errors';
import { parseDecimal } from '../number';

describe('classifyError', () => {
  it('maps provider statuses', () => {
    expect(classifyError(new NoApiKeyError())).toBe('noKey');
    expect(classifyError(new ProviderError('x', 401))).toBe('invalidKey');
    expect(classifyError(new ProviderError('x', 402))).toBe('noCredits');
    expect(classifyError(new ProviderError('x', 503))).toBe('network');
    expect(classifyError(new ProviderError('x', 400))).toBe('server');
    expect(classifyError(new TypeError('Network request failed'))).toBe('network');
    expect(classifyError(Object.assign(new Error('Aborted'), { name: 'AbortError' }))).toBe('network');
  });
  it('does not blame the connection for a failure on the phone', () => {
    expect(classifyError(new Error('Error code 5: database is locked'))).toBe('app');
    expect(isRetryable('app')).toBe(true);
  });
  it('retries only transient failures', () => {
    expect(isRetryable('network')).toBe(true);
    expect(isRetryable('invalidKey')).toBe(false);
    expect(isRetryable('noCredits')).toBe(false);
  });
});

describe('parseDecimal', () => {
  it('accepts comma and dot', () => {
    expect(parseDecimal('12,5')).toBe(12.5);
    expect(parseDecimal('12.5')).toBe(12.5);
    expect(parseDecimal(' 150 ')).toBe(150);
  });
  it('rejects junk', () => {
    expect(parseDecimal('')).toBeNaN();
    expect(parseDecimal('abc')).toBeNaN();
    expect(parseDecimal('1,2,3')).toBeNaN();
    expect(parseDecimal('-4')).toBeNaN();
  });
});
