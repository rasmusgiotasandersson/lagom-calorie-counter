/** Line chart of the error of a running total against the number of meals in it. */

import type { PeriodError } from '../metrics';
import { axisBottom, axisLeft, chartTitle, circle, line, linearScale, logScale, NEUTRAL, polyline, svgDoc, text, type Rect } from './core';

export interface OverTimeOpts {
  readonly title: string;
  readonly subtitle: string;
  readonly desc: string;
  readonly color: string;
  readonly points: readonly { readonly label: string; readonly meals: number; readonly raw: PeriodError; readonly app: PeriodError }[];
}

export function overTimeChart(o: OverTimeOpts): string {
  const W = 800;
  const area: Rect = { x: 64, y: 62, w: W - 64 - 40, h: 420 };
  const H = area.y + area.h + 74;
  const top = Math.ceil((Math.max(...o.points.flatMap((p) => [p.raw.p90, p.app.p90])) * 100) / 10) * 10;
  const sx = logScale([0.8, 1400], [area.x, area.x + area.w]);
  const sy = linearScale([0, top], [area.y + area.h, area.y]);
  const labels = new Map(o.points.map((p) => [p.meals, p.label]));
  const body = [
    ...chartTitle(o.title, o.subtitle),
    ...axisBottom(sx, area, { label: 'Length of the period (log scale)', ticks: o.points.map((p) => p.meals), format: (v) => labels.get(v) ?? '' }),
    ...axisLeft(sy, area, { label: 'Error of the total (%)', format: (v) => `${v}%` }),
  ];
  const series = (get: (p: OverTimeOpts['points'][number]) => PeriodError, color: string, dy: number) => {
    const at = (f: (e: PeriodError) => number) => o.points.map((p) => [sx(p.meals), sy(f(get(p)) * 100)] as const);
    body.push(polyline(at((e) => e.p90), { stroke: color, width: 1.4, dash: '5 4' }), polyline(at((e) => e.mean), { stroke: color, width: 2.4 }));
    o.points.forEach((p) => {
      const y = sy(get(p).mean * 100);
      body.push(circle(sx(p.meals), y, 3.5, { fill: color }));
      if (p.meals >= 21) body.push(text(sx(p.meals), y + dy, `${(get(p).mean * 100).toFixed(1)}%`, { size: 10.5, anchor: 'middle', fill: color }));
    });
  };
  series((p) => p.raw, NEUTRAL, -8);
  series((p) => p.app, o.color, -8);
  const ly = H - 12;
  body.push(
    line(area.x, ly - 4, area.x + 22, ly - 4, { stroke: NEUTRAL, width: 2.4 }),
    text(area.x + 28, ly, 'raw (no correction)', { size: 10.5 }),
    line(area.x + 170, ly - 4, area.x + 192, ly - 4, { stroke: o.color, width: 2.4 }),
    text(area.x + 198, ly, 'gram factor applied, as in the app', { size: 10.5 }),
  );
  return svgDoc(W, H, o.title, o.desc, body);
}
