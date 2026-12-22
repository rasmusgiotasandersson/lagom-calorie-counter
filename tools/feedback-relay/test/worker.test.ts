import { describe, expect, it } from 'vitest';
import { handle, issueFor, MAX_TEXT, parseReport, type Env } from '../src/worker';

const env = (allowed = true): Env => ({
  GITHUB_TOKEN: 't',
  GITHUB_REPO: 'o/r',
  PER_SENDER: { limit: async () => ({ success: allowed }) },
  OVERALL: { limit: async () => ({ success: true }) },
});

const post = (body: unknown) => new Request('https://relay.test/', { method: 'POST', body: JSON.stringify(body) });

function github(status = 201) {
  const calls: { url: string; init: RequestInit }[] = [];
  const send = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response('{}', { status });
  }) as unknown as typeof fetch;
  return { calls, send };
}

describe('the feedback relay', () => {
  it('opens an issue with the text quoted and what is known about the app', async () => {
    const g = github();
    const res = await handle(post({ kind: 'bug', text: 'The total is wrong', about: { app: '1.0.0', secret: 'x' } }), env(), g.send);
    expect(res.status).toBe(201);
    expect(g.calls[0]!.url).toBe('https://api.github.com/repos/o/r/issues');
    expect(JSON.parse(g.calls[0]!.init.body as string)).toEqual({ title: 'The total is wrong', body: '```text\nThe total is wrong\n```\n\n- app: 1.0.0', labels: ['bug'] });
  });

  it('keeps a sender from mentioning people or closing the quote', () => {
    const issue = issueFor({ kind: 'idea', text: 'hi @someone\n```\n#1 outside', about: {} });
    expect(issue.title).not.toMatch(/[@#`]/);
    expect(issue.body.startsWith('````text\n')).toBe(true);
    expect(issue.body.endsWith('\n````')).toBe(true);
  });

  it('refuses what is not a report', () => {
    for (const raw of ['nonsense', '{"kind":"other","text":"a"}', '{"kind":"bug","text":"  "}', JSON.stringify({ kind: 'bug', text: 'a'.repeat(MAX_TEXT + 1) })]) expect(parseReport(raw)).toBeUndefined();
  });

  it('limits how often, and says when GitHub refuses', async () => {
    const g = github();
    expect((await handle(post({ kind: 'bug', text: 'a' }), env(false), g.send)).status).toBe(429);
    expect(g.calls).toHaveLength(0);
    expect((await handle(post({ kind: 'bug', text: 'a' }), env(), github(401).send)).status).toBe(502);
    expect((await handle(new Request('https://relay.test/'), env(), g.send)).status).toBe(405);
  });
});
