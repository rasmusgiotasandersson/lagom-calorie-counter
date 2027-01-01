import { Text, View } from 'react-native';
import { barParts, type BarPart, type BarTone } from './bar-parts';
import { useTheme } from './theme';

interface Props {
  /** What is there, kcal. */
  eaten: number;
  /** What the bar is held against: the target or the week's budget. */
  target: number;
  targetName: string;
  /** What keeps the weight as it is; may be above or below the target. */
  need?: number;
  needName: string;
  /** Where to stand at the end of today to stay on pace, drawn without a name. */
  pace?: number;
  /** The stretch of what was eaten to light up, the chosen day's share of a week, and the words that name it. */
  part?: BarPart & { readonly name: string };
  label: string;
}

const LABEL_WIDTH = 80;

/** Past the target the fill is marker yellow, past the need as well orange, never red: nothing about eating is an alarm. */
export function Bar({ eaten, target, targetName, need, needName, pace, part, label }: Props) {
  const c = useTheme();
  const parts = barParts(eaten, target, need, pace, part);
  const lit: Record<BarTone, string> = { within: c.primaryLit, over: c.markerLit, overBoth: c.overBothLit };
  const colours: Record<BarTone, string> = { within: c.primary, over: c.marker, overBoth: c.overBoth };
  // Names need room above and below; without them the bar takes only what its line does.
  const named = parts.target !== undefined;
  const top = named ? 18 : 4;
  // A bar with a part to light up is taller, so the part can be seen.
  const thick = part ? 16 : 10;
  // The lines reach a little above and below the bar so they show where they cross the fill.
  const line = (at: number) => <View pointerEvents="none" style={{ position: 'absolute', top: top - 4, height: thick + 8, left: `${at * 100}%`, marginLeft: -1, width: 2, borderRadius: 1, backgroundColor: c.text }} />;
  // A name near the end of the bar ends at its line instead of being centred on it, so it stays inside the card.
  const name = (at: number, text: string, top: number) => {
    const place = at > 0.9 ? ({ right: `${(1 - at) * 100}%`, textAlign: 'right' } as const) : at < 0.1 ? ({ left: `${at * 100}%`, textAlign: 'left' } as const) : ({ left: `${at * 100}%`, marginLeft: -LABEL_WIDTH / 2, textAlign: 'center' } as const);
    return <Text style={{ position: 'absolute', top, width: LABEL_WIDTH, fontSize: 12, lineHeight: 14, color: c.muted, ...place }}>{text}</Text>;
  };
  const drawn = (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={part ? `${label}; ${part.name}` : label} style={{ height: (!named ? 18 : parts.need === undefined ? 32 : 46) + thick - 10 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top, height: thick, borderRadius: thick / 2, backgroundColor: c.border, overflow: 'hidden' }}>
        {parts.segments.map((s) => (
          <View key={s.tone} style={{ position: 'absolute', top: 0, bottom: 0, left: `${s.from * 100}%`, width: `${(s.to - s.from) * 100}%`, backgroundColor: colours[s.tone] }} />
        ))}
        {parts.chosen?.map((s) => (
          <View key={s.tone} style={{ position: 'absolute', top: 0, bottom: 0, left: `${s.from * 100}%`, width: `${(s.to - s.from) * 100}%`, minWidth: 3, backgroundColor: lit[s.tone] }} />
        ))}
      </View>
      {parts.pace === undefined ? null : line(parts.pace)}
      {parts.target === undefined ? null : line(parts.target)}
      {parts.target === undefined ? null : name(parts.target, targetName, 0)}
      {parts.need === undefined ? null : line(parts.need)}
      {parts.need === undefined ? null : name(parts.need, needName, 22 + thick)}
    </View>
  );
  if (!part || !parts.chosen) return drawn;
  return (
    <View style={{ gap: 4 }}>
      {drawn}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 16, height: 12, borderRadius: 3, flexDirection: 'row', overflow: 'hidden' }}>
          {parts.chosen!.map((s) => (
            <View key={s.tone} style={{ flex: 1, backgroundColor: lit[s.tone] }} />
          ))}
        </View>
        <Text style={{ color: c.text }}>{part.name.charAt(0).toUpperCase() + part.name.slice(1)}</Text>
      </View>
    </View>
  );
}
