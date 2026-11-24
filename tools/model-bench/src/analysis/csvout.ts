/** CSV writing with a column spec that also documents itself (the data README is generated from it). */

export function csvField(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(Number(v.toPrecision(10))) : '';
  const s = typeof v === 'boolean' ? String(v) : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export interface Column<T> {
  readonly name: string;
  readonly doc: string;
  readonly get: (row: T) => unknown;
}

export function toCsv<T>(columns: readonly Column<T>[], rows: readonly T[]): string {
  const lines = [columns.map((c) => csvField(c.name)).join(',')];
  for (const r of rows) lines.push(columns.map((c) => csvField(c.get(r))).join(','));
  return lines.join('\n') + '\n';
}

export const describeColumns = <T>(columns: readonly Column<T>[]): string =>
  columns.map((c) => `- \`${c.name}\`: ${c.doc}`).join('\n');
