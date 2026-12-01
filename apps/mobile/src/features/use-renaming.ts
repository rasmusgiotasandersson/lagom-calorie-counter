/** Renaming one item of a meal: that item alone is resolved for its new name, and nothing else changes. */

import { useCallback, useState, type Dispatch } from 'react';
import type { MealSuggestion } from '@scc/core';
import type { EditItem, EditorAction } from './editor';
import { useRelink } from './use-recognition';

export interface Renaming {
  /** Resolve the item's new name; its amount stays. */
  rename(e: EditItem): void;
  /** Items being resolved. */
  readonly pending: ReadonlySet<string>;
  readonly busy: boolean;
}

/** `apply` makes a result's foods and recipes known before the item points at them. */
export function useRenaming(dispatch: Dispatch<EditorAction>, apply: (s: MealSuggestion) => unknown): Renaming {
  const relink = useRelink();
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const rename = useCallback(
    (e: EditItem) => {
      const id = e.item.id;
      const label = e.item.label.trim();
      const grams = e.item.servedGrams ?? e.item.grams;
      setPending((p) => new Set(p).add(id));
      relink({ name: label, grams: grams > 0 ? grams : 100, kind: e.kind })
        .then(async (s) => {
          await apply(s);
          const ref = s.items[0]?.item.ref;
          dispatch({ type: 'relinked', id, label, ref });
        })
        // Offline or failing: the item keeps its old food, and Find match lets the user pick.
        .catch(() => undefined)
        .finally(() =>
          setPending((p) => {
            const next = new Set(p);
            next.delete(id);
            return next;
          }),
        );
    },
    [relink, dispatch, apply],
  );
  return { rename, pending, busy: pending.size > 0 };
}
