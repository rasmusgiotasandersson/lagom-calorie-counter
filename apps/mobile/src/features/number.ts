/** Parse a number typed in a locale-aware keyboard: accepts "," or "." as the decimal mark. NaN when not a number. */
export function parseDecimal(text: string): number {
  const cleaned = text.trim().replace(/\s/g, '').replace(',', '.');
  if (cleaned === '' || !/^\d*\.?\d*$/.test(cleaned) || cleaned === '.') return NaN;
  return Number(cleaned);
}
