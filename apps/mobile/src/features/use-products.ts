/** The packaged goods part of editing a meal, shared by the screens that edit one. */

import { useCallback, useEffect, useMemo, useState, type Dispatch } from 'react';
import { Alert, Linking } from 'react-native';
import { useTranslation } from 'react-i18next';
import { productFood, productFromLabel, productName, type Food, type MealSuggestion, type Product } from '@scc/core';
import { DEFAULT_MODEL, OpenFoodFacts, OpenRouterModel } from '@scc/providers';
import { newId, useData, useSecrets } from '../data';
import { currentLocale } from '../i18n';
import { captureLabel } from './capture';
import type { EditItem, EditorAction, EditorState } from './editor';
import { classifyError, NoApiKeyError } from './errors';
import { amountFor, choicesOf, productsToSave, type ProductChoices } from './products';

export const productSource = new OpenFoodFacts();

export interface ProductTools {
  readonly choices: ProductChoices;
  /** Every product at hand, by id. */
  readonly known: ReadonlyMap<string, Product>;
  /** The item whose label is being read. */
  readonly reading: string | null;
  choose(item: EditItem, product: Product): void;
  readLabel(item: EditItem): void;
}

export function useProducts(dispatch: Dispatch<EditorAction>, onFood: (food: Food) => void) {
  const { t } = useTranslation();
  const data = useData();
  const secrets = useSecrets();
  const [choices, setChoices] = useState<ProductChoices>(new Map());
  const [own, setOwn] = useState<readonly Product[]>([]);
  const [reading, setReading] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    data.products().then((p) => !stale && setOwn(p)).catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [data]);

  const known = useMemo(() => {
    const m = new Map(own.map((p) => [p.id, p]));
    for (const c of choices.values()) for (const p of c.options) m.set(p.id, p);
    return m;
  }, [own, choices]);

  const choose = (e: EditItem, product: Product) => {
    onFood(productFood(product));
    dispatch({ type: 'link', id: e.item.id, ref: { kind: 'food', foodId: product.id }, label: productName(product) });
    const amount = amountFor(choices.get(e.item.id), product);
    if (amount !== undefined) dispatch({ type: 'setBase', id: e.item.id, grams: amount });
  };

  const readLabel = async (e: EditItem) => {
    const shot = await captureLabel();
    if (shot.status === 'denied') return Alert.alert(t('capture.permissionDenied'), undefined, [{ text: t('common.cancel') }, { text: t('settings.open'), onPress: () => void Linking.openSettings() }]);
    if (shot.status === 'failed') return Alert.alert(t('capture.failed'));
    if (shot.status !== 'ok') return;
    setReading(e.item.id);
    try {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const locale = currentLocale();
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const r = await model.readLabel({ image: shot.images[0]!, locale });
      data.logUsage([{ purpose: 'label', modelId: r.modelId, usage: r.usage, at: Date.now(), mode: 'byok' }]).catch(() => undefined);
      const code = r.label.barcode;
      const found = code ? (own.find((p) => p.barcode === code) ?? (await productSource.byBarcode(code, locale).catch(() => undefined))) : undefined;
      const product = productFromLabel(r.label, found, e.item.label.trim() || t('item.name'), newId, Date.now());
      if (!product) return Alert.alert(t('label.unreadable.title'), t('label.unreadable.body'));
      setChoices((prev) => {
        const c = prev.get(e.item.id);
        return new Map(prev).set(e.item.id, { ...c, options: [product, ...(c?.options ?? []).filter((p) => p.id !== product.id)] });
      });
      choose(e, product);
    } catch (err) {
      const kind = classifyError(err);
      Alert.alert(t(`error.${kind}` as 'error.network'));
    } finally {
      setReading(null);
    }
  };

  const tools: ProductTools = { choices, known, reading, choose, readLabel: (e) => void readLabel(e) };
  return {
    tools,
    load: useCallback((s: MealSuggestion) => setChoices(choicesOf(s)), []),
    toSave: (state: EditorState) => productsToSave(state, choices, known, Date.now()),
  };
}
