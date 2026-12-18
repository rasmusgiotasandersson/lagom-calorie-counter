/** The packaged goods part of editing a meal, shared by the screens that edit one. */

import { useCallback, useEffect, useMemo, useState, type Dispatch } from 'react';
import { Alert, Linking } from 'react-native';
import { useTranslation } from 'react-i18next';
import { productFood, productFromLabel, productName, type Food, type MealSuggestion, type Product, type Recipe } from '@scc/core';
import { DEFAULT_MODEL, OpenFoodFacts, OpenRouterModel } from '@scc/providers';
import { newId, useData, useSecrets } from '../data';
import { currentLocale } from '../i18n';
import { captureImages, detailsOf } from './capture';
import type { PendingPhoto } from './pending-photo';
import type { EditItem, EditorAction, EditorState } from './editor';
import { classifyError, NoApiKeyError } from './errors';
import { amountFor, choicesOf, productsToSave, type ProductChoices } from './products';

const MAX_LABEL_PHOTOS = 4;

/** What `reading` holds while the food search reads a package: no item is being read. */
export const PICKER = 'picker';

export const productSource = new OpenFoodFacts();

export interface Missing {
  readonly name: string;
  readonly grams: number;
}

export interface ProductTools {
  readonly choices: ProductChoices;
  /** Every product at hand, by id. */
  readonly known: ReadonlyMap<string, Product>;
  /** The item whose label is being read, or `PICKER` for a package read in the food search. */
  readonly reading: string | null;
  /** Ingredients of a dish that matched no food, by item. */
  readonly missing: ReadonlyMap<string, readonly Missing[]>;
  /** The user picked a food for one of them. */
  found(itemId: string, index: number): void;
  choose(item: EditItem, product: Product): void;
  /** A product picked in the food search: kept with the meal when something refers to it. */
  adopt(product: Product): void;
  readLabel(item: EditItem): void;
  /** Photograph the printed ingredient list of the item's product and keep it on the product, which is then completed from it when the meal is saved. */
  readIngredients(item: EditItem, product: Product): void;
  /** Photograph and read a package for the food search; undefined when nothing came of it. */
  readPackage(nameHint: string): Promise<Product | undefined>;
}

export function useProducts(dispatch: Dispatch<EditorAction>, onFood: (food: Food) => void) {
  const { t } = useTranslation();
  const data = useData();
  const secrets = useSecrets();
  const [choices, setChoices] = useState<ProductChoices>(new Map());
  const [own, setOwn] = useState<readonly Product[]>([]);
  const [missing, setMissing] = useState<ReadonlyMap<string, readonly Missing[]>>(new Map());
  const [adopted, setAdopted] = useState<readonly Product[]>([]);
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
    for (const p of adopted) m.set(p.id, p);
    return m;
  }, [own, choices, adopted]);

  const choose = (e: EditItem, product: Product) => {
    onFood(productFood(product));
    dispatch({ type: 'link', id: e.item.id, ref: { kind: 'food', foodId: product.id }, label: productName(product) });
    const amount = amountFor(choices.get(e.item.id), product);
    if (amount !== undefined) dispatch({ type: 'setBase', id: e.item.id, grams: amount });
  };

  const photoProblem = (status: 'denied' | 'failed' | 'canceled') => {
    if (status === 'denied') Alert.alert(t('capture.permissionDenied'), undefined, [{ text: t('common.cancel') }, { text: t('settings.open'), onPress: () => void Linking.openSettings() }]);
    else if (status === 'failed') Alert.alert(t('capture.failed'));
  };
  const askForMore = () =>
    new Promise<boolean>((resolve) =>
      Alert.alert(t('label.more.title'), t('label.more.body'), [
        { text: t('label.more.add'), onPress: () => resolve(true) },
        { text: t('label.more.done'), onPress: () => resolve(false) },
      ], { onDismiss: () => resolve(false) }),
    );

  /**
   * Photograph a package (up to four photos), read its label and find the product: the shared part of correcting an
   * item and of the food search. `busy` is what `reading` holds meanwhile. Undefined when nothing came of it; the
   * user has been told why, except when they cancelled.
   */
  const readPackage = async (nameHint: string, busy: string, known?: Product): Promise<Product | undefined> => {
    const photos: PendingPhoto[] = [];
    for (;;) {
      const shot = await captureImages('camera');
      if (shot.status === 'ok') photos.push(...shot.images);
      else if (shot.status !== 'canceled' || photos.length === 0) return void photoProblem(shot.status);
      if (shot.status === 'canceled' || photos.length >= MAX_LABEL_PHOTOS || !(await askForMore())) break;
    }
    setReading(busy);
    try {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const locale = currentLocale();
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const r = await model.readLabel({ images: detailsOf(photos), locale });
      data.logUsage([{ purpose: 'label', modelId: r.modelId, usage: r.usage, at: Date.now(), mode: 'byok' }]).catch(() => undefined);
      const code = r.label.barcode;
      const found = (code ? (own.find((p) => p.barcode === code) ?? (await productSource.byBarcode(code, locale).catch(() => undefined))) : undefined) ?? known;
      const product = productFromLabel(r.label, found, nameHint.trim() || t('item.name'), newId, Date.now());
      if (!product) Alert.alert(t('label.unreadable.title'), t('label.unreadable.body'));
      return product;
    } catch (err) {
      const kind = classifyError(err);
      Alert.alert(t(`error.${kind}` as 'error.network'));
      return undefined;
    } finally {
      setReading(null);
    }
  };

  const readIngredients = async (e: EditItem, product: Product) => {
    const read = await readPackage(e.item.label, e.item.id, product);
    if (!read) return;
    if (!read.ingredients) return void Alert.alert(t('ingredients.unreadable.title'), t('ingredients.unreadable.body'));
    setChoices((prev) => {
      const c = prev.get(e.item.id);
      return new Map(prev).set(e.item.id, { ...c, options: [read, ...(c?.options ?? []).filter((p) => p.id !== read.id)] });
    });
    choose(e, read);
  };

  const readLabel = async (e: EditItem) => {
    const product = await readPackage(e.item.label, e.item.id);
    if (!product) return;
    setChoices((prev) => {
      const c = prev.get(e.item.id);
      return new Map(prev).set(e.item.id, { ...c, options: [product, ...(c?.options ?? []).filter((p) => p.id !== product.id)] });
    });
    choose(e, product);
  };

  const tools: ProductTools = { choices, known, reading, missing, adopt: (p) => setAdopted((a) => [...a.filter((x) => x.id !== p.id), p]), found: (id, i) => setMissing((m) => new Map(m).set(id, (m.get(id) ?? []).filter((_, k) => k !== i))), choose, readLabel: (e) => void readLabel(e), readIngredients: (e, p) => void readIngredients(e, p), readPackage: (nameHint) => readPackage(nameHint, PICKER) };
  return {
    tools,
    load: useCallback((s: Pick<MealSuggestion, 'items'>) => {
      // Added to what is there: items kept from an earlier answer still need theirs.
      setChoices((m) => new Map([...m, ...choicesOf(s)]));
      setMissing((m) => new Map([...m, ...s.items.flatMap((i) => (i.missing ? [[i.item.id, i.missing] as const] : []))]));
    }, []),
    toSave: (state: EditorState, recipes: ReadonlyMap<string, Recipe>) => productsToSave(state, choices, known, Date.now(), recipes),
  };
}
