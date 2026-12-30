import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Meal } from '@scc/core';
import { mealTotals } from '../features/totals';
import type { PastMeals } from '../features/use-past-meals';
import { formatNumber } from '../i18n';
import { radius, spacing, TOUCH, useTheme } from './theme';

/**
 * Earlier meals that fit the words typed, each naming all it holds, since a tap logs all of it. They sit below the
 * words and their buttons and never change the text, so there is nothing to dismiss.
 */
export function PastMealRows({ meals, past, onPick }: { meals: readonly Meal[]; past: PastMeals; onPick: (meal: Meal) => void }) {
  const { t } = useTranslation();
  const c = useTheme();
  const kcal = (m: Meal) => t('meal.total', { kcal: formatNumber(mealTotals(m, past.lookup).kcal, { maximumFractionDigits: 0 }) });
  const amount = (i: Meal['items'][number]) =>
    `${i.label} ${formatNumber(i.grams, { maximumFractionDigits: 0 })} ${i.ref?.kind === 'food' && past.drinks.has(i.ref.foodId) ? 'ml' : 'g'}`;
  return (
    <View style={{ gap: spacing.sm }}>
      {meals.map((m) => (
        <Pressable
          key={m.id}
          accessibilityRole="button"
          onPress={() => onPick(m)}
          style={({ pressed }) => [{ minHeight: TOUCH, borderWidth: 1, borderRadius: radius, borderColor: c.border, backgroundColor: c.card, padding: spacing.md, gap: spacing.xs }, pressed && { opacity: 0.7 }]}
        >
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Text numberOfLines={1} style={{ flex: 1, color: c.text, fontSize: 16 }}>
              {m.title ?? m.text ?? m.items.map((i) => i.label).join(', ')}
            </Text>
            <Text style={{ color: c.text }}>{kcal(m)}</Text>
          </View>
          <Text style={{ color: c.muted }}>{m.items.map(amount).join(' · ')}</Text>
        </Pressable>
      ))}
    </View>
  );
}
