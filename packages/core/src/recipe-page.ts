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

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The page from the element the link's `#` part names; undefined when the page has no such element. */
function fromAnchor(html: string, anchor: string): string | undefined {
  let id = anchor;
  try {
    id = decodeURIComponent(anchor);
  } catch {
    // a stray % is taken as written
  }
  if (!id) return undefined;
  const at = new RegExp(`<[a-z][a-z0-9]*\\b[^<>]*\\s(?:id|name)\\s*=\\s*["']${escaped(id)}["']`, 'i').exec(html);
  return at ? html.slice(at.index) : undefined;
}

/**
 * The recipe on a page as plain text for a model: its embedded Recipe data when it has any, else the page's visible text.
 * A link that points into the page (`#`) is read from there on, since a long menu holds far more than fits.
 */
export function recipeTextFromHtml(html: string, maxChars = 12000, anchor?: string): string {
  const found = structured(html, maxChars);
  if (found !== undefined) return found;
  const part = anchor ? fromAnchor(html, anchor) : undefined;
  return ((part !== undefined ? visibleText(part) : '') || visibleText(html)).slice(0, maxChars);
}

export interface PageLink {
  readonly text: string;
  readonly url: string;
}

/**
 * The page's links to other pages of the same site, so that a model can say which one leads to the nutrition values.
 * Only the same site: what a page says must not send the app somewhere else.
 */
export function pageLinks(html: string, pageUrl: string, max = 150): PageLink[] {
  const origin = (u: string) => /^https?:\/\/[^/?#]+/i.exec(u)?.[0];
  const site = origin(pageUrl);
  if (!site) return [];
  const here = pageUrl.split('#')[0]!;
  const out = new Map<string, string>();
  for (const m of html.matchAll(/<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a\s*>/gi)) {
    const href = decode(m[1] ?? m[2] ?? '').trim().split('#')[0]!;
    let url: string;
    if (/^https?:/i.test(href)) url = href;
    else if (href.startsWith('//')) url = `${site.slice(0, site.indexOf(':') + 1)}${href}`;
    else if (href.startsWith('/')) url = `${site}${href}`;
    else if (href && !/^[a-z][a-z0-9+.-]*:/i.test(href)) url = `${here.slice(0, here.lastIndexOf('/') + 1 || here.length)}${href}`;
    else continue;
    if (origin(url)?.toLowerCase() !== site.toLowerCase() || url === here || out.has(url)) continue;
    out.set(url, (str(m[3]) ?? '').slice(0, 60));
    if (out.size === max) break;
  }
  return [...out].map(([url, text]) => ({ url, text }));
}

const oneLine = (html: string): string => visibleText(html.replace(/<\/(?:t[dh])\s*>/gi, ' | ')).replace(/\n/g, ' ');

/**
 * The rows of a values page that may be about a product, with each table's heading and column names. Code only fetches
 * the candidates, by the words of the name; which row is the product is for the model (two burgers may differ by a word).
 * A page without such rows is given as it is.
 */
export function valueRowsFromHtml(html: string, product: string, maxChars = 12000): string {
  const words = [...new Set(product.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3))];
  const tables: { head: string; rows: { line: string; hits: number }[] }[] = [];
  let from = 0;
  for (const t of html.matchAll(/<table\b[\s\S]*?<\/table\s*>/gi)) {
    const headings = [...html.slice(from, t.index).matchAll(/<(h[1-6]|caption)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)];
    from = t.index! + t[0].length;
    const caption = /<caption\b[^>]*>([\s\S]*?)<\/caption\s*>/i.exec(t[0]);
    const head = /<thead\b[\s\S]*?<\/thead\s*>/i.exec(t[0])?.[0] ?? /<tr\b[\s\S]*?<\/tr\s*>/i.exec(t[0])?.[0] ?? '';
    const rows = [...t[0].replace(head, ' ').matchAll(/<tr\b[\s\S]*?<\/tr\s*>/gi)].flatMap((r) => {
      const line = oneLine(r[0]);
      const lower = line.toLowerCase();
      const hits = words.filter((w) => lower.includes(w)).length;
      return hits ? [{ line, hits }] : [];
    });
    const title = str(caption?.[1] ?? headings.at(-1)?.[2]);
    if (rows.length) tables.push({ head: [title, oneLine(head)].filter(Boolean).join('\n'), rows });
  }
  if (!tables.length) return recipeTextFromHtml(html, maxChars);
  // Rows naming most of the product first, so that a long page never pushes the right one out.
  const best = Math.max(...tables.flatMap((t) => t.rows.map((r) => r.hits)));
  const blocks = tables.flatMap((t) => {
    const rows = t.rows.filter((r) => r.hits >= Math.max(1, best - 1));
    return rows.length ? [[t.head, ...rows.map((r) => r.line)].join('\n')] : [];
  });
  return blocks.join('\n\n').slice(0, maxChars);
}
