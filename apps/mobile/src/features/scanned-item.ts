/** A scanned product as an item of a meal. */

import { useCallback } from 'react';
import { defaultPortion, productName, withEstimatedServing, type Product, type SuggestedItem } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { newId, useData, useSecrets } from '../data';
import { currentLocale } from '../i18n';

/**
 * A product already known is logged as one helping (its serving, else a piece), ready to adjust. When the package
 * states none, the model is asked once what a helping of this food is, since only it knows a sauce is a spoonful;
 * without a key or a connection the plain calorie rule stands in.
 */
export function useScannedItem(): (product: Product) => Promise<SuggestedItem> {
  const data = useData();
  const secrets = useSecrets();
  return useCallback(
    async (product) => {
      let sized = product;
      try {
        const apiKey = await secrets.getApiKey();
        if (apiKey) {
          const r = await withEstimatedServing(product, new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId }), currentLocale());
          sized = r.product;
          if (r.modelId && r.usage) data.logUsage([{ purpose: 'estimate', modelId: r.modelId, usage: r.usage, at: Date.now(), mode: 'byok' }]).catch(() => undefined);
        }
      } catch {
        /* the rule below */
      }
      const grams = defaultPortion(sized);
      const piece = !sized.servingAmount && sized.pieceGrams && sized.pieceGrams > 0 ? sized.pieceGrams : undefined;
      const unit = piece ? { kind: 'piece' as const, grams: piece } : { kind: 'portion' as const, grams: sized.servingAmount ?? grams };
      const item = { id: newId(), label: productName(sized), grams, unit, via: 'manual' as const, loggedAt: Date.now(), ref: { kind: 'food' as const, foodId: sized.id } };
      return { item, kind: 'primitive' as const, candidates: [], pack: { product: sized.name, ...(sized.brand ? { brand: sized.brand } : {}), count: 1 }, products: [sized] };
    },
    [data, secrets],
  );
}
