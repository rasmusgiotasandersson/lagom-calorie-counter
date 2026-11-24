import { View } from 'react-native';
import { useTheme } from './theme';

interface Props {
  /** 0..1 and above; the fill stops at the end of the bar. */
  value: number;
  label: string;
}

/** A plain progress bar. The fill never changes colour: nothing about eating is an alarm. */
export function Bar({ value, label }: Props) {
  const c = useTheme();
  const share = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ height: 10, borderRadius: 5, backgroundColor: c.border, overflow: 'hidden' }}>
      <View style={{ width: `${share * 100}%`, height: '100%', backgroundColor: c.primary }} />
    </View>
  );
}
