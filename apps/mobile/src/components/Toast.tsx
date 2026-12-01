import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, useTheme } from './theme';

/** How long a notice stays: long enough to read it and reach Undo. */
const SHOW_MS = 6000;

interface Notice {
  readonly message: string;
  readonly action?: { readonly label: string; readonly onPress: () => void };
}

const ToastContext = createContext<(notice: Notice) => void>(() => undefined);

/**
 * A brief notice at the bottom of the screen, above everything, with an optional action such as Undo (Material's
 * snackbar). It lives above the screens so it stays when the screen that showed it closes, as after deleting a meal.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [notice, setNotice] = useState<Notice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((n: Notice) => {
    clearTimeout(timer.current);
    setNotice(n);
    timer.current = setTimeout(() => setNotice(null), SHOW_MS);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {notice ? (
        <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + spacing.lg }]}>
          <View accessibilityLiveRegion="polite" style={[styles.toast, { backgroundColor: c.text }]}>
            <Text style={{ color: c.bg, flex: 1 }}>{notice.message}</Text>
            {notice.action ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={12}
                onPress={() => {
                  clearTimeout(timer.current);
                  setNotice(null);
                  notice.action!.onPress();
                }}
              >
                <Text style={{ color: c.isDark ? '#1f7a4d' : '#4cc38a', fontWeight: '700' }}>{notice.action.label}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg },
  toast: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: 8, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 48 },
});
