/** The photos of one meal, or of one product's page, at most. */
export const MAX_PHOTOS = 6;

/**
 * The photo on its way to the Review screen, held in memory. Only saving the meal writes it, to a cache that keeps it
 * for a short while (photo-cache.ts; spec: Privacy).
 */

export interface PendingPhoto {
  readonly base64: string;
  readonly mimeType: 'image/jpeg';
  /** The same photo in the size that small print on a package needs. */
  readonly detail?: string;
  /** Pixel size of `base64`, so it can be shown whole; absent for photos kept before sizes were recorded. */
  readonly width?: number;
  readonly height?: number;
  /** The picture shows the recipe the dish was made from, so it is not one of the meal. */
  readonly recipeShot?: boolean;
}

let pending: readonly PendingPhoto[] = [];

export const setPendingPhotos = (p: readonly PendingPhoto[]): void => {
  pending = p;
};
export const getPendingPhotos = (): readonly PendingPhoto[] => pending;
export const clearPendingPhotos = (): void => {
  pending = [];
};

/** The photos as a package's small print needs them. */
export const detailsOf = (photos: readonly PendingPhoto[]) => photos.map((p) => ({ base64: p.detail ?? p.base64, mimeType: p.mimeType }));
