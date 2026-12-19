/**
 * From a fetched recipe page to the text a model reads it from (spec: recipe from a link). Code only finds and cuts;
 * what the page says is for the model to judge. Regexes, no DOM, so it runs the same on every platform.
 */

/** Only an http(s) address with a host is something to fetch. */
export function isHttpUrl(s: string): boolean {
  const t = s.trim();
  return /^https?:\/\/[^\s/?#]+(?:[/?#]\S*)?$/i.test(t);
}

const BLOCK = /<\/?(?:p|div|li|ul|ol|br|h[1-6]|tr|table|section|article|dd|dt)\b[^>]*>/gi;
const DROP = ['script', 'style', 'noscript', 'svg', 'head', 'nav', 'footer', 'header', 'aside', 'form'];

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(s: string): string {
  const code = (n: number) => (Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => code(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => code(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m);
}

/** The visible text, with a line break where a block element ends so that ingredient lines stay apart. */
function visibleText(html: string): string {
  let t = html.replace(/<!--[\s\S]*?-->/g, ' ');
  for (const tag of DROP) t = t.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}\\s*>`, 'gi'), ' ');
  t = t.replace(BLOCK, '\n').replace(/<[^>]+>/g, ' ');
  return decode(t)
    .split('\n')
    .map((l) => l.replace(/[ \t\r\f\v ]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const str = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = decode(v.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  return t || undefined;
};

/** Every object in a JSON-LD value, looking inside arrays and "@graph". */
function* nodes(v: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(v)) for (const x of v) yield* nodes(x);
  else if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    yield o;
    if (o['@graph']) yield* nodes(o['@graph']);
  }
}

const isRecipe = (o: Record<string, unknown>): boolean => asArray(o['@type']).some((t) => t === 'Recipe');

function yieldText(v: unknown): string | undefined {
  const parts = asArray(v).flatMap((x) => {
    const t = typeof x === 'number' ? String(x) : str(x);
    return t ? [t] : [];
  });
  return parts.length ? [...new Set(parts)].join(', ') : undefined;
}

/** Steps from a string, a list of strings, HowToStep objects (text) or HowToSection objects (itemListElement). */
function steps(v: unknown): string[] {
  if (typeof v === 'string') {
    const t = str(v);
    return t ? [t] : [];
  }
  return asArray(v).flatMap((x): string[] => {
    if (typeof x === 'string') return steps(x);
    if (x && typeof x === 'object') {
      const o = x as Record<string, unknown>;
      if (o['itemListElement']) return steps(o['itemListElement']);
      const t = str(o['text']) ?? str(o['name']);
      return t ? [t] : [];
    }
    return [];
  });
}

function recipeBlock(o: Record<string, unknown>, maxChars: number): string {
  const head = [`Title: ${str(o['name']) ?? ''}`];
  const y = yieldText(o['recipeYield']);
  if (y) head.push(`Servings: ${y}`);
  const ingredients = asArray(o['recipeIngredient']).flatMap((x) => {
    const t = str(x);
    return t ? [t] : [];
  });
  head.push('Ingredients:', ...ingredients);
  let text = head.join('\n');
  const list = steps(o['recipeInstructions']);
  if (list.length) {
    text += '\nSteps:';
    for (const [i, s] of list.entries()) {
      const line = `\n${i + 1}. ${s}`;
      if (text.length + line.length > maxChars) break;
      text += line;
    }
  }
  return text.slice(0, maxChars);
}

/** schema.org Recipe data in the page's JSON-LD, as compact text; undefined when there is none. */
function structured(html: string, maxChars: number): string | undefined {
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi;
  for (const m of html.matchAll(re)) {
    let json: unknown;
    try {
      json = JSON.parse(m[1]!.trim());
    } catch {
      continue; // a broken block is skipped; the next one may be the recipe
    }
    for (const o of nodes(json)) if (isRecipe(o)) return recipeBlock(o, maxChars);
  }
  return undefined;
}

/** The recipe on a page as plain text for a model: its embedded Recipe data when it has any, else the page's visible text. */
export function recipeTextFromHtml(html: string, maxChars = 12000): string {
  return (structured(html, maxChars) ?? visibleText(html)).slice(0, maxChars);
}
