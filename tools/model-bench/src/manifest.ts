/** The committed manifest: which dishes were sampled, their ground truth and where their images live in .cache/. */

export const VIEW_NAMES = ['overhead', 'A', 'B', 'C', 'D'] as const;
export type ViewName = (typeof VIEW_NAMES)[number];

export interface ManifestDish {
  readonly id: string;
  readonly truth: {
    readonly kcal: number;
    readonly mass: number;
    readonly fat: number;
    readonly carb: number;
    readonly protein: number;
    readonly ingredients: readonly { readonly name: string; readonly grams: number; readonly kcal: number }[];
  };
  /** Paths relative to .cache/. `overhead` always exists; the side-camera frames only for the consistency subset. */
  readonly images: { readonly overhead: string } & Partial<Record<Exclude<ViewName, 'overhead'>, string>>;
}

export interface Manifest {
  readonly dataset: string;
  readonly license: string;
  readonly seed: number;
  readonly dishCount: number;
  readonly viewsDishCount: number;
  readonly dishes: readonly ManifestDish[];
}

export const viewsOf = (d: ManifestDish): { view: ViewName; path: string }[] =>
  VIEW_NAMES.flatMap((view) => {
    const path = d.images[view];
    return path ? [{ view, path }] : [];
  });

/** Calls per model: one per image. */
export const callsPerModel = (m: Manifest): number => m.dishes.reduce((a, d) => a + viewsOf(d).length, 0);

export const mimeOf = (path: string): 'image/jpeg' | 'image/png' => (path.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');

export const modelSlug = (modelId: string): string => modelId.replace(/[^A-Za-z0-9.-]+/g, '_');
