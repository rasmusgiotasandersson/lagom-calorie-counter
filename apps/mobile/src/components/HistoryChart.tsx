import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import type { History } from '../features/history';
import { formatNumber } from '../i18n';
import { spacing, useTheme } from './theme';

interface Props {
  history: History;
  selected: number;
  /** Whether the selected day's bar is lit: only once the user has tapped one. */
  marked: boolean;
  onSelect: (index: number) => void;
  label: string;
  dayLabel: (index: number) => string;
  legend: { readonly intake: string; readonly incomplete: string; readonly target: string; readonly need: string; readonly average: string };
}

const HEIGHT = 200;
const AXIS = 44;
const FADED = 0.35;
const fmt = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });

/** A bar a day, the day's target and energy need as stepped lines and the period's average as a dashed one, drawn from plain Views. */
export function HistoryChart({ history, selected, marked, onSelect, label, dayLabel, legend }: Props) {
  const c = useTheme();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.max(0, Math.floor(e.nativeEvent.layout.width)));
  // A round number above everything drawn, so the halfway line is round too.
  const top = Math.max(1000, Math.ceil(history.max / 1000) * 1000);
  const y = (kcal: number) => HEIGHT - (kcal / top) * HEIGHT;
  const slot = history.days.length ? width / history.days.length : 0;
  const bar = Math.max(1, Math.min(32, slot - 2));
  const dashes = Math.floor(width / 10);
  return (
    <View accessibilityLabel={label} style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ width: AXIS, height: HEIGHT }}>
          {[top, top / 2, 0].map((v) => (
            <Text key={v} style={[styles.tick, { color: c.muted, top: y(v) - 8 }]}>
              {fmt(v)}
            </Text>
          ))}
        </View>
        <View onLayout={onLayout} style={{ flex: 1, height: HEIGHT }}>
          {[top, top / 2, 0].map((v) => (
            <View key={v} style={{ position: 'absolute', left: 0, right: 0, top: y(v), height: StyleSheet.hairlineWidth, backgroundColor: c.border }} />
          ))}
          {width > 0
            ? history.days.map((d, i) => (
                <Pressable
                  key={d.day}
                  accessibilityRole="button"
                  accessibilityLabel={dayLabel(i)}
                  accessibilityState={{ selected: i === selected }}
                  onPress={() => onSelect(i)}
                  style={{ position: 'absolute', left: i * slot, width: slot, top: 0, height: HEIGHT }}
                >
                  {d.kcal ? (
                    <View style={{ position: 'absolute', left: (slot - bar) / 2, width: bar, bottom: 0, height: HEIGHT - y(d.kcal), backgroundColor: c.primary, opacity: d.complete ? 1 : FADED, borderTopLeftRadius: Math.min(4, bar / 2), borderTopRightRadius: Math.min(4, bar / 2) }} />
                  ) : null}
                  {/* The tapped bar is washed with the text colour, the lightest there is on dark and the darkest on light; a day with no bar gets a stub. */}
                  {marked && i === selected ? (
                    <View style={{ position: 'absolute', left: (slot - bar) / 2, width: bar, bottom: 0, height: d.kcal ? HEIGHT - y(d.kcal) : 6, backgroundColor: c.text, opacity: 0.6, borderTopLeftRadius: Math.min(4, bar / 2), borderTopRightRadius: Math.min(4, bar / 2) }} />
                  ) : null}
                  {d.need !== undefined ? <View style={{ position: 'absolute', left: 0, width: Math.ceil(slot), top: y(d.need) - 1, height: 2, backgroundColor: c.danger }} /> : null}
                  {d.target !== undefined ? <View style={{ position: 'absolute', left: 0, width: Math.ceil(slot), top: y(d.target) - 1, height: 2, backgroundColor: c.text }} /> : null}
                </Pressable>
              ))
            : null}
          {history.average !== undefined
            ? Array.from({ length: dashes }, (_, i) => (
                <View key={i} pointerEvents="none" style={{ position: 'absolute', left: i * 10, width: 6, top: y(history.average!) - 1, height: 2, backgroundColor: c.warn }} />
              ))
            : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs, paddingLeft: AXIS + spacing.sm }}>
        <Key text={legend.intake}>
          <View style={{ width: 8, height: 12, backgroundColor: c.primary }} />
        </Key>
        <Key text={legend.incomplete}>
          <View style={{ width: 8, height: 12, backgroundColor: c.primary, opacity: FADED }} />
        </Key>
        <Key text={legend.target}>
          <View style={{ width: 16, height: 2, backgroundColor: c.text }} />
        </Key>
        <Key text={legend.need}>
          <View style={{ width: 16, height: 2, backgroundColor: c.danger }} />
        </Key>
        <Key text={legend.average}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <View style={{ width: 6, height: 2, backgroundColor: c.warn }} />
            <View style={{ width: 6, height: 2, backgroundColor: c.warn }} />
          </View>
        </Key>
      </View>
    </View>
  );
}

function Key({ text, children }: { text: string; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
      {children}
      <Text style={{ color: c.muted }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tick: { position: 'absolute', right: 0, fontSize: 12, lineHeight: 16 },
});
