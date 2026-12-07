import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { findFoods, pickText, productName, type Food, type FoodDatabase, type FoodMatch, type Product } from '@scc/core';
import { useData } from '../data';
import { currentLocale, formatNumber } from '../i18n';
import { matchingProducts } from '../features/products';
import { productSource } from '../features/use-products';
import { Button } from './Button';
import { radius, spacing, TOUCH, useTheme } from './theme';

interface Props {
  visible: boolean;
  initialQuery: string;
  foods: FoodDatabase;
  onPick: (food: Food) => void;
  /** A product chosen from the user's own or Open Food Facts. */
  onPickProduct: (product: Product) => void;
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

/** Results shown from Open Food Facts at most. */
const MAX_ONLINE = 10;
/** Typing must pause this long before the online search is asked: each keystroke would be a request. */
const ONLINE_DELAY_MS = 500;

function PickerBody({ initialQuery, foods, onPick, onPickProduct, onClose }: Omit<Props, 'visible'>) {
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

  const data = useData();
  const [own, setOwn] = useState<readonly Product[]>([]);
  const [online, setOnline] = useState<{ query: string; results: readonly Product[]; failed: boolean } | null>(null);

  useEffect(() => {
    let stale = false;
    data.products().then((p) => !stale && setOwn(p)).catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [data]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let stale = false;
    const timer = setTimeout(() => {
      productSource
        .search({ product: q }, currentLocale())
        .then((r) => !stale && setOnline({ query: q, results: r, failed: false }))
        .catch(() => !stale && setOnline({ query: q, results: [], failed: true }));
    }, ONLINE_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query]);

  const q = query.trim();
  const mine = matchingProducts(own, q);
  const asked = online !== null && online.query === q;
  const mineIds = new Set(mine.map((p) => p.id));
  const fromOnline = asked ? online.results.filter((p) => !mineIds.has(p.id)).slice(0, MAX_ONLINE) : [];
  const loading = q.length >= 2 && !asked;
  const productRows = [...mine, ...fromOnline];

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
            ListEmptyComponent={searched && productRows.length === 0 ? <Text style={{ color: c.muted }}>{t('picker.empty')}</Text> : undefined}
            ListFooterComponent={
              q.length >= 2 ? (
                <View style={{ gap: spacing.sm, marginTop: results.length > 0 ? spacing.md : 0 }}>
                  <View style={styles.sectionHead}>
                    <Text style={[styles.section, { color: c.text }]}>{t('picker.products')}</Text>
                    {loading ? <ActivityIndicator color={c.primary} /> : null}
                  </View>
                  {productRows.map((p) => (
                    <Pressable
                      key={p.id}
                      accessibilityRole="button"
                      onPress={() => onPickProduct(p)}
                      style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderColor: c.border }, pressed && { opacity: 0.7 }]}
                    >
                      <Text style={[styles.name, { color: c.text }]}>{productName(p)}</Text>
                      <Text style={{ color: c.muted }}>
                        {p.per100g.ENERC_KCAL === undefined ? t('picker.noKcal') : t('product.option', { kcal: formatNumber(p.per100g.ENERC_KCAL, { maximumFractionDigits: 0 }), unit: p.basis })}
                      </Text>
                    </Pressable>
                  ))}
                  {asked && online.failed ? <Text style={{ color: c.muted }}>{t('picker.products.offline')}</Text> : null}
                </View>
              ) : undefined
            }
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
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  section: { fontSize: 16, fontWeight: '700' },
});
