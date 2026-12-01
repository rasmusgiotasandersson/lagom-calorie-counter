/** Asking before unsaved changes are thrown away by going back, the platform convention for an edit screen. */

import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { usePreventRemove } from 'expo-router';
import { useTranslation } from 'react-i18next';

/**
 * While `dirty`, going back (button, gesture, header arrow) asks first. `leave` lets the screen's own navigation after a
 * save or delete through without asking.
 *
 * A blocked navigation goes on only through `repeat`, which lifts the guard before sending it again. Sending the blocked
 * action again with the guard still on is blocked again, and again: a loop that froze saving until React gave up.
 */
export function useDiscardGuard(dirty: boolean): { leave: () => void } {
  const { t } = useTranslation();
  const leaving = useRef(false);
  const [released, setReleased] = useState(false);
  usePreventRemove(dirty && !released, ({ repeat }) => {
    const go = () => {
      setReleased(true);
      repeat();
    };
    if (leaving.current) return go();
    Alert.alert(t('discard.title'), t('discard.body'), [
      { text: t('discard.keep'), style: 'cancel' },
      { text: t('discard.confirm'), style: 'destructive', onPress: go },
    ]);
  });
  return { leave: useCallback(() => void (leaving.current = true), []) };
}
