import { useEffect, useRef, useState, type Dispatch, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ingredientTotal, ingredientsAt, pickText, productFood, productName, resolveItem, resolveMeal, type Food, type FoodDatabase, type Lookup, type Product, type Recipe, type RecipeIngredient } from '@scc/core';
import { currentLocale, formatNumber } from '../i18n';
import { editedRecipe, hasNewLabel, manualItem, needsRematch, items as itemsOf, type EditItem, type EditorAction, type EditorState } from '../features/editor';
import { parseAmount, parseDecimal, portionsDown, portionsUp } from '../features/number';
import { amountFor } from '../features/products';
import { PICKER, type ProductTools } from '../features/use-products';
import { Button } from './Button';
import { FoodPicker } from './FoodPicker';
import { NutrientSection } from './NutrientPanel';
import { PhotoSheet } from './PhotoSheet';
import { radius, spacing, TOUCH, useTheme } from './theme';

const fmtKcal = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
const fmtGrams = (n: number) => formatNumber(n, { maximumFractionDigits: 1, useGrouping: false });

/** What an added ingredient weighs until the model or the person says. */
const NEW_INGREDIENT = 10;

/** Which ingredient the food picker is choosing for. */
type IngredientTarget = { kind: 'replace'; index: number } | { kind: 'new' } | { kind: 'missing'; index: number; grams: number };

interface Props {
  state: EditorState;
  dispatch: Dispatch<EditorAction>;
  lookup: Lookup;
  foods: FoodDatabase;
  newId: () => string;
  /** A food chosen in the picker, so the parent can add it to the lookup used for totals. */
  onFoodPicked: (food: Food) => void;
  /** A dish's edited ingredients, so the parent can add the recipe to the lookup. */
  onRecipe: (recipe: Recipe) => void;
  products: ProductTools;
  /** A name was edited: resolve that item alone. */
  onRename?: ((e: EditItem) => void) | undefined;
  /** Items whose new name is being resolved. */
  relinking?: ReadonlySet<string>;
  /** Items whose added amount the model is being asked for. */
  sizing?: ReadonlySet<string>;
  /** The model's amount for an ingredient added to the dish `itemId`; undefined when it gives none. */
  onSizeIngredient?: ((itemId: string, name: string) => Promise<number | undefined>) | undefined;
  children?: ReactNode;
}

/** The meal's calories as edited, for the save bar. */
export const mealKcal = (state: EditorState, lookup: Lookup): number =>
  resolveMeal({ id: '', createdAt: 0, updatedAt: 0, eatenAt: 0, day: '', items: itemsOf(state) }, lookup).nutrients.ENERC_KCAL ?? 0;

export function MealEditor({ state, dispatch, lookup, foods, newId, onFoodPicked, onRecipe, products, onRename, relinking, sizing, onSizeIngredient, children }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  /** Which item the picker is choosing for; null when closed. */
  const [picking, setPicking] = useState<{ id: string; query: string; ingredient?: IngredientTarget } | null>(null);
  /** Recipes made by edits here; further edits update them instead of making more. */
  const drafts = useRef(new Set<string>());

  // The editor as it is when an ingredient's amount arrives.
  const latest = useRef({ state, lookup });
  useEffect(() => {
    latest.current = { state, lookup };
  }, [state, lookup]);

  const setIngredients = (e: EditItem, recipe: Recipe, ingredients: readonly RecipeIngredient[], keepAmount = false) => {
    const next = editedRecipe(recipe, ingredients, e.item.label, drafts.current.has(recipe.id), newId);
    drafts.current.add(next.id);
    onRecipe(next);
    // The title stays: only what the dish consists of changes.
    dispatch({ type: 'link', id: e.item.id, ref: { kind: 'recipe', recipeId: next.id } });
    // The amount follows the ingredients; what one portion weighs is not changed by what was on this plate.
    if (!keepAmount) dispatch({ type: 'setGrams', id: e.item.id, grams: Math.round(ingredientTotal(ingredients) * 10) / 10 });
  };

  const pickIngredient = (food: Food, target: IngredientTarget, e: EditItem) => {
    const recipe = e.item.ref?.kind === 'recipe' ? lookup.recipes.get(e.item.ref.recipeId) : undefined;
    if (!recipe) return;
    const at = ingredientsAt(recipe, e.item.servedGrams ?? e.item.grams);
    if (target.kind === 'replace') setIngredients(e, recipe, at.map((i, k) => (k === target.index ? { ...i, foodId: food.id } : i)));
    else if (target.kind === 'new') {
      setIngredients(e, recipe, [...at, { foodId: food.id, grams: NEW_INGREDIENT }]);
      void onSizeIngredient?.(e.item.id, pickText(food.names, currentLocale()) ?? food.id).then((grams) => grams !== undefined && sizeIngredient(e.item.id, food.id, grams));
    }
    else {
      // Left out of the dish's weight until now, so it gets heavier by its share.
      const counted = ingredientTotal(recipe.ingredients);
      setIngredients(e, recipe, [...recipe.ingredients, { foodId: food.id, grams: target.grams }], true);
      if (counted > 0) dispatch({ type: 'setGrams', id: e.item.id, grams: Math.round((e.item.grams * (counted + target.grams)) / counted) });
      products.found(e.item.id, target.index);
    }
  };

  /** Only while the ingredient is still at its starting amount: what the person has typed stands. */
  const sizeIngredient = (itemId: string, foodId: string, grams: number) => {
    const e = latest.current.state.items.find((x) => x.item.id === itemId);
    const recipe = e?.item.ref?.kind === 'recipe' ? latest.current.lookup.recipes.get(e.item.ref.recipeId) : undefined;
    if (!e || !recipe) return;
    const at = ingredientsAt(recipe, e.item.servedGrams ?? e.item.grams);
    const index = at.map((i) => i.foodId === foodId && Math.abs(i.grams - NEW_INGREDIENT) < 0.05).lastIndexOf(true);
    if (index >= 0) setIngredients(e, recipe, at.map((i, k) => (k === index ? { ...i, grams } : i)));
  };

  const pick = (food: Food) => {
    if (!picking) return;
    onFoodPicked(food);
    const name = pickText(food.names, currentLocale()) ?? food.id;
    const current = state.items.find((e) => e.item.id === picking.id);
    if (picking.ingredient) {
      if (current) pickIngredient(food, picking.ingredient, current);
      return setPicking(null);
    }
    // The item takes the chosen food's name, as it does a product's: the old name described what was replaced.
    dispatch({ type: 'link', id: picking.id, ref: { kind: 'food', foodId: food.id }, label: name });
    setPicking(null);
  };

  /** A product chosen in the search: the item keeps its amount (its own, not the package's) and takes the product's name. */
  const pickProduct = (product: Product) => {
    if (!picking) return;
    products.adopt(product);
    const food = productFood(product);
    onFoodPicked(food);
    const current = state.items.find((e) => e.item.id === picking.id);
    if (picking.ingredient) {
      if (current) pickIngredient(food, picking.ingredient, current);
    } else dispatch({ type: 'link', id: picking.id, ref: { kind: 'food', foodId: product.id }, label: productName(product) });
    setPicking(null);
  };

  const addItem = () => {
    const item = manualItem(newId());
    // Its amount is the model's to estimate once it has a food; without a key the starting amount stays.
    dispatch({ type: 'add', item, unsized: true });
    setPicking({ id: item.id, query: '' });
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={[styles.heading, { color: c.text }]}>{t('items.heading')}</Text>
      {state.items.length > 1 ? <WholeMeal state={state} dispatch={dispatch} /> : null}
      {state.items.map((e) => (
        <ItemRow
          key={e.item.id}
          edit={e}
          lookup={lookup}
          dispatch={dispatch}
          products={products}
          onRename={onRename ? () => onRename(e) : undefined}
          onNotUsual={
            onRename && e.usual
              ? () => {
                  dispatch({ type: 'notUsual', id: e.item.id });
                  onRename({ ...e, item: { ...e.item, label: e.usual! } });
                }
              : undefined
          }
          relinking={relinking?.has(e.item.id) ?? false}
          sizing={sizing?.has(e.item.id) ?? false}
          onChoose={() => setPicking({ id: e.item.id, query: e.item.label })}
          onIngredients={(recipe, list) => setIngredients(e, recipe, list)}
          onPickIngredient={(ingredient, query) => setPicking({ id: e.item.id, query, ingredient })}
        />
      ))}
      <Button title={t('items.add')} variant="secondary" onPress={addItem} />
      {state.items.length > 0 ? (
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <NutrientSection title={t('nutrients.meal')} resolved={resolveMeal({ id: '', createdAt: 0, updatedAt: 0, eatenAt: 0, day: '', items: itemsOf(state) }, lookup)} />
        </View>
      ) : null}
      {children}
      <PhotoSheet request={products.asking && products.asking.from !== PICKER ? products.asking : null} />
      <FoodPicker visible={picking !== null} initialQuery={picking?.query ?? ''} foods={foods} onPick={pick} onPickProduct={pickProduct} readPackage={(hint) => products.readPackage(hint)} asking={products.asking?.from === PICKER ? products.asking : null} onClose={() => setPicking(null)} />
    </View>
  );
}

/** The meal as one thing: what it is called, and how many of it, which scales every item. */
function WholeMeal({ state, dispatch }: { state: EditorState; dispatch: Dispatch<EditorAction> }) {
  const { t } = useTranslation();
  const c = useTheme();
  const count = state.portions ?? 1;
  const total = state.items.reduce((sum, e) => sum + (e.item.servedGrams ?? e.item.grams), 0);
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <TextInput
        value={state.title ?? ''}
        onChangeText={(title) => dispatch({ type: 'setTitle', title })}
        placeholder={t('meal.name')}
        accessibilityLabel={t('meal.name')}
        placeholderTextColor={c.placeholder}
        multiline
        style={[styles.title, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
      />
      <Text style={{ color: c.muted }}>{t('meal.whole')}</Text>
      <View style={[styles.rowTop, { flexWrap: 'wrap' }]}>
        <PortionStepper count={count} piece={false} onChange={(portions) => dispatch({ type: 'scaleMeal', portions })} />
        <View style={styles.rowTop}>
          <GramsField small grams={Math.round(total * 10) / 10} label={t('meal.whole.weight')} onChange={(g) => total > 0 && g > 0 && dispatch({ type: 'scaleMeal', portions: (count * g) / total })} />
          <Text style={{ color: c.muted }}>{t('portion.grams')}</Text>
        </View>
      </View>
    </View>
  );
}

interface RowProps {
  edit: EditItem;
  lookup: Lookup;
  dispatch: Dispatch<EditorAction>;
  products: ProductTools;
  onRename: (() => void) | undefined;
  /** For a row taken from the usual: read it without that. */
  onNotUsual: (() => void) | undefined;
  relinking: boolean;
  sizing: boolean;
  onChoose: () => void;
  onIngredients: (recipe: Recipe, ingredients: readonly RecipeIngredient[]) => void;
  onPickIngredient: (target: IngredientTarget, query: string) => void;
}

function ItemRow({ edit, lookup, dispatch, products, onRename, onNotUsual, relinking, sizing, onChoose, onIngredients, onPickIngredient }: RowProps) {
  const { t } = useTranslation();
  const c = useTheme();
  const missing = products.missing.get(edit.item.id) ?? [];
  // What is left out may be the main ingredient, so it must not hide in a closed list.
  const [open, setOpen] = useState(missing.length > 0);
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
  // What the count amounts to, beside the stepper: the served amount, and its energy (the eaten amount's, scaled up with leftovers).
  const piece = edit.unitKind === 'piece';
  const unit = product?.basis === 'ml' ? 'ml' : 'g';
  const servedKcal = kcal !== undefined && leftover && item.grams > 0 ? (kcal * shown) / item.grams : kcal;
  const summary = servedKcal === undefined ? undefined : t('portion.summary.piece.suffix', { amount: fmtGrams(shown), unit, kcal: fmtKcal(servedKcal) });

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.rowTop}>
        <TextInput
          value={item.label}
          onChangeText={(label) => dispatch({ type: 'setLabel', id: item.id, label })}
          onEndEditing={() => hasNewLabel(edit) && onRename?.()}
          placeholder={t('item.name')}
          placeholderTextColor={c.placeholder}
          style={[styles.label, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={t('item.remove')} onPress={() => dispatch({ type: 'remove', id: item.id })} style={styles.remove}>
          <Text style={{ color: c.danger, fontSize: 22 }}>×</Text>
        </Pressable>
      </View>

      {onNotUsual ? (
        <View style={[styles.recipeRow, { flexWrap: 'wrap' }]}>
          <Text style={[styles.badge, { color: c.primary, borderColor: c.primary }]}>{t('usual.badge')}</Text>
          <Button title={t('usual.undo')} variant="ghost" onPress={onNotUsual} />
        </View>
      ) : null}

      {sizing ? (
        <View style={styles.recipeRow}>
          <ActivityIndicator color={c.primary} />
          <Text style={{ color: c.muted }}>{t('item.sizing')}</Text>
        </View>
      ) : null}
      {relinking ? (
        <View style={styles.recipeRow}>
          <ActivityIndicator color={c.primary} />
          <Text style={{ color: c.muted }}>{t('item.relinking')}</Text>
        </View>
      ) : needsRematch(edit) ? (
        // Resolving the new name failed or was never asked: the user picks.
        <Button title={t('item.rematch')} variant="ghost" onPress={onChoose} />
      ) : null}

      <View style={styles.rowTop}>
        <GramsField grams={shown} onChange={(g) => dispatch({ type: 'setGrams', id: item.id, grams: g })} />
        <Text style={{ color: c.muted }}>{t(leftover ? 'item.grams.served' : product?.basis === 'ml' ? 'portion.millilitres' : 'portion.grams')}</Text>
      </View>
      {edit.baseGrams > 0 ? (
        <View style={[styles.rowTop, { flexWrap: 'wrap' }]}>
          <PortionStepper count={shown / edit.baseGrams} piece={piece} onChange={(factor) => dispatch({ type: 'multiply', id: item.id, factor })} />
          <Text style={{ color: c.muted }}>{t(piece ? 'portion.count.pieces' : 'portion.count')}</Text>
          {summary ? (
            // "à [25] g = …" moves to the next line as one group, so the unit never leaves its field.
            <View style={[styles.rowTop, { flexShrink: 1 }]}>
              <Text style={{ color: c.muted }}>{t('portion.summary.piece.prefix')}</Text>
              <GramsField small grams={edit.baseGrams} label={t(piece ? 'portion.piece.weight.field' : 'portion.weight.field')} onChange={(g) => dispatch({ type: 'setPiece', id: item.id, grams: g })} />
              <Text style={{ color: c.muted, flexShrink: 1 }}>{summary}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {leftover ? (
        <View style={{ gap: 2 }}>
          <Text style={{ color: c.text, fontWeight: '600' }}>{t('item.leftover.summary', { served: fmtGrams(shown), eaten: fmtGrams(item.grams) })}</Text>
          <Text style={{ color: c.muted }}>{t('item.served.hint')}</Text>
        </View>
      ) : null}

      <View style={styles.rowTop}>
        {matchedName ? (
          <Pressable accessibilityRole="button" accessibilityHint={t('item.change')} onPress={onChoose} style={[styles.match, styles.changeRow]}>
            <Text style={{ color: c.text, flexShrink: 1 }} numberOfLines={2}>
              {matchedName}
            </Text>
            <Text style={{ color: c.primary, fontWeight: '600' }}>{t('item.change')} ›</Text>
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
            {t(`product.source.${product.source}`, { kcal: fmtKcal(product.per100g.ENERC_KCAL ?? 0), unit: product.basis })}
          </Text>
        </View>
      ) : null}
      {product && !product.ingredients ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: c.muted }}>{t('ingredients.ask')}</Text>
          <Button title={t('ingredients.photo')} variant="ghost" busy={products.reading === item.id} disabled={products.reading !== null} onPress={() => products.readIngredients(edit, product)} />
        </View>
      ) : null}
      {food?.source === 'estimate' ? (
        <View style={styles.recipeRow}>
          <Text style={[styles.badge, { color: c.warn, borderColor: c.warn }]}>{t('estimate.badge')}</Text>
          <Text style={{ color: c.muted, flex: 1 }}>{t('estimate.hint', { kcal: fmtKcal(food.per100g.ENERC_KCAL ?? 0) })}</Text>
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
      {choice && choice.options.length === 0 && !product ? <Text style={{ color: c.warn }}>{t(edit.labelGap ? (`product.label.${edit.labelGap}` as const) : 'product.notFound')}</Text> : null}
      {canReadLabel ? (
        <Button title={t('label.photo')} variant="ghost" busy={products.reading === item.id} disabled={products.reading !== null} onPress={() => products.readLabel(edit)} />
      ) : null}

      {resolved ? <NutrientSection title={t('nutrients.toggle')} resolved={resolved} /> : null}

      {recipe ? (
        <View style={{ gap: spacing.xs }}>
          <Pressable accessibilityRole="button" onPress={() => setOpen(!open)} style={styles.recipeRow}>
            <Text style={[styles.badge, { color: c.primary, borderColor: c.primary }]}>{t('item.recipe')}</Text>
            <Text style={{ color: c.primary }}>
              {open ? '▾ ' : '▸ '}
              {t('item.ingredients')}
            </Text>
          </Pressable>
          {open ? (
            <View style={{ gap: spacing.sm }}>
              {ingredientsAt(recipe, shown).map((ing, i, all) => {
                const f = lookup.foods.get(ing.foodId);
                const name = f ? `${pickText(f.names, locale) ?? f.id}${f.source === 'estimate' ? ` (${t('estimate.short')})` : ''}` : ing.foodId;
                return (
                  <View key={i} style={styles.ingredient}>
                    <Pressable accessibilityRole="button" onPress={() => onPickIngredient({ kind: 'replace', index: i }, name)} style={styles.match}>
                      <Text style={{ color: c.text }} numberOfLines={2}>
                        {name}
                      </Text>
                    </Pressable>
                    <GramsField grams={Math.round(ing.grams * 10) / 10} onChange={(g) => onIngredients(recipe, all.map((x, k) => (k === i ? { ...x, grams: g } : x)))} />
                    <Text style={{ color: c.muted }}>{t('portion.grams')}</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('ingredient.remove', { name })}
                      disabled={all.length === 1}
                      onPress={() => onIngredients(recipe, all.filter((_, k) => k !== i))}
                      style={[styles.removeSmall, all.length === 1 && { opacity: 0.3 }]}
                    >
                      <Text style={{ color: c.danger, fontSize: 20 }}>×</Text>
                    </Pressable>
                  </View>
                );
              })}
              {missing.map((m, i) => (
                <Pressable key={`${m.name}-${i}`} accessibilityRole="button" onPress={() => onPickIngredient({ kind: 'missing', index: i, grams: m.grams }, m.name)} style={styles.ingredient}>
                  <Text style={{ color: c.warn, flex: 1 }}>{t('ingredient.missing', { name: m.name, grams: fmtGrams(m.grams) })}</Text>
                </Pressable>
              ))}
              <Button title={t('ingredient.add')} variant="ghost" onPress={() => onPickIngredient({ kind: 'new' }, '')} />
            </View>
          ) : null}
          {recipe.basedOnRecipeId ? <Text style={{ color: c.muted }}>{t('ingredient.own')}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const fmtCount = (n: number) => formatNumber(n, { maximumFractionDigits: 2, useGrouping: false });

/** Portions as a count: minus and plus step by whole portions, the field takes decimals and fractions ("1/2", "1,5"). */
function PortionStepper({ count, piece, onChange }: { count: number; piece: boolean; onChange: (count: number) => void }) {
  const { t } = useTranslation();
  const c = useTheme();
  // What is shown is rounded to two decimals, and so is what the steps start from.
  const rounded = Math.round(count * 100) / 100;
  const [text, setText] = useState(fmtCount(count));
  const [seen, setSeen] = useState(count);
  if (seen !== count) {
    // Only external changes (grams, the buttons) rewrite the text; typing keeps what was typed.
    setSeen(count);
    const parsed = parseAmount(text);
    if (Number.isNaN(parsed) || Math.abs(parsed - count) > 0.005) setText(fmtCount(count));
  }
  const step = (next: number) => {
    setText(fmtCount(next));
    onChange(next);
  };
  const button = (label: string, a11y: string, next: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={() => step(next)} style={[styles.step, { borderColor: c.primary }]}>
      <Text style={{ color: c.primary, fontSize: 22, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.rowTop}>
      {button('−', t(piece ? 'portion.less.piece' : 'portion.less'), portionsDown(rounded))}
      <TextInput
        value={text}
        keyboardType="numbers-and-punctuation"
        selectTextOnFocus
        accessibilityLabel={t(piece ? 'portion.count.field.piece' : 'portion.count.field')}
        onChangeText={(v) => {
          setText(v);
          // Not a usable amount (empty, zero, half-typed): the amount stays as it was.
          const n = parseAmount(v);
          if (!Number.isNaN(n)) onChange(n);
        }}
        onEndEditing={() => setText(fmtCount(count))}
        style={[styles.count, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
      />
      {button('+', t(piece ? 'portion.more.piece' : 'portion.more'), portionsUp(rounded))}
    </View>
  );
}

/** Numeric field with its own text, so typing "12," does not get reformatted mid-edit. */
function GramsField({ grams, onChange, small, label }: { grams: number; onChange: (g: number) => void; small?: boolean; label?: string }) {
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
      {...(label ? { accessibilityLabel: label } : {})}
      onChangeText={(v) => {
        setText(v);
        const n = parseDecimal(v);
        onChange(Number.isNaN(n) ? 0 : n);
      }}
      style={[small ? styles.gramsSmall : styles.grams, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
    />
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: radius, padding: spacing.md, gap: spacing.sm },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { flex: 1, minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, fontSize: 16 },
  title: { minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, fontSize: 18, fontWeight: '600' },
  remove: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  grams: { width: 84, minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, fontSize: 16, textAlign: 'right' },
  gramsSmall: { width: 64, minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.sm, fontSize: 16, textAlign: 'right' },
  step: { width: TOUCH, height: TOUCH, borderWidth: 1, borderRadius: radius, alignItems: 'center', justifyContent: 'center' },
  count: { width: 72, minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.sm, fontSize: 16, textAlign: 'center' },
  match: { flex: 1, minHeight: 40, justifyContent: 'center' },
  option: { borderWidth: 1, borderRadius: radius, padding: spacing.sm, minHeight: TOUCH, justifyContent: 'center' },
  recipeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: spacing.sm, paddingVertical: 2, fontSize: 12, overflow: 'hidden' },
  ingredient: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 },
  removeSmall: { width: 40, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  changeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
