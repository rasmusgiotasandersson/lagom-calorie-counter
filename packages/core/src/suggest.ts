/**
 * Turning a model's recognition result into editable meal items, applying the model's benchmark-derived gram
 * correction (spec: Models). The raw estimate is kept in `suggested`, so the correction can be re-derived later.
 */

import type { LoggedVia, MealItem } from './model';
import type { RecognitionResult } from './ports';

export interface ModelProfile {
  readonly modelId: string;
  /** Multiplier applied to the model's gram estimates: total true weight / total predicted, from the benchmark. */
  readonly gramsFactor: number;
}

export function suggestedItems(
  result: RecognitionResult,
  profile: ModelProfile,
  newId: () => string,
  logged: { readonly via: LoggedVia; readonly at: number },
): MealItem[] {
  if (!(profile.gramsFactor > 0)) throw new RangeError(`gramsFactor must be positive, got ${profile.gramsFactor}`);
  return result.items.map((item) => ({
    id: newId(),
    label: item.name,
    grams: Math.round(item.grams * (item.amountFrom === 'text' ? 1 : profile.gramsFactor)),
    via: logged.via,
    loggedAt: logged.at,
    suggested: { label: item.name, grams: item.grams, confidence: item.confidence },
  }));
}
