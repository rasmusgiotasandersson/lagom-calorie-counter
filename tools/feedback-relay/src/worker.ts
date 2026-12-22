/**
 * The relay between the app and GitHub: it takes one report and opens an issue with it in a private repository, with
 * a token that is a secret of the worker and never in the app. Anyone can call it, so it limits how often and how
 * much. What a sender wrote is quoted as a code block: data for a person to read, which mentions and links nobody.
 */

export interface Env {
  readonly GITHUB_TOKEN: string;
  readonly GITHUB_REPO: string;
  readonly PER_SENDER: Limiter;
  readonly OVERALL: Limiter;
}

interface Limiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export const MAX_TEXT = 4000;
const MAX_BODY_BYTES = 20_000;
const KINDS = ['bug', 'idea'] as const;
const ABOUT = ['app', 'update', 'system', 'model', 'language'] as const;

export interface Report {
  readonly kind: (typeof KINDS)[number];
  readonly text: string;
  readonly about: Partial<Record<(typeof ABOUT)[number], string>>;
}

export function parseReport(raw: string): Report | undefined {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null) return undefined;
  const { kind, text, about } = value as Record<string, unknown>;
  const k = KINDS.find((x) => x === kind);
  if (!k || typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT) return undefined;
  const given = typeof about === 'object' && about !== null ? (about as Record<string, unknown>) : {};
  const kept: Report['about'] = {};
  for (const key of ABOUT) {
    const v = given[key];
    if (typeof v === 'string' && v) kept[key] = oneLine(v).slice(0, 80);
  }
  return { kind: k, text: text.trim(), about: kept };
}

/** One line with nothing that GitHub reads as a mention, a reference or a code fence. */
const oneLine = (s: string) => s.replace(/[\s@#`]+/g, ' ').trim();

export function issueFor(report: Report): { title: string; body: string; labels: string[] } {
  // A fence longer than any in the text, so the text cannot close it.
  const longest = Math.max(2, ...(report.text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  const about = ABOUT.flatMap((key) => (report.about[key] ? [`- ${key}: ${report.about[key]}`] : []));
  return {
    title: oneLine(report.text).slice(0, 70) || report.kind,
    body: [`${fence}text`, report.text, fence, ...(about.length ? ['', ...about] : [])].join('\n'),
    labels: [report.kind],
  };
}

const answer = (status: number) => new Response(null, { status });

export async function handle(request: Request, env: Env, send: typeof fetch = fetch): Promise<Response> {
  if (request.method !== 'POST') return answer(405);
  const sender = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await env.PER_SENDER.limit({ key: sender })).success || !(await env.OVERALL.limit({ key: 'all' })).success) return answer(429);
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return answer(413);
  const report = parseReport(await request.text());
  if (!report) return answer(400);
  const response = await send(`https://api.github.com/repos/${env.GITHUB_REPO}/issues`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json',
      'user-agent': 'lagom-feedback-relay',
      'x-github-api-version': '2022-11-28',
    },
    body: JSON.stringify(issueFor(report)),
  });
  if (response.ok) return answer(201);
  console.error(`GitHub answered ${response.status}`);
  return answer(502);
}

export default { fetch: (request: Request, env: Env) => handle(request, env) };
