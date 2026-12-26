/** What the weight screen says about the fitted rate, as a case and numbers; the wording is in the interface strings. Pure. */

import type { TrendFit } from '@scc/core';

export type TrendStatement =
  | { readonly kind: 'tooFew' }
  | {
      readonly kind: 'down' | 'up' | 'level';
      readonly since: string;
      /** Pace as positive magnitudes, one decimal. */
      readonly week: string;
      readonly month: string;
      /** Signed, one decimal. */
      readonly change: string;
      /**
       * Where the pace a week probably lies. `within`: the range stays on the side of the pace, `low` to `high` in its
       * direction. `across`: it reaches both ways, `low` kg down to `high` kg up.
       */
      readonly range: { readonly kind: 'within' | 'across'; readonly low: string; readonly high: string };
    };

export interface TrendFormat {
  readonly magnitude: (n: number) => string;
  readonly signed: (n: number) => string;
  readonly day: (day: string) => string;
}

/** Which statement applies to a fit, with its numbers formatted. A rate is always stated, with its range. */
export function trendStatement(fit: TrendFit | undefined, format: TrendFormat): TrendStatement {
  if (!fit) return { kind: 'tooFew' };
  const zero = format.magnitude(0);
  const week = format.magnitude(Math.abs(fit.perWeek));
  // A pace that rounds to zero is no direction worth stating.
  const kind = week === zero ? 'level' : fit.perWeek < 0 ? 'down' : 'up';
  const [a, b] = fit.perWeekRange;
  // An end that rounds to zero reaches neither way.
  const across = kind === 'level' || (format.magnitude(Math.abs(a)) !== zero && format.magnitude(Math.abs(b)) !== zero && a < 0 && b > 0);
  const [near, far] = [Math.abs(a), Math.abs(b)].sort((x, y) => x - y) as [number, number];
  const range = across
    ? ({ kind: 'across', low: format.magnitude(Math.max(0, -a)), high: format.magnitude(Math.max(0, b)) } as const)
    : ({ kind: 'within', low: format.magnitude(near), high: format.magnitude(far) } as const);
  return { kind, since: format.day(fit.from), week, month: format.magnitude(Math.abs(fit.perMonth)), change: format.signed(fit.change), range };
}
