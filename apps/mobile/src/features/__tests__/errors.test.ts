import { describe, expect, it } from 'vitest';
import { ProviderError } from '@scc/providers';
import { classifyError, isRetryable, NoApiKeyError } from '../errors';
import { parseAmount, parseDecimal, portionsDown, portionsUp } from '../number';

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

describe('parseAmount', () => {
  it('accepts decimals, fractions and mixed numbers', () => {
    expect(parseAmount('1,5')).toBe(1.5);
    expect(parseAmount('2')).toBe(2);
    expect(parseAmount('1/2')).toBe(0.5);
    expect(parseAmount('3/4')).toBe(0.75);
    expect(parseAmount('1 1/2')).toBe(1.5);
    expect(parseAmount(' 2  1/4 ')).toBe(2.25);
  });
  it('rejects junk, zero and division by zero', () => {
    for (const bad of ['', 'abc', '0', '0/3', '1/0', '1/', '-1', '1/2/3', '1 1/0', '1 1']) expect(parseAmount(bad)).toBeNaN();
  });
});

describe('portion stepper', () => {
  it('goes up to the next whole number', () => {
    expect([0.25, 0.5, 1, 1.5, 2].map(portionsUp)).toEqual([1, 1, 2, 2, 3]);
  });
  it('goes down to the next whole number above 1, otherwise halves, to a quarter', () => {
    expect([3, 2.5, 2, 1.5].map(portionsDown)).toEqual([2, 2, 1, 1]);
    expect(portionsDown(1)).toBe(0.5);
    expect(portionsDown(0.5)).toBe(0.25);
    expect(portionsDown(0.25)).toBe(0.25);
  });
});
