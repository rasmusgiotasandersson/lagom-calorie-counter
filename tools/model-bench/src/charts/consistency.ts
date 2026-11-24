/** Consistency strips: for each view-dish, the five predictions (overhead and A-D) relative to the truth. */

import {
  axisLeft, chartTitle, circle, diamond, line, linearScale, logScale, svgDoc, text, clamp, THEME, type Rect,
} from './core';

export interface ConsistencyPanel {
  readonly label: string;
  readonly color: string;
  readonly emphasis?: boolean;
  /** Per dish in x order: predicted/truth ratio per view. */
  readonly dishes: readonly { readonly truthLabel: string; readonly overhead: number | undefined; readonly sides: readonly number[]; readonly cv: number }[];
  readonly meanCv: number;
}

export interface ConsistencyOpts {
  readonly title: string;
  readonly subtitle?: string;
  readonly desc: string;
  readonly panels: readonly ConsistencyPanel[];
  readonly xLabel: string;
  readonly domain: readonly [number, number];
  readonly ticks: readonly number[];
  readonly width?: number;
}

export function consistencyChart(o: ConsistencyOpts): string {
  const W = o.width ?? 800;
  const left = 62;
  const right = 20;
  const ph = 118;
  const gap = 34;
  const top = 60;
  const H = top + o.panels.length * (ph + gap) + 26;
  const n = Math.max(...o.panels.map((p) => p.dishes.length));
  const body: string[] = [...chartTitle(o.title, o.subtitle)];
  const sx = linearScale([-0.7, n - 0.3], [left, W - right]);
  o.panels.forEach((p, pi) => {
    const area: Rect = { x: left, y: top + pi * (ph + gap) + 14, w: W - left - right, h: ph };
    const sy = logScale(o.domain, [area.y + area.h, area.y]);
    body.push(...axisLeft(sy, area, { ticks: o.ticks, format: (v) => `${v}x`, fontSize: 10 }));
    body.push(line(area.x, sy(1), area.x + area.w, sy(1), { width: 1.6, opacity: 0.95 }));
    body.push(text(area.x, area.y - 5, p.label, { size: 11.5, weight: p.emphasis ? 'bold' : 'normal' }));
    body.push(text(area.x + area.w, area.y - 5, `mean CV ${(p.meanCv * 100).toFixed(1)}%`, { size: 10.5, anchor: 'end' }));
    const Y = (v: number) => sy(clamp(v, o.domain[0], o.domain[1]));
    p.dishes.forEach((d, i) => {
      const x = sx(i);
      const all = [...d.sides, ...(d.overhead !== undefined ? [d.overhead] : [])].filter(Number.isFinite);
      if (all.length === 0) return;
      body.push(line(x, Y(Math.min(...all)), x, Y(Math.max(...all)), { stroke: p.color, width: 1.2, opacity: 0.55 }));
      for (const v of d.sides) if (Number.isFinite(v)) body.push(circle(x, Y(v), 3.2, { fill: p.color, fillOpacity: 0.8 }));
      if (d.overhead !== undefined) body.push(diamond(x, Y(d.overhead), 4.8, { fill: 'none', stroke: p.color }));
      if (pi === o.panels.length - 1) body.push(text(x, area.y + area.h + 14, d.truthLabel, { size: 9, anchor: 'middle' }));
    });
  });
  const by = H - 22;
  body.push(text(left + (W - left - right) / 2, by + 8, o.xLabel, { size: 11, anchor: 'middle' }));
  body.push(
    circle(W - 250, 24, 3.2, { fill: THEME.text }),
    text(W - 243, 28, 'side-camera frame A-D', { size: 10 }),
    diamond(W - 120, 24, 4.8, { fill: 'none', stroke: THEME.text }),
    text(W - 112, 28, 'overhead', { size: 10 }),
  );
  return svgDoc(W, H, o.title, o.desc, body);
}
