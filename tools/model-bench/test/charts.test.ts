import { describe, expect, it } from 'vitest';
import { buildCharts } from '../src/charts/index';
import { HIGHLIGHT, NEUTRAL, PALETTE, THEME, linearScale, logScale, logTicks, modelColors, niceTicks } from '../src/charts/core';
import { placeLabels } from '../src/charts/scatter';
import { syntheticDataset } from './fixtures';

/** Minimal well-formedness check: balanced tags, quoted attributes, escaped text. */
function checkXml(xml: string): void {
  const stack: string[] = [];
  const tag = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g;
  let pos = 0;
  let m: RegExpExecArray | null;
  const body = xml.replace(/^<\?xml[^>]*\?>\s*/, '');
  while ((m = tag.exec(body))) {
    const between = body.slice(pos, m.index);
    expect(between).not.toMatch(/[<>]/);
    expect(between.replace(/&(amp|lt|gt|quot|apos);/g, '')).not.toContain('&');
    pos = tag.lastIndex;
    const [, close, name, , self] = m;
    if (self) continue;
    if (close) expect(stack.pop()).toBe(name);
    else stack.push(name!);
  }
  expect(body.slice(pos).trim()).toBe('');
  expect(stack).toEqual([]);
}

const lum = (hex: string): number => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contrast = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

describe('chart theme', () => {
  it('text grey has about 4:1 contrast on white and on #1e1e1e; data colours at least 2.9:1', () => {
    expect(contrast(THEME.text, '#ffffff')).toBeGreaterThan(4);
    expect(contrast(THEME.text, '#1e1e1e')).toBeGreaterThan(4);
    for (const c of [...PALETTE, HIGHLIGHT, NEUTRAL]) {
      expect(contrast(c, '#ffffff')).toBeGreaterThan(2.9);
      expect(contrast(c, '#1e1e1e')).toBeGreaterThan(2.9);
    }
  });

  it('assigns stable colours independent of order, with the chosen model highlighted', () => {
    const ids = ['m/b', 'm/a', 'm/c'];
    const a = modelColors(ids, 'm/b');
    const b = modelColors([...ids].reverse(), 'm/b');
    expect([...a].sort()).toEqual([...b].sort());
    expect(a.get('m/b')).toBe(HIGHLIGHT);
    expect(new Set(a.values()).size).toBe(3);
  });
});

describe('scales and ticks', () => {
  it('maps linear and log domains onto ranges', () => {
    expect(linearScale([0, 10], [100, 200])(5)).toBe(150);
    const l = logScale([1, 100], [0, 200]);
    expect(l(10)).toBeCloseTo(100);
    expect(l.log).toBe(true);
  });

  it('produces nice ticks', () => {
    expect(niceTicks(0, 100, 5)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(logTicks(0.5, 20)).toEqual([0.5, 1, 2, 5, 10, 20]);
  });
});

describe('label placement', () => {
  it('does not overlap labels of nearby points when there is room', () => {
    const pts = [
      { x: 200, y: 200, w: 80, r: 6 },
      { x: 215, y: 205, w: 80, r: 6 },
      { x: 230, y: 195, w: 80, r: 6 },
    ];
    const out = placeLabels(pts, { x0: 0, y0: 0, x1: 600, y1: 400 }, [0, 1, 2]);
    const boxes = out.map((l, i) => {
      const x0 = l.anchor === 'start' ? l.x : l.anchor === 'end' ? l.x - pts[i]!.w : l.x - pts[i]!.w / 2;
      return { x0, y0: l.y - 11, x1: x0 + pts[i]!.w, y1: l.y + 2 };
    });
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlap = Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0);
        expect(overlap).toBe(false);
      }
    }
  });
});

describe('chart rendering', () => {
  const { ds } = syntheticDataset();
  const { svgs } = buildCharts(ds, 'a/one');

  it('renders every chart as well-formed SVG with a viewBox, title and no NaN', () => {
    expect(Object.keys(svgs).sort()).toEqual([
      'consistency',
      'correction-factor',
      'cost-vs-accuracy',
      'error-over-time',
      'ingredients-precision-recall',
      'kcal-error-distribution',
      'latency',
      'mass-error-distribution',
      'predicted-vs-true-kcal',
      'predicted-vs-true-mass',
      'weekly-error-kcal',
      'weekly-error-mass',
    ]);
    for (const [name, svg] of Object.entries(svgs)) {
      expect(svg, name).toMatch(/^<svg [^>]*viewBox="0 0 \d+ \d+"/);
      expect(svg, name).toContain('<title>');
      expect(svg, name).not.toMatch(/NaN|undefined|Infinity/);
      checkXml(svg);
    }
  });

  it('is deterministic', () => {
    expect(buildCharts(ds, 'a/one').svgs).toEqual(svgs);
  });
});
