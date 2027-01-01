import { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NutrientId, Product } from '@scc/core';
import { newId, useData } from '../data';
import { saveProductEdit, type Past } from '../features/library';
import { parseDecimal } from '../features/number';
import { formatNumber } from '../i18n';
import { Button } from './Button';
import { Field } from './Field';
import { useTheme } from './theme';

const VALUES = [
  ['ENERC_KCAL', 'library.kcal'],
  ['PROT', 'macro.protein'],
  ['FAT', 'macro.fat'],
  ['CHO', 'macro.carbs'],
] as const;

const show = (n: number | undefined) => (n === undefined ? '' : formatNumber(n, { maximumFractionDigits: 1, useGrouping: false }));

export interface FormProps {
  save: (contents: boolean, write: (past?: Past) => Promise<void>) => Promise<void>;
  onDelete: () => void;
  busy: boolean;
  error: string | undefined;
}

/** A product's name, brand, main values per 100 g or ml, and what one piece weighs. */
export function ProductForm({ product, save, onDelete, busy, error }: FormProps & { product: Product }) {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const [name, setName] = useState(product.name);
  const [brand, setBrand] = useState(product.brand ?? '');
  const [values, setValues] = useState(() => VALUES.map(([id]) => show(product.per100g[id])));
  const [piece, setPiece] = useState(show(product.pieceGrams));

  const submit = () => {
    const per100g = { ...product.per100g };
    const typed: NutrientId[] = [];
    VALUES.forEach(([id], i) => {
      // A field left as shown keeps the stored value, which has more decimals.
      if (values[i] === show(product.per100g[id])) return;
      const n = parseDecimal(values[i]!);
      typed.push(id);
      if (Number.isNaN(n)) delete per100g[id];
      else per100g[id] = n;
    });
    if (typed.includes('ENERC_KCAL')) {
      typed.push('ENERC_KJ');
      if (per100g.ENERC_KCAL === undefined) delete per100g.ENERC_KJ;
      else per100g.ENERC_KJ = per100g.ENERC_KCAL * 4.184;
    }
    const grams = parseDecimal(piece);
    const { brand: _, pieceGrams: __, ...rest } = product;
    const next: Product = {
      ...rest,
      name: name.trim() || product.name,
      ...(brand.trim() ? { brand: brand.trim() } : {}),
      ...(grams > 0 ? { pieceGrams: grams } : {}),
      per100g,
      // What the person typed is no longer the model's estimate.
      ...(product.estimated ? { estimated: product.estimated.filter((id) => !typed.includes(id)) } : {}),
    };
    void save(typed.length > 0, (past) => saveProductEdit(data, product, next, newId, past));
  };

  return (
    <>
      <Field label={t('library.name')} value={name} onChangeText={setName} />
      <Field label={t('library.brand')} value={brand} onChangeText={setBrand} />
      <Text style={{ color: c.text, fontWeight: '700' }}>{t('library.per100', { unit: product.basis })}</Text>
      {VALUES.map(([id, label], i) => (
        <Field key={id} label={t(label)} value={values[i]} keyboardType="decimal-pad" onChangeText={(v) => setValues((all) => all.map((x, k) => (k === i ? v : x)))} />
      ))}
      <Field label={t('library.piece')} value={piece} keyboardType="decimal-pad" onChangeText={setPiece} />
      {error ? <Text style={{ color: c.danger }}>{error}</Text> : null}
      <Button title={t('common.save')} busy={busy} onPress={submit} />
      <Button title={t('library.delete')} variant="danger" disabled={busy} onPress={onDelete} />
    </>
  );
}
