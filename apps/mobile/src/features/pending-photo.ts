/**
 * The photo on its way to the model, held in memory only (spec: Privacy). It is never written by the app; the
 * Review screen takes the base64 for one model call and drops it as soon as the call returns.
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
