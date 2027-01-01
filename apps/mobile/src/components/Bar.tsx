import { View } from 'react-native';
import { barParts } from './bar-parts';
import { useTheme } from './theme';

interface Props {
  /** What is there as a share of the limit; above 1 the part past the limit shows in the marker colour. */
  value: number;
  label: string;
  /** Where to draw a thin vertical line across the bar, as a share of the limit: the pace to stay on. */
  mark?: number;
  /** Draw the line at the limit itself, once the value is past it. */
  markLimit?: boolean;
}

/** A plain progress bar. Past the limit the rest is marker yellow, never red: nothing about eating is an alarm. */
export function Bar({ value, label, mark, markLimit }: Props) {
  const c = useTheme();
  const parts = barParts(value, markLimit ? 1 : mark);
  const line = markLimit ? parts.limit : parts.mark;
  const bar = (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ height: 10, borderRadius: 5, backgroundColor: parts.limit === undefined ? c.border : c.marker, overflow: 'hidden' }}>
      <View style={{ width: `${parts.fill * 100}%`, height: '100%', backgroundColor: c.primary }} />
    </View>
  );
  if (mark === undefined && !markLimit) return bar;
  // The line reaches a little above and below the bar so it shows where it crosses the fill, like a usage indicator.
  return (
    <View style={{ height: 18, justifyContent: 'center' }}>
      {bar}
      {line === undefined ? null : <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: `${line * 100}%`, marginLeft: -1, width: 2, borderRadius: 1, backgroundColor: c.text }} />}
    </View>
  );
}
