/**
 * Editing state for a meal's items (review of a new suggestion, or a saved meal). Pure, so it is unit-tested in Node.
 * Edits recompute locally with no model call (spec: Core user flow, step 5).
 */

import { type SuggestedItem, withIngredients, eatenShare, servedGrams, withEatenShare, type ItemRef, type LinkChoice, type Meal, type MealItem, type Recipe, type RecipeIngredient } from '@scc/core';

export interface EditItem {
  readonly item: MealItem;
  /** Grams one portion is, which the portion count multiplies: the suggested (corrected) amount, or the saved amount for a saved meal. For an item with leftovers, the served amount. */
  readonly baseGrams: number;
  /** What a step of the count is: one piece, or one portion (the plate as estimated). */
  readonly unitKind: 'piece' | 'portion';
  /** Eaten share of the served amount (1 without leftovers), kept apart so that typing through 0 does not lose it. */
  readonly share: number;
  /** Label the current `item.ref` was matched for; when the label differs, re-matching is offered. */
  readonly matchedLabel: string;
  readonly kind: 'primitive' | 'composite';
  /** The user set its amount, food or ingredients. */
  readonly touched: boolean;
  /** The user chose its food; the choice is remembered for the name when the meal is saved. */
  readonly chosen?: boolean;
  /** The user set the weight of one piece; saving teaches it to the product the item is. */
  readonly pieceSet?: boolean;
  /** No unit is known yet (added by hand, not sized): what is typed is what one weighs. */
  readonly open?: boolean;
  /** The model is to be asked for its amount. */
  readonly unsized?: boolean;
  /** The person set the amount, so the model leaves it. */
  readonly amountSet?: boolean;
  /** Taken from what the person usually has: what it is read as without that, while the row is still that item. */
  readonly usual?: string;
  /** Why the photographed label of its package gave no values. */
  readonly labelGap?: SuggestedItem['labelGap'];
}

export interface EditorState {
  readonly items: readonly EditItem[];
  /** The meal's name, from the model or typed. */
  readonly title?: string;
  /** The person typed the name, so a new answer does not replace it. */
  readonly titled?: boolean;
  /** How many of the whole meal is logged; 1 when absent. */
  readonly portions?: number;
}

export type EditorAction =
  | { type: 'setLabel'; id: string; label: string }
  | { type: 'setGrams'; id: string; grams: number }
  /** Set the amount to a number of portions: base grams times the count, to a tenth of a gram. */
  | { type: 'multiply'; id: string; factor: number }
  /** Set what one step is, e.g. a whole package (a piece, the default) or a dish's ingredient total (a portion). */
  | { type: 'setBase'; id: string; grams: number; kind?: 'piece' | 'portion' }
  /** Set the weight of one piece or portion: the count stays (served grams over the old weight) and the amount follows. */
  | { type: 'setPiece'; id: string; grams: number }
  | { type: 'remove'; id: string }
  /** Not the usual after all: the row takes the name read without it, to be resolved for that. */
  | { type: 'notUsual'; id: string }
  | { type: 'setTitle'; title: string }
  /** Change how many of the whole meal it is: every item's amount changes by the same factor. */
  | { type: 'scaleMeal'; portions: number }
  | { type: 'add'; item: MealItem; unsized?: boolean }
  /** The model's amount for an added item; ignored once the person has set one. Without `grams`, none is coming. */
  | { type: 'sized'; id: string; grams?: number; suggested?: MealItem['suggested']; unit?: MealItem['unit']; replaces?: string }
  /** The model's new amount for an item it judged before, now that the meal holds more. */
  | { type: 'resized'; id: string; grams: number; suggested?: MealItem['suggested'] }
  /** Ask the model again about these, with the rest of the meal in view. */
  | { type: 'resize'; ids: readonly string[] }
  | { type: 'link'; id: string; ref: ItemRef; label?: string }
  /** A renamed item, resolved alone: its food or dish for the name, or none found. Its amount stays the user's. */
  | { type: 'relinked'; id: string; label: string; ref: ItemRef | undefined }
  | { type: 'reset'; state: EditorState };

export function toEditItem(item: MealItem, kind: 'primitive' | 'composite' = 'primitive', touched = false): EditItem {
  return { item, baseGrams: item.unit?.grams ?? servedGrams(item), unitKind: item.unit?.kind ?? 'portion', share: eatenShare(item), matchedLabel: item.label, kind: item.ref?.kind === 'recipe' ? 'composite' : kind, touched, ...(touched ? { amountSet: true } : {}) };
}

export const initialState = (items: readonly EditItem[] = [], meal: Pick<Meal, 'title' | 'portions'> = {}): EditorState => ({
  items,
  ...(meal.title ? { title: meal.title } : {}),
  ...(meal.portions ? { portions: meal.portions } : {}),
});

/** A new answer in place of the items: it names the meal unless the person has, and counts it as one. */
export const answered = (state: EditorState, items: readonly EditItem[], title: string | undefined): EditorState => {
  const kept = state.titled ? state.title : (title ?? state.title);
  return { items, ...(kept !== undefined ? { title: kept } : {}), ...(state.titled ? { titled: true } : {}) };
};

/** Grams must be finite and non-negative (core's scaleTo throws otherwise). */
export function sanitizeGrams(grams: number): number {
  return Number.isFinite(grams) && grams > 0 ? grams : 0;
}

/**
 * Set the amount of an item. With leftovers, the amount is what was served: it is rescaled with the same eaten share,
 * so the served amount is never below the eaten one. Without, it is simply the eaten amount.
 */
export function withAmount(item: MealItem, amount: number, share = eatenShare(item)): MealItem {
  const served = sanitizeGrams(amount);
  if (item.servedGrams === undefined) return { ...item, grams: served };
  const rescaled = withEatenShare({ ...item, servedGrams: served }, share);
  // Rounding the eaten grams to a tenth can land a hair above a served amount that has more decimals.
  return rescaled.servedGrams !== undefined && rescaled.grams > rescaled.servedGrams ? { ...rescaled, grams: rescaled.servedGrams } : rescaled;
}

const update = (state: EditorState, id: string, fn: (e: EditItem) => EditItem): EditorState => ({
  ...state,
  items: state.items.map((e) => (e.item.id === id ? fn(e) : e)),
});

/** What sets an item's amount by hand, after which the model's is not wanted. */
const SETS_AMOUNT: ReadonlySet<EditorAction['type']> = new Set(['setGrams', 'multiply', 'setBase', 'setPiece']);

const sized = ({ unsized: _, ...e }: EditItem): EditItem => e;

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const next = reduce(state, action);
  return 'id' in action && SETS_AMOUNT.has(action.type) ? update(next, action.id, (e) => ({ ...sized(e), amountSet: true })) : next;
}

function reduce(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'setLabel':
      return update(state, action.id, (e) => ({ ...e, item: { ...e.item, label: action.label } }));
    case 'notUsual':
      return update(state, action.id, (e) => {
        if (!e.usual) return e;
        const { usual, ...rest } = e;
        return { ...rest, touched: true, item: { ...e.item, label: usual } };
      });
    case 'setGrams':
      // Where no unit is known, the grams typed become it, so that − and + step by them. A known one (a piece, a
      // portion) keeps its weight and the count follows.
      return update(state, action.id, (e) => {
        const step = e.open && sanitizeGrams(action.grams) > 0;
        return { ...e, touched: true, ...(step ? { baseGrams: action.grams } : {}), item: withAmount(e.item, action.grams, e.share) };
      });
    case 'multiply':
      return update(state, action.id, (e) => ({ ...e, touched: true, item: withAmount(e.item, Math.round(e.baseGrams * action.factor * 10) / 10, e.share) }));
    case 'setBase': // the amount one portion is, e.g. a whole package
      return update(state, action.id, (e) => ({ ...e, touched: true, baseGrams: sanitizeGrams(action.grams), unitKind: action.kind ?? 'piece', item: withAmount(e.item, action.grams, e.share) }));
    case 'setPiece':
      return update(state, action.id, (e) => {
        const grams = sanitizeGrams(action.grams);
        if (!(grams > 0)) return e;
        const count = e.baseGrams > 0 ? servedGrams(e.item) / e.baseGrams : 1;
        return { ...e, touched: true, ...(e.unitKind === 'piece' ? { pieceSet: true } : {}), baseGrams: grams, item: withAmount(e.item, Math.round(count * grams * 10) / 10, e.share) };
      });
    case 'remove':
      return { ...state, items: state.items.filter((e) => e.item.id !== action.id) };
    case 'add':
      return { ...state, items: [...state.items, { ...toEditItem(action.item), ...(action.item.unit ? {} : { open: true }), ...(action.unsized ? { unsized: true } : {}) }] };
    case 'setTitle':
      return { ...state, title: action.title, titled: true };
    case 'scaleMeal': {
      if (!(sanitizeGrams(action.portions) > 0)) return state;
      const factor = action.portions / (state.portions ?? 1);
      // Kept to a thousandth, so that stepping there and back gives the same amounts.
      return { ...state, portions: action.portions, items: state.items.map((e) => ({ ...sized(e), touched: true, amountSet: true, item: withAmount(e.item, Math.round(servedGrams(e.item) * factor * 1000) / 1000, e.share) })) };
    }
    case 'sized': {
      const target = state.items.find((e) => e.item.id === action.id);
      if (!target?.unsized) return state;
      // The same food under a vaguer name, from the photo or the words, gives up its place; nothing the person added does.
      const old = state.items.find((e) => e.item.id === action.replaces && e.item.via !== 'manual');
      const kept = old && (old.amountSet || old.item.servedGrams !== undefined) ? old.item.grams : undefined;
      const rest = old ? { ...state, items: state.items.filter((e) => e !== old) } : state;
      return update(rest, action.id, (e) => {
        const grams = sanitizeGrams(kept ?? action.grams ?? 0);
        if (!(grams > 0)) return sized(e);
        const item = withAmount(e.item, grams, e.share);
        const { open: _, ...bare } = sized(e);
        const unit = action.unit ?? { kind: 'portion' as const, grams };
        const own = kept !== undefined ? { amountSet: true, touched: true } : {};
        return { ...bare, ...own, baseGrams: unit.grams, unitKind: unit.kind, item: action.suggested && kept === undefined ? { ...item, suggested: action.suggested } : item };
      });
    }
    case 'resized':
      return update(state, action.id, (e) => {
        const grams = sanitizeGrams(action.grams);
        if (e.amountSet || !(grams > 0)) return e;
        const item = withAmount(e.item, grams, e.share);
        return { ...e, item: action.suggested ? { ...item, suggested: action.suggested } : item };
      });
    case 'resize':
      return { ...state, items: state.items.map((e) => (action.ids.includes(e.item.id) ? { ...e, unsized: true } : e)) };
    case 'link':
      return update(state, action.id, (e) => {
        const label = action.label ?? e.item.label;
        const { pieceSet: _, usual: _usual, ...rest } = e;
        return { ...rest, touched: true, chosen: true, item: { ...e.item, label, ref: action.ref }, matchedLabel: label, kind: action.ref.kind === 'recipe' ? 'composite' : 'primitive' };
      });
    case 'relinked':
      return update(state, action.id, (e) => {
        // Typed on since the lookup started: that name is not the one resolved, so it stays to be resolved.
        if (e.item.label.trim() !== action.label.trim()) return e;
        const { ref: _, ...rest } = e.item;
        const item = action.ref ? { ...rest, ref: action.ref } : rest;
        return { ...e, touched: true, item, matchedLabel: action.label, kind: action.ref?.kind === 'recipe' ? 'composite' : 'primitive' };
      });
    case 'reset':
      return action.state;
  }
}

/** Whether the label was edited after the match was made, so the match may no longer fit. */
export const needsRematch = (e: EditItem): boolean => e.item.label.trim() !== e.matchedLabel.trim();

/** A new name the user typed, rather than one they cleared. */
export const hasNewLabel = (e: EditItem): boolean => needsRematch(e) && e.item.label.trim() !== '';

export function items(state: EditorState): MealItem[] {
  return state.items.map((e) => e.item);
}

export const editedRecipe = (recipe: Recipe, ingredients: readonly RecipeIngredient[], title: string, isDraft: boolean, newId: () => string): Recipe =>
  withIngredients(recipe, ingredients, title, isDraft, newId, Date.now());

/** Recipes the edited items still point at, out of those known (suggested ones and ones loaded for a saved meal). */
export function referencedRecipes(state: EditorState, known: ReadonlyMap<string, Recipe>): Recipe[] {
  const out: Recipe[] = [];
  for (const e of state.items) {
    const ref = e.item.ref;
    if (ref?.kind !== 'recipe') continue;
    const r = known.get(ref.recipeId);
    // An edited version refers to the recipe it came from, which is saved with it.
    for (let x = r; x && !out.includes(x); x = x.basedOnRecipeId ? known.get(x.basedOnRecipeId) : undefined) out.push(x);
  }
  return out;
}

/** A new manual item: unresolved until a food is picked. */
export const manualItem = (id: string, label = '', grams = 100, now = Date.now()): MealItem => ({ id, label, grams, via: 'manual', loggedAt: now });

/** A row added by hand and never filled in: no name and no food. It would count as nothing, so it is not saved. */
export const isBlank = (e: EditItem): boolean => !e.item.ref && !e.item.label.trim();

/** The meal to save from the edited state. Blank rows are left out; labels are trimmed, and a food without one gets `fallbackLabel`. */
export function buildMeal(base: Meal, state: EditorState, now: number, fallbackLabel: string): Meal {
  const { title: _, portions: __, ...rest } = base;
  const title = state.title?.trim();
  return {
    ...rest,
    ...(title ? { title } : {}),
    ...(state.portions !== undefined && state.portions !== 1 ? { portions: state.portions } : {}),
    updatedAt: now,
    items: state.items.filter((e) => !isBlank(e)).map((e) => {
      const { unit: _, ...item } = e.item;
      return { ...item, label: item.label.trim() || fallbackLabel, ...(e.baseGrams > 0 ? { unit: { kind: e.unitKind, grams: e.baseGrams } } : {}) };
    }),
  };
}

/**
 * The foods the user chose, by the names they were chosen for: the name shown and the one the model gave, which is
 * what the next photo is likely to say. Products are left out; they remember their own names.
 */
export function linkChoicesOf(state: EditorState): LinkChoice[] {
  return state.items.flatMap((e) => {
    const ref = e.item.ref;
    if (!e.chosen || ref?.kind !== 'food' || ref.foodId.startsWith('product:')) return [];
    const labels = [...new Set([e.item.label, e.item.suggested?.label].filter((l): l is string => !!l?.trim()))];
    return labels.map((label) => ({ label, foodId: ref.foodId }));
  });
}
