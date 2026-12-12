/**
 * What Settings says about the code that is running, so an over-the-air update can be confirmed on the phone
 * (architecture: Building and updating the app). The facts come from expo-updates and expo-constants in the screen;
 * this file only decides what they mean, so it runs in Node tests.
 */

export interface RunningCode {
  /** The app version from app.json, e.g. 1.0.0. */
  readonly version: string;
  /** False in Expo Go and dev builds, where code comes from the dev server and updates do not apply. */
  readonly updatesEnabled: boolean;
  /** True when the app runs the code it was installed with, not a downloaded update. */
  readonly embedded: boolean;
  readonly updateId: string | null;
  readonly createdAt: Date | null;
}

export type VersionLine =
  | { readonly kind: 'dev'; readonly version: string }
  | { readonly kind: 'installed'; readonly version: string }
  | { readonly kind: 'update'; readonly version: string; readonly id: string; readonly createdAt: Date | null };

/** The first 8 characters of the update id, as the Expo dashboard shows it, so the two can be compared. */
export function versionLine(code: RunningCode): VersionLine {
  if (!code.updatesEnabled) return { kind: 'dev', version: code.version };
  if (code.embedded || !code.updateId) return { kind: 'installed', version: code.version };
  return { kind: 'update', version: code.version, id: code.updateId.slice(0, 8), createdAt: code.createdAt };
}
