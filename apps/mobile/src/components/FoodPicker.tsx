import { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { findFoods, pickText, type Food, type FoodDatabase, type FoodMatch } from '@scc/core';
import { currentLocale, formatNumber } from '../i18n';
import { Button } from './Button';
import { radius, spacing, TOUCH, useTheme } from './theme';

interface Props {
  visible: boolean;
  initialQuery: string;
  foods: FoodDatabase;
  onPick: (food: Food) => void;
  onClose: () => void;
}

export function FoodPicker({ visible, ...rest }: Props) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={rest.onClose}>
      {/* Mounted only while open, so the query and results start fresh each time. */}
      {visible ? <PickerBody {...rest} /> : null}
    </Modal>
  );
}

function PickerBody({ initialQuery, foods, onPick, onClose }: Omit<Props, 'visible'>) {
  const { t } = useTranslation();
  const c = useTheme();
  const [query, setQuery] = useState(initialQuery);
  const [found, setFound] = useState<{ query: string; results: readonly FoodMatch[] } | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    let stale = false;
    const timer = setTimeout(() => {
      findFoods(foods, q, currentLocale(), 15, true)
        .then((r) => {
          if (!stale) setFound({ query: q, results: r });
        })
        .catch(() => {
          if (!stale) setFound({ query: q, results: [] });
        });
    }, 200);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, foods]);

  const results = found && found.query === query.trim() ? found.results : [];
  const searched = found !== null && found.query === query.trim();

  return (
    <>
      <SafeAreaView style={[styles.root, { backgroundColor: c.bg }]}>
        <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: c.text }]}>{t('picker.title')}</Text>
            <Button title={t('common.cancel')} variant="ghost" onPress={onClose} />
          </View>
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder={t('picker.search')}
            placeholderTextColor={c.muted}
            style={[styles.input, { color: c.text, backgroundColor: c.card, borderColor: c.border }]}
            returnKeyType="search"
          />
          <FlatList
            data={results}
            keyExtractor={(m) => m.food.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
            ListEmptyComponent={searched ? <Text style={{ color: c.muted }}>{t('picker.empty')}</Text> : undefined}
            renderItem={({ item: m }) => {
              const kcal = m.food.per100g.ENERC_KCAL;
              return (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onPick(m.food)}
                  style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderColor: c.border }, pressed && { opacity: 0.7 }]}
                >
                  <Text style={[styles.name, { color: c.text }]}>{pickText(m.food.names, currentLocale()) ?? m.food.id}</Text>
                  <Text style={{ color: c.muted }}>
                    {kcal === undefined ? t('picker.noKcal') : t('picker.per100g', { kcal: formatNumber(kcal, { maximumFractionDigits: 0 }) })}
                  </Text>
                </Pressable>
              );
            }}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: spacing.lg, paddingRight: spacing.sm },
  title: { fontSize: 20, fontWeight: '700' },
  input: { minHeight: TOUCH, marginHorizontal: spacing.lg, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, fontSize: 16 },
  row: { minHeight: TOUCH, borderWidth: 1, borderRadius: radius, padding: spacing.md, gap: 2 },
  name: { fontSize: 16, fontWeight: '600' },
});
