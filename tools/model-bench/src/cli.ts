/** Minimal argument parsing and the .env reader. */

import { readFile } from 'node:fs/promises';

export interface Args {
  readonly flags: ReadonlyMap<string, string | true>;
}

/** `--key value` and bare `--flag` (also `--key=value`). */
export function parseArgs(argv: readonly string[]): Args {
  const flags = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--')) throw new Error(`Unexpected argument: ${a}`);
    const eq = a.indexOf('=');
    if (eq > 0) flags.set(a.slice(2, eq), a.slice(eq + 1));
    else if (argv[i + 1] !== undefined && !argv[i + 1]!.startsWith('--')) flags.set(a.slice(2), argv[++i]!);
    else flags.set(a.slice(2), true);
  }
  return { flags };
}

export function str(args: Args, key: string): string | undefined {
  const v = args.flags.get(key);
  if (v === true) throw new Error(`--${key} needs a value`);
  return v;
}

export function num(args: Args, key: string, fallback: number): number {
  const v = str(args, key);
  if (v === undefined) return fallback;
  const x = Number(v);
  if (!Number.isFinite(x)) throw new Error(`--${key} must be a number, got "${v}"`);
  return x;
}

export const flag = (args: Args, key: string): boolean => args.flags.has(key);

/** Value of `name` in .env-style text (KEY=value, optional quotes, # comments). */
export function parseEnvValue(text: string, name: string): string | undefined {
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m || m[1] !== name) continue;
    return m[2]!.replace(/^(["'])(.*)\1$/, '$2').trim() || undefined;
  }
  return undefined;
}

/** The OpenRouter key: env first, then the repo-root .env. Only called when a paid run is about to start. */
export async function loadApiKey(envFile: string, env: NodeJS.ProcessEnv = process.env): Promise<string | undefined> {
  if (env.OPENROUTER_API_KEY) return env.OPENROUTER_API_KEY;
  try {
    return parseEnvValue(await readFile(envFile, 'utf8'), 'OPENROUTER_API_KEY');
  } catch {
    return undefined;
  }
}
