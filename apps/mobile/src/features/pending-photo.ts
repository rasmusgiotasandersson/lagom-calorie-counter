/**
 * The photo on its way to the Review screen, held in memory. Only saving the meal writes it, to a cache that keeps it
 * for a short while (photo-cache.ts; spec: Privacy).
 */

export interface PendingPhoto {
  readonly base64: string;
  readonly mimeType: 'image/jpeg';
  /** The same photo in the size that small print on a package needs. */
  readonly detail?: string;
}

let pending: PendingPhoto | null = null;

export const setPendingPhoto = (p: PendingPhoto): void => {
  pending = p;
};
export const getPendingPhoto = (): PendingPhoto | null => pending;
export const clearPendingPhoto = (): void => {
  pending = null;
};
