import { describe, expect, it } from 'vitest';
import type { Recipe } from '@scc/core';
import { buildMeal, editorReducer, initialState, manualItem, needsRematch, referencedRecipes, toEditItem } from '../editor';

const item = (id: string, grams: number, label = id) => ({ id, label, grams });
const start = () => initialState([toEditItem(item('a', 100)), toEditItem(item('b', 40))]);

describe('editorReducer', () => {
  it('multiplies relative to the base grams, not the current ones', () => {
    let s = editorReducer(start(), { type: 'multiply', id: 'a', factor: 1.5 });
    expect(s.items[0]!.item.grams).toBe(150);
    s = editorReducer(s, { type: 'multiply', id: 'a', factor: 0.5 });
    expect(s.items[0]!.item.grams).toBe(50);
    s = editorReducer(s, { type: 'multiply', id: 'a', factor: 1 });
    expect(s.items[0]!.item.grams).toBe(100);
  });
  it('setGrams sanitizes invalid values', () => {
    const s = editorReducer(start(), { type: 'setGrams', id: 'a', grams: NaN });
    expect(s.items[0]!.item.grams).toBe(0);
    expect(editorReducer(s, { type: 'setGrams', id: 'a', grams: -5 }).items[0]!.item.grams).toBe(0);
    expect(editorReducer(s, { type: 'setGrams', id: 'a', grams: 12.5 }).items[0]!.item.grams).toBe(12.5);
  });
  it('removes and adds items', () => {
    let s = editorReducer(start(), { type: 'remove', id: 'a' });
    expect(s.items.map((e) => e.item.id)).toEqual(['b']);
    s = editorReducer(s, { type: 'add', item: manualItem('c') });
    expect(s.items.map((e) => e.item.id)).toEqual(['b', 'c']);
    expect(s.items[1]!.item.ref).toBeUndefined();
  });
  it('re-links an item and offers re-match only after the label changes', () => {
    let s = editorReducer(start(), { type: 'setLabel', id: 'a', label: 'rice' });
    expect(needsRematch(s.items[0]!)).toBe(true);
    s = editorReducer(s, { type: 'link', id: 'a', ref: { kind: 'food', foodId: 'lmv:1' } });
    expect(s.items[0]!.item.ref).toEqual({ kind: 'food', foodId: 'lmv:1' });
    expect(needsRematch(s.items[0]!)).toBe(false);
    expect(needsRematch(editorReducer(s, { type: 'setLabel', id: 'a', label: 'rice and beans' }).items[0]!)).toBe(true);
  });
  it('link can rename and marks recipes as composite', () => {
    const s = editorReducer(start(), { type: 'link', id: 'b', ref: { kind: 'recipe', recipeId: 'r1' }, label: 'Tzatziki' });
    expect(s.items[1]!.item.label).toBe('Tzatziki');
    expect(s.items[1]!.kind).toBe('composite');
  });
});

describe('meal building', () => {
  const recipe = (id: string): Recipe => ({ id, name: id, ingredients: [], createdAt: 1, updatedAt: 1 });
  it('keeps only recipes still referenced', () => {
    const s = initialState([toEditItem({ id: 'x', label: 'x', grams: 1, ref: { kind: 'recipe', recipeId: 'r1' } })]);
    const known = new Map([['r1', recipe('r1')], ['r2', recipe('r2')]]);
    expect(referencedRecipes(s, known).map((r) => r.id)).toEqual(['r1']);
  });
  it('trims labels, falls back for empty ones and bumps updatedAt', () => {
    const s = editorReducer(start(), { type: 'setLabel', id: 'a', label: '  ' });
    const m = buildMeal({ id: 'm', createdAt: 1, updatedAt: 1, eatenAt: 5, items: [] }, s, 9, 'Item');
    expect(m.items[0]!.label).toBe('Item');
    expect(m.updatedAt).toBe(9);
    expect(m.eatenAt).toBe(5);
  });
});
