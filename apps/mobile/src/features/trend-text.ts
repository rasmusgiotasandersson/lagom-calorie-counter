/** What the weight screen says about the fitted line, as a case and numbers; the wording is in the interface strings. Pure. */

import type { TrendFit } from '@scc/core';

export type TrendStatement =
  | { readonly kind: 'tooFew' }
  | { readonly kind: 'none'; readonly since: string }
  | {
      readonly kind: 'down' | 'up';
      readonly since: string;
      /** Pace as positive magnitudes, one decimal. */
      readonly week: string;
      readonly month: string;
      /** Signed, one decimal. */
      readonly change: string;
      /** The pace per week plus and minus two standard errors, as positive magnitudes in the direction of the pace (a clear pace's range never crosses zero). */
      readonly low: string;
      readonly high: string;
    };

export interface TrendFormat {
  readonly magnitude: (n: number) => string;
  readonly signed: (n: number) => string;
  readonly day: (day: string) => string;
}

/** Which of the four statements applies to a fit, with its numbers formatted. */
export function trendStatement(fit: TrendFit | undefined, format: TrendFormat): TrendStatement {
  if (!fit) return { kind: 'tooFew' };
  const since = format.day(fit.from);
  // A pace that rounds to zero is no direction worth stating.
  if (!fit.clear || format.magnitude(Math.abs(fit.perWeek)) === format.magnitude(0)) return { kind: 'none', since };
  const [a, b] = fit.perWeekRange;
  const sign = fit.perWeek < 0 ? -1 : 1;
  // Shown as the loss (or gain) a week, so a loss range reads low to high in the direction of the pace.
  const [low, high] = sign < 0 ? [-b, -a] : [a, b];
  return {
    kind: sign < 0 ? 'down' : 'up',
    since,
    week: format.magnitude(Math.abs(fit.perWeek)),
    month: format.magnitude(Math.abs(fit.perMonth)),
    change: format.signed(fit.change),
    low: format.magnitude(low),
    high: format.magnitude(high),
  };
}
