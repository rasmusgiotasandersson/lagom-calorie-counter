import { useState, type Dispatch, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { pickText, productName, resolveItem, resolveMeal, type Food, type FoodDatabase, type Lookup } from '@scc/core';
import { currentLocale, formatNumber } from '../i18n';
import { manualItem, needsRematch, items as itemsOf, type EditItem, type EditorAction, type EditorState } from '../features/editor';
import { parseDecimal } from '../features/number';
import { amountFor } from '../features/products';
import type { ProductTools } from '../features/use-products';
import { Button } from './Button';
import { FoodPicker } from './FoodPicker';
import { radius, spacing, TOUCH, useTheme } from './theme';

const FACTORS = [0.5, 1, 1.5] as const;
const fmtKcal = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
const fmtGrams = (n: number) => formatNumber(n, { maximumFractionDigits: 1, useGrouping: false });

interface Props {
  state: EditorState;
  dispatch: Dispatch<EditorAction>;
  lookup: Lookup;
  foods: FoodDatabase;
  newId: () => string;
  /** A food chosen in the picker, so the parent can add it to the lookup used for totals. */
  onFoodPicked: (food: Food) => void;
  products: ProductTools;
  children?: ReactNode;
}

export function MealEditor({ state, dispatch, lookup, foods, newId, onFoodPicked, products, children }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  /** Which item the picker is choosing for; null when closed. */
  const [picking, setPicking] = useState<{ id: string; query: string } | null>(null);

  const pick = (food: Food) => {
    if (!picking) return;
    onFoodPicked(food);
    const name = pickText(food.names, currentLocale()) ?? food.id;
    const current = state.items.find((e) => e.item.id === picking.id);
    dispatch({ type: 'link', id: picking.id, ref: { kind: 'food', foodId: food.id }, label: current && current.item.label.trim() ? undefined : name });
    setPicking(null);
  };

  const addItem = () => {
    const item = manualItem(newId());
    dispatch({ type: 'add', item });
    setPicking({ id: item.id, query: '' });
  };

  const total = resolveMeal({ id: '', createdAt: 0, updatedAt: 0, eatenAt: 0, day: '', items: itemsOf(state) }, lookup);
  const kcal = total.nutrients.ENERC_KCAL ?? 0;
  const incomplete = total.unresolved.length > 0 || total.incomplete.has('ENERC_KCAL');

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={[styles.heading, { color: c.text }]}>{t('items.heading')}</Text>
      {state.items.map((e) => (
        <ItemRow
          key={e.item.id}
          edit={e}
          lookup={lookup}
          dispatch={dispatch}
          products={products}
          onChoose={() => setPicking({ id: e.item.id, query: e.item.label })}
        />
      ))}
      <Button title={t('items.add')} variant="secondary" onPress={addItem} />
      <View style={[styles.total, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text style={[styles.totalText, { color: c.text }]}>
          {t(incomplete ? 'kcal.atLeast' : 'meal.total', { kcal: fmtKcal(kcal) })}
        </Text>
        {incomplete ? <Text style={{ color: c.warn }}>{t('totals.incompleteHint')}</Text> : null}
      </View>
      {children}
      <FoodPicker visible={picking !== null} initialQuery={picking?.query ?? ''} foods={foods} onPick={pick} onClose={() => setPicking(null)} />
    </View>
  );
}

function ItemRow({ edit, lookup, dispatch, products, onChoose }: { edit: EditItem; lookup: Lookup; dispatch: Dispatch<EditorAction>; products: ProductTools; onChoose: () => void }) {
  const { t } = useTranslation();
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const { item } = edit;
  const ref = item.ref;
  const locale = currentLocale();

  const product = ref?.kind === 'food' ? products.known.get(ref.foodId) : undefined;
  const choice = products.choices.get(item.id);
  const others = (choice?.options ?? []).filter((p) => p.id !== product?.id);
  // Offered where it can make the entry exact: for packages, and for anything not matched to a food.
  const canReadLabel = !!choice || !!product || !ref;
  const whole = product?.packageAmount;

  const recipe = ref?.kind === 'recipe' ? lookup.recipes.get(ref.recipeId) : undefined;
  const food = ref?.kind === 'food' ? lookup.foods.get(ref.foodId) : undefined;
  const matchedName = food ? (pickText(food.names, locale) ?? food.id) : recipe?.name;
  const resolved = ref && matchedName ? resolveItem(item, lookup) : undefined;
  const kcal = resolved?.nutrients.ENERC_KCAL;
  // With leftovers the field holds what was served; the eaten amount follows with the same share.
  const leftover = item.servedGrams !== undefined;
  const shown = item.servedGrams ?? item.grams;

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.rowTop}>
        <TextInput
          value={item.label}
          onChangeText={(label) => dispatch({ type: 'setLabel', id: item.id, label })}
          placeholder={t('item.name')}
          placeholderTextColor={c.muted}
          style={[styles.label, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={t('item.remove')} onPress={() => dispatch({ type: 'remove', id: item.id })} style={styles.remove}>
          <Text style={{ color: c.danger, fontSize: 22 }}>×</Text>
        </Pressable>
      </View>

      {needsRematch(edit) ? <Button title={t('item.rematch')} variant="ghost" onPress={onChoose} /> : null}

      <View style={styles.rowTop}>
        <GramsField grams={shown} onChange={(g) => dispatch({ type: 'setGrams', id: item.id, grams: g })} />
        <Text style={{ color: c.muted }}>{t(leftover ? 'item.grams.served' : product?.basis === 'ml' ? 'portion.millilitres' : 'portion.grams')}</Text>
        <View style={styles.factors}>
          {FACTORS.map((f) => (
            <Pressable
              key={f}
              accessibilityRole="button"
              onPress={() => dispatch({ type: 'multiply', id: item.id, factor: f })}
              style={[styles.factor, { borderColor: c.primary }, Math.round(edit.baseGrams * f) === shown && { backgroundColor: c.primary }]}
            >
              <Text style={{ color: Math.round(edit.baseGrams * f) === shown ? c.onPrimary : c.primary, fontWeight: '600' }}>
                {t('portion.multiplier', { factor: formatNumber(f) })}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {leftover ? (
        <View style={{ gap: 2 }}>
          <Text style={{ color: c.text, fontWeight: '600' }}>{t('item.leftover.summary', { served: fmtGrams(shown), eaten: fmtGrams(item.grams) })}</Text>
          <Text style={{ color: c.muted }}>{t('item.served.hint')}</Text>
        </View>
      ) : null}

      <View style={styles.rowTop}>
        {matchedName ? (
          <Pressable accessibilityRole="button" onPress={onChoose} style={styles.match}>
            <Text style={{ color: c.text }} numberOfLines={2}>
              {matchedName}
            </Text>
          </Pressable>
        ) : (
          <Button title={t('item.chooseFood')} variant="secondary" onPress={onChoose} style={{ flex: 1 }} />
        )}
        {kcal !== undefined ? <Text style={{ color: c.muted, fontWeight: '600' }}>{t('kcal.value', { kcal: fmtKcal(kcal) })}</Text> : null}
      </View>

      {product ? (
        <View style={styles.recipeRow}>
          <Text style={[styles.badge, { color: c.primary, borderColor: c.primary }]}>{t('product.badge')}</Text>
          <Text style={{ color: c.muted, flex: 1 }}>
            {t(product.source === 'label' ? 'product.source.label' : 'product.source.off', { kcal: fmtKcal(product.per100g.ENERC_KCAL ?? 0), unit: product.basis })}
          </Text>
        </View>
      ) : null}
      {whole !== undefined && edit.baseGrams !== whole ? (
        <Button title={t('product.whole', { amount: fmtGrams(whole), unit: product!.basis })} variant="ghost" onPress={() => dispatch({ type: 'setBase', id: item.id, grams: whole })} />
      ) : null}
      {others.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: product ? c.muted : c.warn }}>{t(product ? 'product.others' : 'product.which')}</Text>
          {others.map((p) => {
            const amount = amountFor(choice, p) ?? p.packageAmount;
            return (
              <Pressable key={p.id} accessibilityRole="button" onPress={() => products.choose(edit, p)} style={[styles.option, { borderColor: c.border }]}>
                <Text style={{ color: c.text }} numberOfLines={2}>
                  {productName(p)}
                </Text>
                <Text style={{ color: c.muted }}>
                  {t(amount === undefined ? 'product.option' : 'product.option.sized', { kcal: fmtKcal(p.per100g.ENERC_KCAL ?? 0), unit: p.basis, amount: amount === undefined ? '' : fmtGrams(amount) })}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {choice && choice.options.length === 0 && !product ? <Text style={{ color: c.warn }}>{t('product.notFound')}</Text> : null}
      {canReadLabel ? (
        <Button title={t('label.photo')} variant="ghost" busy={products.reading === item.id} disabled={products.reading !== null} onPress={() => products.readLabel(edit)} />
      ) : null}

      {recipe ? (
        <View style={{ gap: spacing.xs }}>
          <Pressable accessibilityRole="button" onPress={() => setOpen(!open)} style={styles.recipeRow}>
            <Text style={[styles.badge, { color: c.primary, borderColor: c.primary }]}>{t('item.recipe')}</Text>
            <Text style={{ color: c.primary }}>
              {open ? '▾ ' : '▸ '}
              {t('item.ingredients')}
            </Text>
          </Pressable>
          {open
            ? recipe.ingredients.map((ing, i) => {
                const f = lookup.foods.get(ing.foodId);
                return (
                  <View key={`${ing.foodId}-${i}`} style={styles.ingredient}>
                    <Text style={{ color: c.text, flex: 1 }}>{f ? (pickText(f.names, locale) ?? f.id) : ing.foodId}</Text>
                    <Text style={{ color: c.muted }}>{t('unit.grams', { value: fmtGrams(ing.grams) })}</Text>
                  </View>
                );
              })
            : null}
        </View>
      ) : null}
    </View>
  );
}

/** Numeric field with its own text, so typing "12," does not get reformatted mid-edit. */
function GramsField({ grams, onChange }: { grams: number; onChange: (g: number) => void }) {
  const c = useTheme();
  const [text, setText] = useState(fmtGrams(grams));
  const [seen, setSeen] = useState(grams);
  if (seen !== grams) {
    // Only external changes (multipliers) rewrite the text; typing keeps what was typed.
    setSeen(grams);
    const parsed = parseDecimal(text);
    if ((Number.isNaN(parsed) ? 0 : parsed) !== grams) setText(fmtGrams(grams));
  }
  return (
    <TextInput
      value={text}
      keyboardType="decimal-pad"
      selectTextOnFocus
      onChangeText={(v) => {
        setText(v);
        const n = parseDecimal(v);
        onChange(Number.isNaN(n) ? 0 : n);
      }}
      style={[styles.grams, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
    />
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: radius, padding: spacing.md, gap: spacing.sm },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { flex: 1, minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, fontSize: 16 },
  remove: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  grams: { width: 84, minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, fontSize: 16, textAlign: 'right' },
  factors: { flexDirection: 'row', gap: spacing.xs, marginLeft: 'auto' },
  factor: { minHeight: 40, minWidth: 44, borderWidth: 1, borderRadius: radius, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  match: { flex: 1, minHeight: 40, justifyContent: 'center' },
  option: { borderWidth: 1, borderRadius: radius, padding: spacing.sm, minHeight: TOUCH, justifyContent: 'center' },
  recipeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: spacing.sm, paddingVertical: 2, fontSize: 12, overflow: 'hidden' },
  ingredient: { flexDirection: 'row', gap: spacing.sm, paddingLeft: spacing.md },
  total: { borderWidth: 1, borderRadius: radius, padding: spacing.lg, gap: spacing.xs },
  totalText: { fontSize: 28, fontWeight: '700' },
});
