/** How a stretch of the bar stands against the target and the need: within the target, over it, or over both. */
export type BarTone = 'within' | 'over' | 'overBoth';

/** Positions as shares of the bar's width. */
export interface BarParts {
  readonly segments: readonly { readonly from: number; readonly to: number; readonly tone: BarTone }[];
  /** Absent when the target is the only thing on the bar: its end says it, with no line or name. */
  readonly target?: number;
  readonly need?: number;
  readonly pace?: number;
  /** The part to bring out, cut where the fill changes tone. */
  readonly chosen?: BarParts['segments'];
}

/** A stretch of what was eaten, kcal: where it starts and how much it is. */
export interface BarPart {
  readonly start: number;
  readonly amount: number;
}

const amount = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

/**
 * The bar's whole width is the target until that is passed, then the larger of what was eaten and the energy need.
 * The two limits can come in either order, and a need past the end of the bar has no line. A pace at the target is left out: it is the same line.
 */
export function barParts(eaten: number, target: number, need?: number, pace?: number, part?: BarPart): BarParts {
  const e = amount(eaten);
  const t = amount(target);
  const n = need === undefined ? undefined : amount(need);
  const full = (e > t || t === 0 ? Math.max(e, t, n ?? 0) : t) || 1;
  const segment = (from: number, to: number, tone: BarTone) => (to > from ? [{ from: from / full, to: to / full, tone }] : []);
  // Over the target the rest is "over" up to a need above it, and "over both" from the higher of the two.
  const both = n === undefined ? e : Math.max(t, n);
  const from = Math.min(e, amount(part?.start ?? 0));
  const to = Math.min(e, from + amount(part?.amount ?? 0));
  const segments: BarParts['segments'] = [...segment(0, Math.min(e, t), 'within'), ...segment(t, Math.min(e, both), 'over'), ...segment(both, e, 'overBoth')];
  const chosen = segments.flatMap((x) => {
    const cut = { ...x, from: Math.max(x.from, from / full), to: Math.min(x.to, to / full) };
    return cut.to > cut.from ? [cut] : [];
  });
  return {
    segments,
    ...(chosen.length ? { chosen } : {}),
    ...(e > t || (n !== undefined && n <= full) ? { target: t / full } : {}),
    ...(n !== undefined && n <= full ? { need: n / full } : {}),
    ...(pace !== undefined && Math.round(pace) !== Math.round(t) ? { pace: amount(pace) / full } : {}),
  };
}
