import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { nutrientRows, type NutrientRow, type NutrientRowGroupResult, type Resolved } from '@scc/core';
import { formatNumber } from '../i18n';
import { spacing, useTheme } from './theme';

/** The interface text of each row's name. Most are the week in review's names, so a name is worded once. */
const NAME = {
  ENERC_KCAL: 'nutrient.ENERC_KCAL',
  PROT: 'week.measure.protein',
  FAT: 'week.measure.fat',
  CHO: 'week.measure.carbs',
  SUGFR: 'week.measure.freeSugars',
  FIBT: 'week.measure.fibre',
  ALC: 'macro.alcohol',
  FASAT: 'week.measure.satFat',
  FAMS: 'week.measure.mufa',
  FAPU: 'week.measure.pufa',
  omega3: 'week.measure.omega3',
  CHORL: 'nutrient.CHORL',
  VITA: 'week.measure.vitA',
  VITD: 'week.measure.vitD',
  VITE: 'week.measure.vitE',
  THIA: 'week.measure.thiamin',
  RIBF: 'week.measure.riboflavin',
  NIAEQ: 'week.measure.niacin',
  VITB6: 'week.measure.vitB6',
  FOL: 'week.measure.folate',
  VITB12: 'week.measure.vitB12',
  VITC: 'week.measure.vitC',
  NACL: 'week.measure.salt',
  CA: 'week.measure.calcium',
  P: 'week.measure.phosphorus',
  K: 'week.measure.potassium',
  MG: 'week.measure.magnesium',
  FE: 'week.measure.iron',
  ZN: 'week.measure.zinc',
  ID: 'week.measure.iodine',
  SE: 'week.measure.selenium',
} as const;

const HEADING = { macro: 'week.group.energy', fat: 'week.group.fat', vitamin: 'week.group.vitamin', mineral: 'week.group.mineral' } as const;

/** Whole numbers from 10 up, a decimal from 1, two below: enough to tell 0.04 mg from 0.4 mg. */
const fmtAmount = (n: number) => formatNumber(n, { maximumFractionDigits: n >= 10 ? 0 : n >= 1 ? 1 : 2 });

/** The nutrient rows of a meal or an item, grouped, as amounts only. Unknown is a dash, a lower bound has a leading ≥. */
export function NutrientPanel({ groups }: { groups: readonly NutrientRowGroupResult[] }) {
  const { t } = useTranslation();
  const c = useTheme();

  const amount = (r: NutrientRow): string => {
    if (r.value === undefined) return '–';
    const n = r.unit === 'kcal' ? formatNumber(r.value, { maximumFractionDigits: 0 }) : fmtAmount(r.value);
    const unit = r.unit === 'kcal' ? 'kcal' : r.unit === 'g' ? t('week.unit.grams') : r.unit === 'mg' ? t('week.unit.mg') : t('week.unit.ug');
    return `${r.lowerBound ? '≥ ' : ''}${n} ${unit}`;
  };
  const partial = groups.some((g) => g.rows.some((r) => r.lowerBound || r.value === undefined));

  return (
    <View style={{ gap: spacing.xs }}>
      {groups.map(({ group, rows }) => (
        <View key={group}>
          {group === 'energy' ? null : <Text style={[styles.subheading, { color: c.muted }]}>{t(HEADING[group])}</Text>}
          {rows.map((r) => (
            <View key={r.key} style={[styles.row, { borderColor: c.border }]}>
              <Text style={{ color: c.text, flex: 1 }}>{t(NAME[r.key as keyof typeof NAME])}</Text>
              <Text style={{ color: r.value === undefined ? c.muted : c.text, fontWeight: '600' }}>{amount(r)}</Text>
            </View>
          ))}
        </View>
      ))}
      {partial ? <Text style={{ color: c.muted, marginTop: spacing.xs }}>{t('nutrients.lowerBound')}</Text> : null}
    </View>
  );
}

/** A collapsed-by-default toggle that expands to the panel for `resolved`; the rows follow it as it changes. */
export function NutrientSection({ resolved, title }: { resolved: Resolved; title: string }) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: spacing.xs }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={styles.toggle}>
        <Text style={{ color: c.primary }}>
          {open ? '▾ ' : '▸ '}
          {title}
        </Text>
      </Pressable>
      {open ? <NutrientPanel groups={nutrientRows(resolved)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  subheading: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth },
  toggle: { minHeight: 40, justifyContent: 'center' },
});
