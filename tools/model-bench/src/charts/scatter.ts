/** Labelled scatter chart with collision-avoiding labels, optional log x and a highlighted Pareto front. */

import {
  axisBottom, axisLeft, chartTitle, circle, linearScale, logScale, polyline, rect, svgDoc, text, textWidth,
  type Rect, THEME,
} from './core';

export interface ScatterPoint {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly emphasis?: boolean;
}

export interface ScatterOpts {
  readonly title: string;
  readonly subtitle?: string;
  readonly desc: string;
  readonly xLabel: string;
  readonly yLabel: string;
  readonly points: readonly ScatterPoint[];
  readonly xLog?: boolean;
  readonly xDomain?: readonly [number, number];
  readonly yDomain?: readonly [number, number];
  readonly xTicks?: readonly number[];
  readonly xFormat?: (v: number) => string;
  readonly yFormat?: (v: number) => string;
  /** Ids on the Pareto front (both axes minimised), drawn as a stepped line and rings. */
  readonly front?: readonly string[];
  readonly width?: number;
  readonly height?: number;
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const overlap = (a: Box, b: Box): number => {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > 0 && h > 0 ? w * h : 0;
};

/**
 * Place a label for each point in priority order. Candidate positions around the marker are tried in turn; the first
 * that overlaps no placed label, marker or the plot edge wins, otherwise the one with the least overlap.
 */
export function placeLabels(
  pts: readonly { x: number; y: number; w: number; r: number }[],
  bounds: Box,
  order: readonly number[],
  fontSize = 11,
  obstacles: readonly Box[] = [],
): { x: number; y: number; anchor: 'start' | 'end' | 'middle' }[] {
  const markers: Box[] = pts.map((p) => ({ x0: p.x - p.r - 1, y0: p.y - p.r - 1, x1: p.x + p.r + 1, y1: p.y + p.r + 1 }));
  const placed: Box[] = [];
  const result = new Array<{ x: number; y: number; anchor: 'start' | 'end' | 'middle' }>(pts.length);
  const h = fontSize + 2;
  for (const i of order) {
    const p = pts[i]!;
    const g = p.r + 4;
    const cands: { x: number; y: number; anchor: 'start' | 'end' | 'middle'; box: Box }[] = [];
    const add = (dx: number, dy: number, anchor: 'start' | 'end' | 'middle') => {
      const x = p.x + dx;
      const yBase = p.y + dy; // text baseline
      const x0 = anchor === 'start' ? x : anchor === 'end' ? x - p.w : x - p.w / 2;
      cands.push({ x, y: yBase, anchor, box: { x0, y0: yBase - fontSize, x1: x0 + p.w, y1: yBase + h - fontSize } });
    };
    for (const k of [1, 2.2]) {
      add(g * k, fontSize * 0.35, 'start');
      add(-g * k, fontSize * 0.35, 'end');
      add(0, -g * k - 1, 'middle');
      add(0, g * k + fontSize, 'middle');
      add(g * k * 0.8, -g * k * 0.8, 'start');
      add(g * k * 0.8, g * k * 0.8 + fontSize, 'start');
      add(-g * k * 0.8, -g * k * 0.8, 'end');
      add(-g * k * 0.8, g * k * 0.8 + fontSize, 'end');
    }
    let best = cands[0]!;
    let bestCost = Infinity;
    for (const c of cands) {
      let cost = 0;
      for (const b of placed) cost += overlap(c.box, b);
      for (const b of obstacles) cost += overlap(c.box, b) * 2;
      markers.forEach((m, j) => {
        if (j !== i) cost += overlap(c.box, m) * 2;
      });
      const outX = Math.max(0, bounds.x0 - c.box.x0) + Math.max(0, c.box.x1 - bounds.x1);
      const outY = Math.max(0, bounds.y0 - c.box.y0) + Math.max(0, c.box.y1 - bounds.y1);
      cost += (outX + outY) * 20;
      if (cost < bestCost) {
        bestCost = cost;
        best = c;
      }
      if (cost === 0) break;
    }
    placed.push(best.box);
    result[i] = { x: best.x, y: best.y, anchor: best.anchor };
  }
  return result;
}

export function scatterChart(o: ScatterOpts): string {
  const W = o.width ?? 800;
  const H = o.height ?? 520;
  const area: Rect = { x: 70, y: 62, w: W - 70 - 40, h: H - 62 - 62 };
  const xs = o.points.map((p) => p.x);
  const ys = o.points.map((p) => p.y);
  const xDomain = o.xDomain ?? (o.xLog ? ([Math.min(...xs) / 1.6, Math.max(...xs) * 1.6] as const) : ([Math.min(...xs) - pad(xs), Math.max(...xs) + pad(xs)] as const));
  const yDomain = o.yDomain ?? ([Math.max(0, Math.min(...ys) - pad(ys)), Math.max(...ys) + pad(ys)] as const);
  const sx = (o.xLog ? logScale : linearScale)(xDomain, [area.x, area.x + area.w]);
  const sy = linearScale(yDomain, [area.y + area.h, area.y]);

  const body: string[] = [...chartTitle(o.title, o.subtitle)];
  body.push(
    ...axisBottom(sx, area, { label: o.xLabel, ...(o.xFormat ? { format: o.xFormat } : {}), ...(o.xTicks ? { ticks: o.xTicks } : {}) }),
    ...axisLeft(sy, area, { label: o.yLabel, ...(o.yFormat ? { format: o.yFormat } : {}) }),
  );

  const stairSegments: [[number, number], [number, number]][] = [];
  const frontPts = (o.front ?? []).map((id) => o.points.find((p) => p.id === id)).filter((p) => p !== undefined).sort((a, b) => a.x - b.x);
  if (frontPts.length > 1) {
    const path: [number, number][] = [];
    frontPts.forEach((p, i) => {
      const x = sx(p.x);
      const y = sy(p.y);
      if (i > 0) path.push([x, path[path.length - 1]![1]]);
      path.push([x, y]);
    });
    const last = frontPts[frontPts.length - 1]!;
    path.push([area.x + area.w, sy(last.y)]);
    for (let i = 1; i < path.length; i++) stairSegments.push([path[i - 1]!, path[i]!]);
    body.push(polyline(path, { stroke: THEME.text, width: 1.5, dash: '5 4', opacity: 0.9 }));
  }

  const px = o.points.map((p) => ({ x: sx(p.x), y: sy(p.y), w: textWidth(p.label, p.emphasis ? 12 : 11) + 2, r: p.emphasis ? 8 : 6 }));
  const order = o.points
    .map((p, i) => ({ i, k: p.emphasis ? 0 : (o.front ?? []).includes(p.id) ? 1 : 2 }))
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map((e) => e.i);
  const obstacles: Box[] = [];
  for (const [a, b] of stairSegments) {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
    for (let k = 0; k <= n; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / n;
      const y = a[1] + ((b[1] - a[1]) * k) / n;
      obstacles.push({ x0: x - 2, y0: y - 2, x1: x + 2, y1: y + 2 });
    }
  }
  const labels = placeLabels(px, { x0: area.x + 3, y0: 48, x1: W - 4, y1: H - 4 }, order, 11, obstacles);

  const front = new Set(o.front ?? []);
  o.points.forEach((p, i) => {
    const m = px[i]!;
    if (front.has(p.id)) body.push(circle(m.x, m.y, m.r + 4, { stroke: p.color, width: 1.5, opacity: 0.9 }));
    body.push(circle(m.x, m.y, m.r, { fill: p.color, fillOpacity: 0.9, stroke: THEME.text, width: 0.6, opacity: 0.6 }));
  });
  o.points.forEach((p, i) => {
    const l = labels[i]!;
    body.push(text(l.x, l.y, p.label, { size: p.emphasis ? 12 : 11, anchor: l.anchor, ...(p.emphasis ? { weight: 'bold' as const } : {}) }));
  });
  if (front.size > 0) {
    
    const legend = 'Pareto front: no model is both cheaper and more accurate';
    body.push(circle(W - 346, 20, 7, { stroke: THEME.text, width: 1.5, opacity: 0.9 }), text(W - 332, 24, legend, { size: 11 }));
  }
  return svgDoc(W, H, o.title, o.desc, body);
}

const pad = (v: readonly number[]): number => Math.max(1e-9, (Math.max(...v) - Math.min(...v)) * 0.08);
