import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { LocalDay } from '@scc/core';
import { Button } from './Button';
import { radius, spacing, TOUCH, useTheme } from './theme';
import { formatDay } from '../i18n';
import { firstOfMonth, monthGrid, shiftMonth } from '../features/calendar';

interface Props {
  visible: boolean;
  title: string;
  value: LocalDay;
  /** Days outside min..max cannot be chosen. */
  min: LocalDay;
  max: LocalDay;
  onPick: (day: LocalDay) => void;
  onCancel: () => void;
}

/**
 * A month calendar in plain JavaScript: the phone's own date picker is native code, which would need a new build
 * instead of an update. Monday first; tapping a day picks it and closes.
 */
export function DatePickerModal({ visible, title, value, min, max, onPick, onCancel }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  const [shown, setShown] = useState({ year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) });
  const grid = monthGrid(shown.year, shown.month);
  const arrow = (symbol: string, label: string, delta: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setShown(shiftMonth(shown.year, shown.month, delta))} style={styles.arrow}>
      <Text style={{ color: c.primary, fontSize: 24, fontWeight: '700' }}>{symbol}</Text>
    </Pressable>
  );
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} onShow={() => setShown({ year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) })}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={{ color: c.muted, textAlign: 'center' }}>{title}</Text>
          <View style={styles.row}>
            {arrow('‹', t('calendar.prevMonth'), -1)}
            <Text style={{ flex: 1, color: c.text, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>{formatDay(firstOfMonth(shown.year, shown.month), { month: 'long', year: 'numeric' })}</Text>
            {arrow('›', t('calendar.nextMonth'), 1)}
          </View>
          <View style={styles.row}>
            {Array.from({ length: 7 }, (_, i) => (
              <Text key={i} style={[styles.cell, { color: c.muted, minHeight: 0 }]}>
                {formatDay(`2026-06-0${1 + i}`, { weekday: 'narrow' })}
              </Text>
            ))}
          </View>
          {grid.map((week, i) => (
            <View key={i} style={styles.row}>
              {week.map((day, j) => {
                if (day === null) return <View key={j} style={styles.cell} />;
                const enabled = day >= min && day <= max;
                const selected = day === value;
                return (
                  <Pressable
                    key={j}
                    accessibilityRole="button"
                    accessibilityLabel={formatDay(day)}
                    accessibilityState={{ disabled: !enabled, selected }}
                    disabled={!enabled}
                    onPress={() => onPick(day)}
                    style={[styles.cell, selected && { backgroundColor: c.primary, borderRadius: radius }, !enabled && { opacity: 0.3 }]}
                  >
                    <Text style={{ color: selected ? c.onPrimary : c.text, fontSize: 16 }}>{Number(day.slice(8))}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          <Button title={t('common.cancel')} variant="ghost" onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: spacing.lg },
  sheet: { borderWidth: 1, borderRadius: radius, padding: spacing.md, gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center' },
  cell: { flex: 1, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center', textAlign: 'center' },
  arrow: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
