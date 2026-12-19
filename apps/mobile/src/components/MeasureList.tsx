import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { MeasureResult, ReviewMeasure } from '@scc/core';
import { formatNumber } from '../i18n';
import { spacing, useTheme } from './theme';

const fmt0 = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
/** Grams get a decimal when small (salt, 5.8 g), none when large (fibre, 25 g). */
const fmtAmount = (n: number) => formatNumber(n, { maximumFractionDigits: n < 10 ? 1 : 0 });
/** Vitamins and minerals in mg or µg: whole numbers from 100 up, otherwise two significant digits (0.65, 1.2, 12). */
const fmtSmall = (n: number) => formatNumber(n, n >= 100 ? { maximumFractionDigits: 0 } : { maximumSignificantDigits: 2 });

const GROUPS = ['energy', 'fat', 'vitamin', 'mineral'] as const;

/** A measure of the week so far may be provisional: short of the level, but on a day that may still be missing food. */
export type ListedMeasure = MeasureResult & { readonly provisional?: boolean };

/**
 * The nutrients of a week against their recommendations, grouped: value, range, status, and for an excess the foods it
 * mostly came from. Shared by the week in review and the week so far, so wording and references live in one place.
 * Ends with the supplements note and the list of nutrients left out for lack of data.
 */
export function MeasureList({ measures, unknown }: { measures: readonly ListedMeasure[]; unknown: readonly ReviewMeasure[] }) {
  const { t } = useTranslation();
  const c = useTheme();

  const unitKey = { 'E%': 'week.unit.percent', g: 'week.unit.grams', mg: 'week.unit.mg', µg: 'week.unit.ug' } as const;
  const rangeText = (m: MeasureResult): string => {
    const unit = t(unitKey[m.unit]);
    const fmt = m.unit === 'E%' ? fmt0 : m.unit === 'g' ? fmtAmount : fmtSmall;
    if (m.ar !== undefined) {
      if (m.status === 'high' && m.high !== undefined) return t('week.range.limit', { high: fmt(m.high), unit });
      return t('week.range.recommended', { low: fmt(m.low ?? 0), unit });
    }
    if (m.low !== undefined && m.high !== undefined) return t('week.range.between', { low: fmt(m.low), high: fmt(m.high), unit });
    if (m.low !== undefined) return t('week.range.atLeast', { low: fmt(m.low), unit });
    return t(m.unit === 'E%' ? 'week.range.under' : 'week.range.atMost', { high: fmt(m.high ?? 0), unit });
  };
  const valueText = (m: MeasureResult) => {
    if (m.unit === 'E%') return t('week.value.energy', { value: fmt0(m.value) });
    if (m.unit === 'g') return t('week.value.grams', { value: fmtAmount(m.value) });
    return t(m.unit === 'mg' ? 'week.value.mg' : 'week.value.ug', { value: fmtSmall(m.value) });
  };
  const statusText = (m: ListedMeasure) => {
    if (m.provisional) return t('week.status.soFar');
    if (m.ar === undefined) return t(`week.status.${m.status === 'under' ? 'low' : m.status}` as const);
    return t({ low: 'week.status.tooLittle', under: 'week.status.under', ok: 'week.status.enough', high: 'week.status.tooMuch' }[m.status] as 'week.status.under');
  };
  const statusColor = (m: ListedMeasure) => (m.provisional || m.status === 'ok' ? c.muted : m.status === 'under' ? c.text : c.warn);
  const grouped = GROUPS.map((g) => ({ group: g, measures: measures.filter((m) => m.group === g) })).filter((g) => g.measures.length > 0);
  const hasMicro = grouped.some((g) => g.group === 'vitamin' || g.group === 'mineral');
  // A plain comma list: Hermes does not reliably have Intl.ListFormat.
  const unknownNames = unknown.map((id) => t(`week.measure.${id}` as const)).join(', ');

  return (
    <>
      {grouped.map(({ group, measures: inGroup }) => (
        <View key={group}>
          <Text style={[styles.subheading, { color: c.muted }]}>{t(`week.group.${group}` as const)}</Text>
          {inGroup.map((m) => (
            <View key={m.id} style={[styles.measure, { borderColor: c.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: '600' }}>{t(`week.measure.${m.id}` as const)}</Text>
                <Text style={{ color: c.text }}>{valueText(m)}</Text>
                <Text style={{ color: c.muted }}>{rangeText(m)}</Text>
                {m.status === 'high' && m.sources.length > 0 ? (
                  <Text style={{ color: c.muted }}>{t('week.nutrients.mostlyFrom', { foods: m.sources.map((s) => s.name).join(', ') })}</Text>
                ) : null}
              </View>
              <Text style={{ color: statusColor(m), fontWeight: '600' }}>{statusText(m)}</Text>
            </View>
          ))}
        </View>
      ))}
      {hasMicro ? <Text style={{ color: c.muted }}>{t('week.nutrients.supplements')}</Text> : null}
      {unknown.length > 0 ? <Text style={{ color: c.muted }}>{t('week.nutrients.unknown', { names: unknownNames })}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  subheading: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', marginTop: spacing.sm },
  measure: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
});
