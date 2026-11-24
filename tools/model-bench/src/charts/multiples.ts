/** Small multiples: one predicted-vs-true panel per model on shared log-log axes. */

import {
  axisBottom, axisLeft, chartTitle, circle, line, logScale, svgDoc, text, THEME, type Rect,
} from './core';

export interface PanelData {
  readonly label: string;
  readonly sub: string;
  readonly color: string;
  readonly emphasis?: boolean;
  readonly points: readonly { readonly truth: number; readonly pred: number }[];
  /** sum(pred) / sum(truth): the drawn through-origin line pred = ratio x truth. */
  readonly ratio: number;
}

export interface MultiplesOpts {
  readonly title: string;
  readonly subtitle?: string;
  readonly desc: string;
  readonly xLabel: string;
  readonly yLabel: string;
  readonly panels: readonly PanelData[];
  readonly domain: readonly [number, number];
  readonly ticks: readonly number[];
  readonly cols?: number;
  readonly width?: number;
}

const kfmt = (v: number): string => (v >= 1000 ? `${v / 1000}k` : String(v));

export function multiplesChart(o: MultiplesOpts): string {
  const W = o.width ?? 800;
  const cols = o.cols ?? 4;
  const rows = Math.ceil(o.panels.length / cols);
  const left = 62;
  const right = 14;
  const gapX = 16;
  const gapY = 44;
  const pw = (W - left - right - gapX * (cols - 1)) / cols;
  const ph = pw;
  const top = 58;
  const H = top + rows * (ph + gapY) + 30;
  const body: string[] = [...chartTitle(o.title, o.subtitle)];

  o.panels.forEach((p, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const area: Rect = { x: left + c * (pw + gapX), y: top + r * (ph + gapY) + 16, w: pw, h: ph };
    const sx = logScale(o.domain, [area.x, area.x + area.w]);
    const sy = logScale(o.domain, [area.y + area.h, area.y]);
    body.push(
      ...axisBottom(sx, area, { ticks: o.ticks, noLabels: i + cols < o.panels.length, fontSize: 9, format: kfmt }),
      ...axisLeft(sy, area, { ticks: o.ticks, noLabels: c > 0, fontSize: 9, format: kfmt }),
    );
    body.push(line(sx(o.domain[0]), sy(o.domain[0]), sx(o.domain[1]), sy(o.domain[1]), { dash: '4 3', width: 1.2, opacity: 0.9 }));
    const x0 = Math.max(o.domain[0], o.domain[0] / p.ratio);
    const x1 = Math.min(o.domain[1], o.domain[1] / p.ratio);
    if (x1 > x0) body.push(line(sx(x0), sy(x0 * p.ratio), sx(x1), sy(x1 * p.ratio), { stroke: p.color, width: 2.2 }));
    for (const pt of p.points) {
      if (!(pt.truth > 0 && pt.pred > 0)) continue;
      const x = sx(Math.min(o.domain[1], Math.max(o.domain[0], pt.truth)));
      const y = sy(Math.min(o.domain[1], Math.max(o.domain[0], pt.pred)));
      body.push(circle(x, y, 2.6, { fill: p.color, fillOpacity: 0.65 }));
    }
    body.push(text(area.x, area.y - 6, p.label, { size: 10.5, ...(p.emphasis ? { weight: 'bold' as const } : {}) }));
    body.push(text(area.x + area.w, area.y - 6, p.sub, { size: 9.5, anchor: 'end' }));
  });
  body.push(text(left + (W - left - right) / 2, H - 8, o.xLabel, { size: 12, anchor: 'middle' }));
  body.push(text(16, top + (H - top) / 2, o.yLabel, { size: 12, anchor: 'middle', rotate: -90 }));
  body.push(text(W - right, 24, 'dashed: y = x   solid: fitted pred = ratio x truth', { size: 10, anchor: 'end', fill: THEME.text }));
  return svgDoc(W, H, o.title, o.desc, body);
}
