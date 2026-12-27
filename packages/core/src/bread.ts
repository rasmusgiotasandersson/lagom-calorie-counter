/**
 * Kinds of bread that are never taken for each other: a crispbread for soft bread, a flatbread for a loaf, coarse for
 * white. The kind is a model's judgement, made of a database food once and of a meal's bread when it is read; this
 * only compares the answers. What either side leaves unsaid never counts against.
 */

export interface BreadKind {
  readonly texture?: 'crisp' | 'soft';
  readonly grain?: 'white' | 'coarse';
  /** Of soft bread: a flatbread (polarbröd, pita) or a loaf, its slices and rolls. */
  readonly shape?: 'flat' | 'loaf';
}

export function otherBread(a: BreadKind | undefined, b: BreadKind | undefined): boolean {
  if (!a || !b) return false;
  return (['texture', 'grain', 'shape'] as const).some((k) => a[k] !== undefined && b[k] !== undefined && a[k] !== b[k]);
}
