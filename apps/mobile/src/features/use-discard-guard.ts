/** Asking before unsaved changes are thrown away by going back, the platform convention for an edit screen. */

import { useCallback, useRef } from 'react';
import { Alert } from 'react-native';
import { useNavigation, usePreventRemove } from 'expo-router';
import { useTranslation } from 'react-i18next';

/**
 * While `dirty`, going back (button, gesture, header arrow) asks first. `leave` lets the screen's own navigation after a
 * save or delete through without asking.
 */
export function useDiscardGuard(dirty: boolean): { leave: () => void } {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const leaving = useRef(false);
  usePreventRemove(dirty, ({ data }) => {
    if (leaving.current) return navigation.dispatch(data.action);
    Alert.alert(t('discard.title'), t('discard.body'), [
      { text: t('discard.keep'), style: 'cancel' },
      { text: t('discard.confirm'), style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  return { leave: useCallback(() => void (leaving.current = true), []) };
}
