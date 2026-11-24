/** Horizontal bar charts: grouped raw/corrected bars with p90 whiskers, and dot-range rows. */

import {
  axisBottom, chartTitle, circle, line, linearScale, rect, svgDoc, text, THEME, NEUTRAL, type Rect,
} from './core';

export interface WeeklyRow {
  readonly label: string;
  readonly color: string;
  readonly emphasis?: boolean;
  readonly raw: { readonly mean: number; readonly p90: number };
  readonly corrected: { readonly mean: number; readonly p90: number };
}

export interface WeeklyOpts {
  readonly title: string;
  readonly subtitle?: string;
  readonly desc: string;
  readonly xLabel: string;
  /** What the corrected bar is, for the legend. */
  readonly correctedLabel: string;
  readonly rows: readonly WeeklyRow[];
  readonly width?: number;
}

const pctFmt = (v: number): string => `${Math.round(v * 10) / 10}%`;

export function weeklyBarsChart(o: WeeklyOpts): string {
  const W = o.width ?? 800;
  const rh = 38;
  const left = 222;
  const area: Rect = { x: left, y: 60, w: W - left - 60, h: rh * o.rows.length };
  const H = area.y + area.h + 64;
  const maxV = Math.max(...o.rows.flatMap((r) => [r.raw.p90, r.corrected.p90]));
  const sx = linearScale([0, Math.ceil(maxV / 5) * 5], [area.x, area.x + area.w]);
  const body: string[] = [...chartTitle(o.title, o.subtitle)];
  body.push(...axisBottom(sx, area, { label: o.xLabel, format: pctFmt }));
  const bh = 11;
  o.rows.forEach((r, i) => {
    const cy = area.y + rh * i + rh / 2;
    body.push(text(left - 10, cy + 4, r.label, { size: r.emphasis ? 12 : 11.5, anchor: 'end', ...(r.emphasis ? { weight: 'bold' as const } : {}) }));
    const bar = (y: number, v: { mean: number; p90: number }, fill: string, op: number) => {
      body.push(rect(area.x, y, sx(v.mean) - area.x, bh, { fill, fillOpacity: op }));
      body.push(line(sx(v.mean), y + bh / 2, sx(v.p90), y + bh / 2, { stroke: fill === NEUTRAL ? THEME.text : fill, width: 1.6 }));
      body.push(line(sx(v.p90), y + 1, sx(v.p90), y + bh - 1, { stroke: fill === NEUTRAL ? THEME.text : fill, width: 1.6 }));
      body.push(text(sx(v.p90) + 5, y + bh - 1, pctFmt(v.mean), { size: 9.5 }));
    };
    bar(cy - bh - 1, r.raw, NEUTRAL, 0.5);
    bar(cy + 1, r.corrected, r.color, 0.9);
  });
  const ly = area.y + area.h + 54;
  body.push(
    rect(area.x, ly - 9, 14, 9, { fill: NEUTRAL, fillOpacity: 0.5 }),
    text(area.x + 20, ly, 'raw (factor 1)', { size: 10.5 }),
    rect(area.x + 130, ly - 9, 14, 9, { fill: THEME.text, fillOpacity: 0.9 }),
    text(area.x + 150, ly, o.correctedLabel, { size: 10.5 }),
    text(area.x + 300, ly, 'bar and label: mean | whisker: 90th percentile', { size: 10.5 }),
  );
  return svgDoc(W, H, o.title, o.desc, body);
}

export interface DotRangeRow {
  readonly label: string;
  readonly color: string;
  readonly emphasis?: boolean;
  readonly value: number;
  readonly lo: number;
  readonly hi: number;
}

export interface DotRangeOpts {
  readonly title: string;
  readonly subtitle?: string;
  readonly desc: string;
  readonly xLabel: string;
  readonly rows: readonly DotRangeRow[];
  readonly ref: number;
  readonly domain: readonly [number, number];
  readonly width?: number;
}

export function dotRangeChart(o: DotRangeOpts): string {
  const W = o.width ?? 800;
  const rh = 30;
  const left = 222;
  const area: Rect = { x: left, y: 56, w: W - left - 90, h: rh * o.rows.length };
  const H = area.y + area.h + 62;
  const sx = linearScale(o.domain, [area.x, area.x + area.w]);
  const body: string[] = [...chartTitle(o.title, o.subtitle)];
  body.push(...axisBottom(sx, area, { label: o.xLabel, format: (v) => v.toFixed(2) }));
  body.push(line(sx(o.ref), area.y, sx(o.ref), area.y + area.h, { width: 1.5, opacity: 0.9 }));
  o.rows.forEach((r, i) => {
    const cy = area.y + rh * i + rh / 2;
    if (i % 2 === 1) body.push(rect(4, area.y + rh * i, W - 8, rh, { fill: THEME.text, fillOpacity: 0.06 }));
    body.push(text(left - 10, cy + 4, r.label, { size: r.emphasis ? 12 : 11.5, anchor: 'end', ...(r.emphasis ? { weight: 'bold' as const } : {}) }));
    body.push(line(sx(r.lo), cy, sx(r.hi), cy, { stroke: r.color, width: 2.4 }));
    body.push(line(sx(r.lo), cy - 5, sx(r.lo), cy + 5, { stroke: r.color, width: 2 }), line(sx(r.hi), cy - 5, sx(r.hi), cy + 5, { stroke: r.color, width: 2 }));
    body.push(circle(sx(r.value), cy, 5.5, { fill: r.color, stroke: THEME.text, width: 0.6, opacity: 0.6 }));
    body.push(text(sx(r.hi) + 8, cy + 4, `${r.value.toFixed(2)}  (${r.lo.toFixed(2)}-${r.hi.toFixed(2)})`, { size: 10 }));
  });
  body.push(text(area.x, area.y + area.h + 54, 'dot: factor on all 80 dishes | bar: 5th-95th percentile over bootstrap resamples | line: 1.00', { size: 10 }));
  return svgDoc(W, H, o.title, o.desc, body);
}
