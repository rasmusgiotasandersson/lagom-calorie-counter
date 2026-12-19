import { View } from 'react-native';
import { useTheme } from './theme';

interface Props {
  /** 0..1 and above; the fill stops at the end of the bar. */
  value: number;
  label: string;
  /** Where to draw a thin vertical line across the bar, 0..1: the pace to stay on (never a verdict on the fill). */
  mark?: number;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** A plain progress bar. The fill never changes colour: nothing about eating is an alarm. */
export function Bar({ value, label, mark }: Props) {
  const c = useTheme();
  const bar = (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ height: 10, borderRadius: 5, backgroundColor: c.border, overflow: 'hidden' }}>
      <View style={{ width: `${clamp01(value) * 100}%`, height: '100%', backgroundColor: c.primary }} />
    </View>
  );
  if (mark === undefined) return bar;
  // The line reaches a little above and below the bar so it shows where it crosses the fill, like a usage indicator.
  return (
    <View style={{ height: 18, justifyContent: 'center' }}>
      {bar}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: `${clamp01(mark) * 100}%`, marginLeft: -1, width: 2, borderRadius: 1, backgroundColor: c.text }} />
    </View>
  );
}
