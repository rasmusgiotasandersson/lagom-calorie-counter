/** Save with a changed text, choosing Update: the meal is recognized again from the text and then saved, as Save asked. */

import { useEffect, useEffectEvent, useRef } from 'react';
import type { Rerecognition } from './use-recognition';

/**
 * Returns the action for Update in the save prompt. It saves only once the new answer is in the editor, so the saved
 * meal is the updated one; if the update fails or finds nothing, nothing is saved and the screen shows why.
 */
export function useUpdateThenSave(rec: Rerecognition, save: (typed: boolean) => void): () => void {
  const queued = useRef(false);
  const settled = useEffectEvent(() => save(true));
  const { busy, pending, error, foundNothing } = rec;
  useEffect(() => {
    if (!queued.current || busy) return;
    queued.current = false;
    if (!pending && error === null && !foundNothing) settled();
  }, [busy, pending, error, foundNothing]);
  return () => {
    queued.current = true;
    rec.rerun();
  };
}
