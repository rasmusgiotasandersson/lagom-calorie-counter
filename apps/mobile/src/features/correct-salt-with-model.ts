import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { newId, type AppData, type Secrets } from '../data';
import { currentLocale } from '../i18n';
import { correctStoredSalt } from './correct-salt';

/** The correction with the user's key; without one it waits. Never throws. */
export async function correctSalt(data: AppData, secrets: Secrets): Promise<void> {
  try {
    const apiKey = await secrets.getApiKey();
    if (!apiKey) return;
    const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
    await correctStoredSalt(data, { decomposer: model, linker: model, estimator: model, foods: data.foods, profile: DEFAULT_MODEL, newId, now: Date.now }, currentLocale());
  } catch {
    // Tried again the next time.
  }
}
