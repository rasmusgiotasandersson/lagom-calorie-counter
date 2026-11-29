/**
 * How carbohydrate is shown (spec: Localization). Stored values are always available carbohydrate with fibre apart, the
 * Nordic and EU definition; in North America labels count total carbohydrate, fibre included, so that is shown there
 * by default. Only the displayed number changes: calories and stored values stay the same. Pure.
 */

import type { Totals } from './totals';

export type CarbStyle = 'available' | 'total';

const TOTAL_REGIONS = new Set(['US', 'CA', 'PR']);

/** The default for the phone's region (the first region given); without one, the app's own definition. */
export function defaultCarbStyle(regions: readonly (string | null | undefined)[]): CarbStyle {
  const region = regions.find((r) => !!r);
  return region && TOTAL_REGIONS.has(region.toUpperCase()) ? 'total' : 'available';
}

export function shownCarbs(totals: Totals, style: CarbStyle): number {
  return style === 'total' ? totals.carbs + totals.fibre : totals.carbs;
}

/** The user's choice, else the default for the phone's regions (expo-localization's getLocales, in order). */
export async function loadCarbStyle(data: { getSetting(key: 'carbs'): Promise<CarbStyle | undefined> }, regions: readonly (string | null | undefined)[]): Promise<CarbStyle> {
  const saved = await data.getSetting('carbs').catch(() => undefined);
  return saved ?? defaultCarbStyle(regions);
}
