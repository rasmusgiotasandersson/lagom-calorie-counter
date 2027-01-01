import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ingredientTotal, pickText, productFood, type Food, type Product, type Recipe } from '@scc/core';
import { newId, useData } from '../data';
import { saveRecipeEdit, saveRecipeVariant } from '../features/library';
import { parseDecimal } from '../features/number';
import { useProducts } from '../features/use-products';
import { currentLocale, formatNumber } from '../i18n';
import { Button } from './Button';
import { Field } from './Field';
import { FoodPicker } from './FoodPicker';
import type { FormProps } from './ProductForm';
import { spacing, TOUCH, useTheme } from './theme';

const show = (n: number) => formatNumber(n, { maximumFractionDigits: 1, useGrouping: false });
const nothing = () => undefined;

/** A recipe's name and ingredients: amounts, the food behind each, adding and removing. */
export function RecipeForm({ recipe, save, onDelete, variant, busy, error }: FormProps & { recipe: Recipe }) {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const [name, setName] = useState(recipe.name);
  const [rows, setRows] = useState(() => recipe.ingredients.map((i) => ({ key: newId(), foodId: i.foodId, grams: i.grams, text: show(i.grams) })));
  const [foods, setFoods] = useState<ReadonlyMap<string, Food>>(new Map());
  /** Products picked in the search, kept with the recipe. */
  const [picked, setPicked] = useState<readonly Product[]>([]);
  /** The row the food search is choosing for; 'new' adds one, null is closed. */
  const [picking, setPicking] = useState<string | null>(null);
  const products = useProducts(nothing, nothing);

  useEffect(() => {
    data.foods
      .getMany(recipe.ingredients.map((i) => i.foodId))
      .then((found) => setFoods((f) => new Map([...found, ...f])))
      .catch(() => undefined);
  }, [data, recipe]);

  const nameOf = (foodId: string) => {
    const f = foods.get(foodId);
    return f ? (pickText(f.names, currentLocale()) ?? f.id) : foodId;
  };

  const pick = (food: Food) => {
    setFoods((f) => new Map(f).set(food.id, food));
    setRows((all) => (picking === 'new' ? [...all, { key: newId(), foodId: food.id, grams: 0, text: '' }] : all.map((r) => (r.key === picking ? { ...r, foodId: food.id } : r))));
    setPicking(null);
  };

  const ingredients = rows.filter((r) => r.grams > 0).map((r) => ({ foodId: r.foodId, grams: r.grams }));
  const total = ingredientTotal(ingredients);
  const kcal = ingredients.reduce((sum, i) => sum + ((foods.get(i.foodId)?.per100g.ENERC_KCAL ?? 0) * i.grams) / 100, 0);

  const storePicked = async (list: Recipe['ingredients']) => {
    const used = picked.filter((p) => list.some((i) => i.foodId === p.id));
    if (used.length) await data.saveProducts(used);
  };

  const submit = () => {
    const changed = rows.length !== recipe.ingredients.length || rows.some((r, k) => r.foodId !== recipe.ingredients[k]!.foodId || r.text !== show(recipe.ingredients[k]!.grams));
    const next: Recipe = { ...recipe, name: name.trim() || recipe.name, ingredients: changed ? ingredients : recipe.ingredients };
    void save(changed, async (past) => {
      await storePicked(next.ingredients);
      await saveRecipeEdit(data, recipe, next, newId, past);
    });
  };

  return (
    <>
      <Field label={t('library.name')} value={name} onChangeText={setName} />
      <Text style={{ color: c.text, fontWeight: '700' }}>{t('item.ingredients')}</Text>
      {rows.map((r) => (
        <View key={r.key} style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityHint={t('item.change')} onPress={() => setPicking(r.key)} style={styles.name}>
            <Text style={{ color: c.text }}>{nameOf(r.foodId)}</Text>
          </Pressable>
          <View style={styles.grams}>
            <Field
              label={t('portion.grams')}
              value={r.text}
              keyboardType="decimal-pad"
              selectTextOnFocus
              onChangeText={(text) => setRows((all) => all.map((x) => (x.key === r.key ? { ...x, text, grams: parseDecimal(text) || 0 } : x)))}
            />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('ingredient.remove', { name: nameOf(r.foodId) })} onPress={() => setRows((all) => all.filter((x) => x.key !== r.key))} style={styles.remove}>
            <Text style={{ color: c.danger, fontSize: 20 }}>×</Text>
          </Pressable>
        </View>
      ))}
      <Button title={t('ingredient.add')} variant="ghost" onPress={() => setPicking('new')} />
      {total > 0 ? <Text style={{ color: c.muted }}>{t('library.total', { grams: formatNumber(total, { maximumFractionDigits: 0 }), kcal: formatNumber(kcal, { maximumFractionDigits: 0 }) })}</Text> : null}
      {error ? <Text style={{ color: c.danger }}>{error}</Text> : null}
      <Button title={t('common.save')} busy={busy} disabled={ingredients.length === 0} onPress={submit} />
      <Button
        title={t('variant.new')}
        variant="secondary"
        disabled={busy || ingredients.length === 0}
        onPress={() =>
          variant(name, async (called) => {
            await storePicked(ingredients);
            await saveRecipeVariant(data, { ...recipe, name: called, ingredients }, newId);
          })
        }
      />
      <Button title={t('library.delete')} variant="danger" disabled={busy} onPress={onDelete} />
      <FoodPicker
        visible={picking !== null}
        initialQuery=""
        foods={data.foods}
        onPick={pick}
        onPickProduct={(p) => {
          setPicked((all) => [...all, p]);
          pick(productFood(p));
        }}
        readPackage={(hint) => products.tools.readPackage(hint)}
        asking={products.tools.asking}
        onClose={() => setPicking(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  name: { flex: 1, minHeight: TOUCH, justifyContent: 'center' },
  grams: { width: 90 },
  remove: { width: 40, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
