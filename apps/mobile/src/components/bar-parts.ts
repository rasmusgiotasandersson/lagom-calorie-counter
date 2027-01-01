/** Where a bar's parts end, as shares of its width. */
export interface BarParts {
  /** The part up to the limit. */
  readonly fill: number;
  /** The limit, when the value is past it: from here to the end is what went over. */
  readonly limit?: number;
  readonly mark?: number;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/**
 * `value` and `mark` are shares of the limit (target or budget). Past the limit the bar's whole width
 * stands for the value, so the limit and the mark move left.
 */
export function barParts(value: number, mark?: number): BarParts {
  const total = Number.isFinite(value) && value > 1 ? value : 1;
  return {
    fill: total > 1 ? 1 / total : clamp01(value),
    ...(total > 1 ? { limit: 1 / total } : {}),
    ...(mark !== undefined ? { mark: clamp01(mark) / total } : {}),
  };
}
