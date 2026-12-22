import { describe, expect, it } from 'vitest';
import { sendFeedback } from './feedback';

const answering = (status: number) => (async () => new Response(null, { status })) as unknown as typeof fetch;
const report = { kind: 'bug' as const, text: 'x', about: {} };

describe('sendFeedback', () => {
  it('says how it went', async () => {
    expect(await sendFeedback(report, 'https://r', answering(201))).toBe('sent');
    expect(await sendFeedback(report, 'https://r', answering(429))).toBe('tooMany');
    expect(await sendFeedback(report, 'https://r', answering(502))).toBe('failed');
    expect(await sendFeedback(report, 'https://r', (async () => Promise.reject(new Error('offline'))) as unknown as typeof fetch)).toBe('failed');
  });
});
