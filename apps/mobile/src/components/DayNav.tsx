import { Pressable, StyleSheet, Text, View } from 'react-native';
import { spacing, TOUCH, useTheme } from './theme';

interface Props {
  title: string;
  subtitle?: string;
  prevLabel: string;
  nextLabel: string;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

/** Previous and next arrows around a date. */
export function DayNav({ title, subtitle, prevLabel, nextLabel, canPrev, canNext, onPrev, onNext }: Props) {
  const c = useTheme();
  const arrow = (symbol: string, label: string, enabled: boolean, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !enabled }} disabled={!enabled} onPress={onPress} style={[styles.arrow, !enabled && { opacity: 0.3 }]}>
      <Text style={{ color: c.primary, fontSize: 24, fontWeight: '700' }}>{symbol}</Text>
    </Pressable>
  );
  return (
    <View style={styles.row}>
      {arrow('‹', prevLabel, canPrev, onPrev)}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text style={{ color: c.text, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
        {subtitle ? <Text style={{ color: c.muted }}>{subtitle}</Text> : null}
      </View>
      {arrow('›', nextLabel, canNext, onNext)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  arrow: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
