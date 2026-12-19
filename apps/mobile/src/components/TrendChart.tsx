import { useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import { chartModel } from '../features/weight';
import type { LocalDay, WeightEntry } from '@scc/core';
import { formatNumber } from '../i18n';
import { spacing, useTheme } from './theme';

interface Props {
  weights: readonly WeightEntry[];
  from: LocalDay;
  to: LocalDay;
  /** The fitted line's values at `from` and `to`, when there is a fit. */
  fit: { readonly startKg: number; readonly endKg: number } | undefined;
  label: string;
  dotsLabel: string;
  lineLabel: string;
}

const HEIGHT = 160;
const DOT = 8;
const fmt = (n: number) => formatNumber(n, { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/** Weigh-ins in an interval as dots and the fitted straight line, drawn from plain Views. */
export function TrendChart({ weights, from, to, fit, label, dotsLabel, lineLabel }: Props) {
  const c = useTheme();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.max(0, Math.floor(e.nativeEvent.layout.width)));
  const m = width > 0 ? chartModel(weights, { from, to }, fit, width, HEIGHT) : undefined;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ width: 44, height: HEIGHT, justifyContent: 'space-between' }}>
          <Text style={{ color: c.muted, fontSize: 12 }}>{m ? fmt(m.maxKg) : ' '}</Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>{m ? fmt(m.minKg) : ' '}</Text>
        </View>
        <View onLayout={onLayout} style={{ flex: 1, height: HEIGHT, borderLeftWidth: 1, borderBottomWidth: 1, borderColor: c.border }}>
          {m?.line.map((s, i) => {
            const dx = s.to.x - s.from.x;
            const dy = s.to.y - s.from.y;
            const length = Math.hypot(dx, dy);
            return (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: (s.from.x + s.to.x) / 2 - length / 2,
                  top: (s.from.y + s.to.y) / 2 - 1,
                  width: length,
                  height: 2,
                  backgroundColor: c.primary,
                  transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
                }}
              />
            );
          })}
          {m?.dots.map((p, i) => (
            <View key={i} style={{ position: 'absolute', left: p.x - DOT / 2, top: p.y - DOT / 2, width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: c.muted }} />
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.lg, paddingLeft: 52 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: c.muted }} />
          <Text style={{ color: c.muted }}>{dotsLabel}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <View style={{ width: 16, height: 2, backgroundColor: c.primary }} />
          <Text style={{ color: c.muted }}>{lineLabel}</Text>
        </View>
      </View>
    </View>
  );
}
