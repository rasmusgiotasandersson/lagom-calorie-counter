import { productFood, type Lookup, type Meal, type Product, type Recipe } from '@scc/core';
import type { AppData } from '../data';
import { foodIdsOf, recipeIdsOf } from './totals';

/** Load the foods and recipes the meals refer to, plus any recipes already in memory (new suggestions). */
export async function loadLookup(data: AppData, meals: readonly Meal[], extraRecipes: readonly Recipe[] = [], extraProducts: readonly Product[] = []): Promise<Lookup> {
  const saved = await data.getRecipes(recipeIdsOf(meals).filter((id) => !extraRecipes.some((r) => r.id === id)));
  const recipes = new Map<string, Recipe>(saved);
  for (const r of extraRecipes) recipes.set(r.id, r);
  const foods = await data.foods.getMany(foodIdsOf(meals, recipes));
  const all = new Map(foods);
  for (const p of extraProducts) if (!all.has(p.id)) all.set(p.id, productFood(p));
  return { foods: all, recipes };
}

export const mergeLookup = (a: Lookup, b: Lookup): Lookup => ({ foods: new Map([...a.foods, ...b.foods]), recipes: new Map([...a.recipes, ...b.recipes]) });
