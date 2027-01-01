/**
 * Saving a product or a dish's recipe without logging it. The recipes and products are stored as a meal would store
 * them; what held them is kept in a setting as the meal it would have been, so it is offered by name like an earlier
 * meal and counts toward no day.
 */

import type { Meal, Product, Recipe } from '@scc/core';
import type { AppData } from '../data';

export const loadKept = async (data: AppData): Promise<readonly Meal[]> => (await data.getSetting('kept')) ?? [];

export async function keepMeal(data: AppData, meal: Meal, recipes: readonly Recipe[], products: readonly Product[]): Promise<void> {
  await data.saveRecipes(recipes);
  await data.saveProducts(products);
  // Last, so that what is offered always has what it points at.
  await data.setSetting('kept', [...(await loadKept(data)), meal]);
}

/** Takes the offer back; the recipes and products stay, as they do when a meal is deleted. */
export async function forgetKept(data: AppData, id: string): Promise<void> {
  await data.setSetting('kept', (await loadKept(data)).filter((m) => m.id !== id));
}
