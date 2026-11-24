import { Pressable, StyleSheet, Text, View } from 'react-native';
import { spacing, TOUCH, useTheme } from './theme';

interface Props {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

/** A checkbox row (role checkbox) whose whole row is the 48 pt target. */
export function Check({ label, checked, onChange, disabled }: Props) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled: !!disabled }} disabled={disabled} onPress={() => onChange(!checked)} style={[styles.row, disabled && { opacity: 0.5 }]}>
      <View style={[styles.box, { borderColor: c.primary }, checked && { backgroundColor: c.primary }]}>{checked ? <Text style={{ color: c.onPrimary, fontWeight: '800' }}>✓</Text> : null}</View>
      <Text style={{ color: c.text, fontSize: 16, flex: 1 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: TOUCH },
  box: { width: 26, height: 26, borderWidth: 2, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
});
