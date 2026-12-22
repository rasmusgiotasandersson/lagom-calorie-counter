import { ActivityIndicator, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { radius, spacing, TOUCH, useTheme } from './theme';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

interface Props {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  /** For a title that is only a symbol. */
  accessibilityLabel?: string;
}

export function Button({ title, onPress, variant = 'primary', disabled, busy, style, accessibilityLabel }: Props) {
  const c = useTheme();
  const filled = variant === 'primary';
  const fg = filled ? c.onPrimary : variant === 'danger' ? c.danger : c.primary;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        filled && { backgroundColor: c.primary },
        variant === 'secondary' && { borderWidth: 1, borderColor: c.primary },
        variant === 'danger' && { borderWidth: 1, borderColor: c.danger },
        (disabled || busy) && { opacity: 0.5 },
        pressed && { opacity: 0.75 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[styles.text, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: TOUCH, borderRadius: radius, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 16, fontWeight: '600' },
});
