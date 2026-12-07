/** Parse a number typed in a locale-aware keyboard: accepts "," or "." as the decimal mark. NaN when not a number. */
export function parseDecimal(text: string): number {
  const cleaned = text.trim().replace(/\s/g, '').replace(',', '.');
  if (cleaned === '' || !/^\d*\.?\d*$/.test(cleaned) || cleaned === '.') return NaN;
  return Number(cleaned);
}

/**
 * Parse an amount typed as a number of portions: a decimal ("1,5"), a fraction ("1/2", "3/4") or a mixed number
 * ("1 1/2"). NaN when it is none of these or is not above zero.
 */
export function parseAmount(text: string): number {
  const t = text.trim().replace(/\s+/g, ' ');
  const mixed = /^(\d+) (\d+)\/(\d+)$/.exec(t);
  const fraction = /^(\d+)\/(\d+)$/.exec(t);
  let n: number;
  if (mixed) n = Number(mixed[2]) / Number(mixed[3]) + Number(mixed[1]);
  else if (fraction) n = Number(fraction[1]) / Number(fraction[2]);
  else n = t.includes(' ') ? NaN : parseDecimal(t);
  return Number.isFinite(n) && n > 0 ? n : NaN;
}

/** The smallest portion count the stepper goes down to. */
export const MIN_PORTIONS = 0.25;

/** One portion more: the next whole number above the count (1 to 2, 1.5 to 2, 0.5 to 1). */
export const portionsUp = (count: number): number => Math.floor(count + 1e-9) + 1;

/** One portion less: the next whole number below when above 1 (2 to 1, 2.5 to 2), otherwise half of it, down to a quarter. */
export function portionsDown(count: number): number {
  if (count > 1 + 1e-9) return Math.ceil(count - 1e-9) - 1;
  return Math.max(MIN_PORTIONS, count / 2);
}
