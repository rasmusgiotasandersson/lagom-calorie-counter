/** Horizontal box plus strip plot: one row per category, the individual values drawn as jittered dots. */

import {
  axisBottom, chartTitle, circle, clamp, diamond, jitter, line, linearScale, logScale, polygon, rect, svgDoc, text,
  THEME, type Rect,
} from './core';
import { boxStats } from '../analysis/stats';

export interface BoxRow {
  readonly label: string;
  readonly color: string;
  readonly values: readonly number[];
  readonly emphasis?: boolean;
}

export interface BoxStripOpts {
  readonly title: string;
  readonly subtitle?: string;
  readonly desc: string;
  readonly xLabel: string;
  readonly rows: readonly BoxRow[];
  /** Visible domain; values outside are drawn at the edge as triangles and counted. */
  readonly domain: readonly [number, number];
  readonly xLog?: boolean;
  /** Reference line (for example 0 for signed error). */
  readonly refLine?: number;
  readonly xFormat?: (v: number) => string;
  readonly xTicks?: readonly number[];
  readonly width?: number;
  readonly rowHeight?: number;
}

export function boxStripChart(o: BoxStripOpts): string {
  const W = o.width ?? 800;
  const rh = o.rowHeight ?? 34;
  const left = 222;
  const area: Rect = { x: left, y: 56, w: W - left - 34, h: rh * o.rows.length };
  const H = area.y + area.h + 62;
  const sx = (o.xLog ? logScale : linearScale)(o.domain, [area.x, area.x + area.w]);
  const body: string[] = [...chartTitle(o.title, o.subtitle)];
  body.push(...axisBottom(sx, area, { label: o.xLabel, ...(o.xFormat ? { format: o.xFormat } : {}), ...(o.xTicks ? { ticks: o.xTicks } : {}) }));
  if (o.refLine !== undefined) body.push(line(sx(o.refLine), area.y, sx(o.refLine), area.y + area.h, { width: 1.5, opacity: 0.9 }));

  o.rows.forEach((row, ri) => {
    const cy = area.y + rh * ri + rh / 2;
    if (ri % 2 === 1) body.push(rect(4, area.y + rh * ri, W - 8, rh, { fill: THEME.text, fillOpacity: 0.06 }));
    body.push(text(left - 10, cy + 4, row.label, { size: row.emphasis ? 12 : 11.5, anchor: 'end', ...(row.emphasis ? { weight: 'bold' as const } : {}) }));
    const st = boxStats(row.values);
    const X = (v: number) => sx(clamp(v, o.domain[0], o.domain[1]));
    if (st.n === 0) return;
    const bh = rh * 0.42;
    body.push(line(X(st.whiskerLo), cy, X(st.q1), cy, { stroke: row.color, width: 1.4 }));
    body.push(line(X(st.q3), cy, X(st.whiskerHi), cy, { stroke: row.color, width: 1.4 }));
    body.push(rect(X(st.q1), cy - bh / 2, Math.max(1, X(st.q3) - X(st.q1)), bh, { fill: row.color, fillOpacity: 0.22, stroke: row.color, width: 1.4 }));
    body.push(line(X(st.median), cy - bh / 2, X(st.median), cy + bh / 2, { stroke: row.color, width: 2.6 }));
    let off = 0;
    row.values.forEach((v, i) => {
      if (!Number.isFinite(v)) return;
      const y = cy + jitter(i) * (rh * 0.72);
      if (v < o.domain[0] || v > o.domain[1]) {
        const x = X(v);
        const d = v < o.domain[0] ? 1 : -1;
        body.push(polygon([[x, y], [x + d * 7, y - 4], [x + d * 7, y + 4]], { fill: row.color, opacity: 0.8 }));
        off++;
      } else body.push(circle(sx(v), y, 2.4, { fill: row.color, fillOpacity: 0.6 }));
    });
    body.push(diamond(X(st.mean), cy, 5, { fill: 'none', stroke: row.color }));
    if (off > 0) body.push(text(area.x + area.w + 4, cy + 4, `${off} off`, { size: 10 }));
  });

  const ly = area.y + area.h + 52;
  body.push(
    rect(area.x, ly - 8, 14, 8, { fill: THEME.text, fillOpacity: 0.25, stroke: THEME.text, width: 1 }),
    text(area.x + 20, ly, 'box: quartiles, line: median, whiskers: 1.5 IQR', { size: 10 }),
    diamond(area.x + 290, ly - 4, 5, { fill: 'none', stroke: THEME.text }),
    text(area.x + 300, ly, 'mean', { size: 10 }),
    polygon([[area.x + 340, ly - 4], [area.x + 347, ly - 8], [area.x + 347, ly]], { fill: THEME.text, opacity: 0.8 }),
    text(area.x + 352, ly, 'off-scale (count at right edge)', { size: 10 }),
  );
  return svgDoc(W, H, o.title, o.desc, body);
}
