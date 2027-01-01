import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../i18n';
import { Button } from './Button';
import { spacing, useTheme } from './theme';

interface Props {
  /** The total the save would log; absent where there is none to show. */
  kcal?: number;
  title: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  /** Why the last save failed, shown above the button. */
  error?: string | undefined;
  /** A lesser way out, below Save. */
  other?: { readonly title: string; readonly onPress: () => void } | undefined;
}

/**
 * The total and Save, fixed to the bottom of a screen that logs something, so saving never needs a scroll to find. The
 * screen's content scrolls above it.
 */
export function SaveBar({ kcal, title, onPress, busy, disabled, error, other }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { backgroundColor: c.card, borderTopColor: c.border, paddingBottom: insets.bottom + spacing.sm }]}>
      {error ? <Text style={{ color: c.danger }}>{error}</Text> : null}
      <View style={styles.row}>
        {kcal !== undefined ? <Text style={[styles.total, { color: c.text }]}>{t('kcal.value', { kcal: formatNumber(kcal, { maximumFractionDigits: 0 }) })}</Text> : null}
        <Button title={title} busy={busy} disabled={disabled} onPress={onPress} style={styles.button} />
      </View>
      {other ? <Button title={other.title} variant="ghost" disabled={busy || disabled} onPress={other.onPress} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  total: { fontSize: 24, fontWeight: '700', flex: 1 },
  button: { flex: 1 },
});
