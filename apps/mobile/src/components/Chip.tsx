import { Pressable, StyleSheet, Text } from 'react-native';
import { radius, spacing, TOUCH, useTheme } from './theme';

interface Props {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  /** Read aloud instead of the visible label. */
  accessibilityLabel?: string;
  minWidth?: number;
}

/** A selectable pill, used for single choices (sex, goal, weekday, intensity, eaten share). */
export function Chip({ label, selected, onPress, disabled, accessibilityLabel, minWidth }: Props) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, { borderColor: c.primary, minWidth }, selected && { backgroundColor: c.primary }, disabled && { opacity: 0.5 }]}
    >
      <Text style={{ color: selected ? c.onPrimary : c.primary, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
});
