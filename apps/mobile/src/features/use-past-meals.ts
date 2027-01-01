import { useEffect, useState } from 'react';
import { addDays, dayOf, type Lookup, type Meal } from '@scc/core';
import { useData } from '../data';
import { USUAL_DAYS } from './earlier';
import { loadKept } from './kept';
import { loadLookup } from './lookup';
import { currentMeals, currentRecipe, isGone, loadChanges } from './replaced';
import { EMPTY_LOOKUP, recipeIdsOf } from './totals';

export interface PastMeals {
  readonly meals: readonly Meal[];
  readonly lookup: Lookup;
  /** Ids of the products measured in millilitres. */
  readonly drinks: ReadonlySet<string>;
}

const NONE: PastMeals = { meals: [], lookup: EMPTY_LOOKUP, drinks: new Set() };

/** The meals that can be offered again, read once when `wanted`; a failing read offers none. */
export function usePastMeals(wanted: boolean): PastMeals {
  const data = useData();
  const [past, setPast] = useState<PastMeals>(NONE);
  useEffect(() => {
    if (!wanted) return;
    let stale = false;
    void (async () => {
      const today = dayOf(Date.now(), 0);
      // What was saved without being logged is offered whatever its age.
      const [stored, kept, changes] = await Promise.all([data.mealsInDays(addDays(today, -USUAL_DAYS), addDays(today, 1)), loadKept(data), loadChanges(data)]);
      // A meal holding something deleted is left out whole: a tap logs all of it.
      const meals = currentMeals([...stored, ...kept].filter((m) => !m.items.some((i) => isGone(i, changes))), changes);
      const recipes = [...(await data.getRecipes(recipeIdsOf(meals))).values()].map((r) => currentRecipe(r, changes));
      const [lookup, products] = await Promise.all([loadLookup(data, meals, recipes), data.products()]);
      if (!stale) setPast({ meals, lookup, drinks: new Set(products.filter((p) => p.basis === 'ml').map((p) => p.id)) });
    })().catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [data, wanted]);
  return past;
}
