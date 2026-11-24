/** SVG primitives shared by all charts: element helpers, theme, scales (linear and log), axes. Pure string building. */

export const FONT = "system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

/**
 * One scheme for light and dark pages: transparent background, and a mid-grey (#7d7d7d) for text, axes and grid that
 * has about 4:1 contrast against both white and #1e1e1e (checked in test/charts.test.ts).
 */
export const THEME = {
  text: '#7d7d7d',
  gridOpacity: 0.28,
  axisOpacity: 0.9,
} as const;

/** Mid-tone colours, each at least 3:1 against both white and #1e1e1e. */
export const PALETTE = [
  '#2f80ed', '#1a9e6b', '#9b59b6', '#d6336c', '#0f9fb4', '#a0743a',
  '#6c7ae0', '#b8860b', '#5f8a8b', '#e0646a', '#6a9f2b',
] as const;
export const HIGHLIGHT = '#e8590c';
export const NEUTRAL = '#8f8f8f';

/** A stable colour per model (by sorted id, independent of rank); the chosen model gets the highlight colour. */
export function modelColors(modelIds: readonly string[], chosenId: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  const others = [...modelIds].filter((m) => m !== chosenId).sort();
  others.forEach((m, i) => out.set(m, PALETTE[i % PALETTE.length]!));
  if (chosenId !== undefined && modelIds.includes(chosenId)) out.set(chosenId, HIGHLIGHT);
  return out;
}

export const shortName = (modelId: string): string => modelId.slice(modelId.indexOf('/') + 1);

export const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const r1 = (n: number): string => String(Math.round(n * 10) / 10);

export interface TextOpts {
  size?: number;
  anchor?: 'start' | 'middle' | 'end';
  weight?: 'normal' | 'bold';
  fill?: string;
  rotate?: number;
  opacity?: number;
  baseline?: 'middle' | 'hanging' | 'auto';
}

export function text(x: number, y: number, s: string, o: TextOpts = {}): string {
  const attrs = [
    `x="${r1(x)}"`,
    `y="${r1(y)}"`,
    `font-size="${o.size ?? 11}"`,
    `text-anchor="${o.anchor ?? 'start'}"`,
    `fill="${o.fill ?? THEME.text}"`,
  ];
  if (o.weight === 'bold') attrs.push('font-weight="bold"');
  if (o.baseline) attrs.push(`dominant-baseline="${o.baseline}"`);
  if (o.opacity !== undefined) attrs.push(`opacity="${o.opacity}"`);
  if (o.rotate !== undefined) attrs.push(`transform="rotate(${o.rotate} ${r1(x)} ${r1(y)})"`);
  return `<text ${attrs.join(' ')}>${esc(s)}</text>`;
}

export interface StrokeOpts {
  stroke?: string;
  width?: number;
  opacity?: number;
  dash?: string;
}

const strokeAttrs = (o: StrokeOpts): string =>
  `stroke="${o.stroke ?? THEME.text}" stroke-width="${o.width ?? 1}"` +
  (o.opacity !== undefined ? ` stroke-opacity="${o.opacity}"` : '') +
  (o.dash ? ` stroke-dasharray="${o.dash}"` : '');

export const line = (x1: number, y1: number, x2: number, y2: number, o: StrokeOpts = {}): string =>
  `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" ${strokeAttrs(o)}/>`;

export function circle(cx: number, cy: number, r: number, o: StrokeOpts & { fill?: string; fillOpacity?: number } = {}): string {
  const fill = o.fill ?? 'none';
  return `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${fill}"${o.fillOpacity !== undefined ? ` fill-opacity="${o.fillOpacity}"` : ''} ${o.stroke || o.width ? strokeAttrs(o) : 'stroke="none"'}/>`;
}

export function rect(x: number, y: number, w: number, h: number, o: StrokeOpts & { fill?: string; fillOpacity?: number } = {}): string {
  const fill = o.fill ?? 'none';
  return `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(Math.max(0, w))}" height="${r1(Math.max(0, h))}" fill="${fill}"${o.fillOpacity !== undefined ? ` fill-opacity="${o.fillOpacity}"` : ''} ${o.stroke ? strokeAttrs(o) : 'stroke="none"'}/>`;
}

export const polyline = (pts: readonly (readonly [number, number])[], o: StrokeOpts = {}): string =>
  `<polyline points="${pts.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ')}" fill="none" ${strokeAttrs(o)}/>`;

export const polygon = (pts: readonly (readonly [number, number])[], o: { fill: string; opacity?: number; stroke?: string; width?: number }): string =>
  `<polygon points="${pts.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ')}" fill="${o.fill}"${o.opacity !== undefined ? ` fill-opacity="${o.opacity}"` : ''}${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.width ?? 1}"` : ''}/>`;

export const diamond = (cx: number, cy: number, r: number, o: { fill: string; stroke?: string }): string =>
  polygon([[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]], { fill: o.fill, ...(o.stroke ? { stroke: o.stroke, width: 1.2 } : {}) });

export const group = (inner: string[], attrs = ''): string => `<g${attrs ? ' ' + attrs : ''}>${inner.join('')}</g>`;

/** Wrap content in a complete SVG document. Width/height equal the viewBox so it renders at its natural size. */
export function svgDoc(width: number, height: number, title: string, desc: string, body: string[]): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" font-family="${FONT}">`,
    `<title>${esc(title)}</title>`,
    `<desc>${esc(desc)}</desc>`,
    ...body,
    '</svg>',
    '',
  ].join('\n');
}

export const chartTitle = (title: string, subtitle?: string): string[] => [
  text(16, 24, title, { size: 15, weight: 'bold' }),
  ...(subtitle ? [text(16, 42, subtitle, { size: 11 })] : []),
];

/** Rough text width for layout; deliberately a little generous. */
export const textWidth = (s: string, size = 11): number => s.length * size * 0.58;

// ---- scales -----------------------------------------------------------------------------------------------------

export interface Scale {
  (v: number): number;
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
  readonly log: boolean;
}

export function linearScale(domain: readonly [number, number], range: readonly [number, number]): Scale {
  const [d0, d1] = domain;
  const [r0, r1_] = range;
  const f = ((v: number) => r0 + ((v - d0) / (d1 - d0)) * (r1_ - r0)) as { (v: number): number; domain?: unknown; range?: unknown; log?: unknown };
  return Object.assign(f, { domain, range, log: false }) as Scale;
}

export function logScale(domain: readonly [number, number], range: readonly [number, number]): Scale {
  const [d0, d1] = [Math.log(domain[0]), Math.log(domain[1])];
  const [r0, r1_] = range;
  const f = ((v: number) => r0 + ((Math.log(v) - d0) / (d1 - d0)) * (r1_ - r0)) as { (v: number): number };
  return Object.assign(f, { domain, range, log: true }) as Scale;
}

/** "Nice" linear ticks: about `count` steps of 1, 2 or 5 times a power of ten. */
export function niceTicks(lo: number, hi: number, count = 6): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((m) => m * pow >= raw) ?? 10) * pow;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v / step) * step + 0);
  return out;
}

/** Log ticks at the given mantissas (default 1, 2, 5) of each power of ten inside the domain. */
export function logTicks(lo: number, hi: number, mantissas: readonly number[] = [1, 2, 5]): number[] {
  const out: number[] = [];
  for (let p = Math.floor(Math.log10(lo)); p <= Math.ceil(Math.log10(hi)); p++) {
    for (const m of mantissas) {
      const v = m * 10 ** p;
      if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) out.push(v);
    }
  }
  return out;
}

export const ticksOf = (s: Scale, count = 6, mantissas?: readonly number[]): number[] =>
  s.log ? logTicks(s.domain[0], s.domain[1], mantissas) : niceTicks(s.domain[0], s.domain[1], count);

export const fmtNum = (v: number): string => {
  const a = Math.abs(v);
  if (a >= 1000) return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (a >= 10 || Number.isInteger(v)) return String(Math.round(v * 10) / 10);
  if (a >= 0.1) return String(Math.round(v * 100) / 100);
  return String(Math.round(v * 1000) / 1000);
};

// ---- axes -------------------------------------------------------------------------------------------------------

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface AxisOpts {
  label?: string;
  format?: (v: number) => string;
  ticks?: readonly number[];
  grid?: boolean;
  /** Hide tick labels (small multiples share axes). */
  noLabels?: boolean;
  fontSize?: number;
}

/** Horizontal axis along the bottom of `area`, with optional vertical grid lines. */
export function axisBottom(s: Scale, area: Rect, o: AxisOpts = {}): string[] {
  const out: string[] = [];
  const fs = o.fontSize ?? 11;
  const yb = area.y + area.h;
  const fmt = o.format ?? fmtNum;
  for (const t of o.ticks ?? ticksOf(s)) {
    const x = s(t);
    if (o.grid !== false) out.push(line(x, area.y, x, yb, { opacity: THEME.gridOpacity }));
    out.push(line(x, yb, x, yb + 4, { opacity: THEME.axisOpacity }));
    if (!o.noLabels) out.push(text(x, yb + 4 + fs + 2, fmt(t), { size: fs, anchor: 'middle' }));
  }
  out.push(line(area.x, yb, area.x + area.w, yb, { opacity: THEME.axisOpacity }));
  if (o.label) out.push(text(area.x + area.w / 2, yb + 4 + fs + 2 + 18, o.label, { size: 12, anchor: 'middle' }));
  return out;
}

/** Vertical axis along the left of `area`, with optional horizontal grid lines. */
export function axisLeft(s: Scale, area: Rect, o: AxisOpts = {}): string[] {
  const out: string[] = [];
  const fs = o.fontSize ?? 11;
  const fmt = o.format ?? fmtNum;
  for (const t of o.ticks ?? ticksOf(s)) {
    const y = s(t);
    if (o.grid !== false) out.push(line(area.x, y, area.x + area.w, y, { opacity: THEME.gridOpacity }));
    out.push(line(area.x - 4, y, area.x, y, { opacity: THEME.axisOpacity }));
    if (!o.noLabels) out.push(text(area.x - 7, y + fs * 0.35, fmt(t), { size: fs, anchor: 'end' }));
  }
  out.push(line(area.x, area.y, area.x, area.y + area.h, { opacity: THEME.axisOpacity }));
  if (o.label) out.push(text(area.x - 46, area.y + area.h / 2, o.label, { size: 12, anchor: 'middle', rotate: -90 }));
  return out;
}

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Deterministic jitter in [-0.5, 0.5) from an index (golden-ratio sequence). */
export const jitter = (i: number): number => ((i * 0.6180339887) % 1) - 0.5;
