import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { parseDecimal } from '../features/number';
import { percentOf, QUICK_SHARES, shareFromPercent } from '../features/leftovers';
import { formatNumber } from '../i18n';
import { Chip } from './Chip';
import { radius, spacing, TOUCH, useTheme } from './theme';

const LABEL = { 0: 'leftovers.share.none', 0.25: 'leftovers.share.quarter', 0.5: 'leftovers.share.half', 0.75: 'leftovers.share.threeQuarters', 1: 'leftovers.share.all' } as const;

interface Props {
  share: number;
  onChange: (share: number) => void;
}

/** Eaten share of one item: quick buttons and a percent field. */
export function ShareControl({ share, onChange }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  const [text, setText] = useState(String(percentOf(share)));
  const [seen, setSeen] = useState(share);
  if (seen !== share) {
    // An outside change (a button, or the photo) rewrites the field; typing keeps what was typed.
    setSeen(share);
    const typed = shareFromPercent(parseDecimal(text));
    if (typed === undefined || percentOf(typed) !== percentOf(share)) setText(String(percentOf(share)));
  }
  return (
    <View style={styles.row}>
      {QUICK_SHARES.map((q) => (
        <Chip key={q} label={t(LABEL[q])} selected={Math.abs(share - q) < 0.005} onPress={() => onChange(q)} minWidth={44} />
      ))}
      <TextInput
        accessibilityLabel={t('leftovers.percent')}
        value={text}
        keyboardType="decimal-pad"
        selectTextOnFocus
        onChangeText={(v) => {
          setText(v);
          const s = shareFromPercent(parseDecimal(v));
          if (s !== undefined) onChange(s);
        }}
        style={[styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
      />
      <Text style={{ color: c.muted }}>{t('leftovers.percentSign')}</Text>
    </View>
  );
}

export const formatShareGrams = (grams: number) => formatNumber(grams, { maximumFractionDigits: 1, useGrouping: false });

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  input: { width: 64, minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.sm, fontSize: 16, textAlign: 'right' },
});
