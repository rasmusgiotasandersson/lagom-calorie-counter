import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { findFoods, pickText, productName, type Food, type FoodDatabase, type FoodMatch, type Product, AUTO_MATCH_THRESHOLD } from '@scc/core';
import { useData } from '../data';
import { currentLocale, formatNumber } from '../i18n';
import { matchingProducts } from '../features/products';
import { findByBarcode } from '../features/scan';
import { productSource } from '../features/use-products';
import { BarcodeScanner } from './BarcodeScanner';
import { Button } from './Button';
import { radius, spacing, TOUCH, useTheme } from './theme';

interface Props {
  visible: boolean;
  initialQuery: string;
  foods: FoodDatabase;
  onPick: (food: Food) => void;
  /** A product chosen from the user's own or Open Food Facts. */
  onPickProduct: (product: Product) => void;
  /** Photograph a package and read it, with the name to give the product if the label has none. */
  readPackage: (nameHint: string) => Promise<Product | undefined>;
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

function PickerBody({ initialQuery, foods, onPick, onPickProduct, readPackage, onClose }: Omit<Props, 'visible'>) {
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

  const [scanning, setScanning] = useState(false);
  const [looking, setLooking] = useState(false);
  const [offline, setOffline] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const [reading, setReading] = useState(false);

  const photograph = async () => {
    setReading(true);
    try {
      const product = await readPackage(query);
      if (product) onPickProduct(product);
    } finally {
      setReading(false);
    }
  };

  const lookUp = async (barcode: string) => {
    setOffline(null);
    setLooking(true);
    try {
      const mineNow = await data.products().catch(() => own);
      const r = await findByBarcode(barcode, mineNow, productSource, currentLocale());
      if (r.status === 'found') onPickProduct(r.product);
      else if (r.status === 'offline') setOffline(barcode);
      else {
        const scanAgain = () => setAgain((n) => n + 1);
        Alert.alert(
          t('picker.scan.unknown.title'),
          t('picker.scan.unknown.body'),
          [
            {
              text: t('picker.photo'),
              onPress: () => {
                setScanning(false);
                void photograph();
              },
            },
            { text: t('common.cancel'), style: 'cancel', onPress: scanAgain },
          ],
          { onDismiss: scanAgain },
        );
      }
    } finally {
      setLooking(false);
    }
  };

  const q = query.trim();
  const mine = matchingProducts(own, q);
  const asked = online !== null && online.query === q;
  const mineIds = new Set(mine.map((p) => p.id));
  const fromOnline = asked ? online.results.filter((p) => !mineIds.has(p.id)).slice(0, MAX_ONLINE) : [];
  const loading = q.length >= 2 && !asked;
  const productRows = [...mine, ...fromOnline];

  const results = found && found.query === query.trim() ? found.results : [];
  const searched = found !== null && found.query === query.trim();

  // With no database food that is clearly it (a restaurant's or a brand's item), the products would sit unseen under
  // a screenful of loose matches, so they come first.
  const productsFirst = searched && !((results[0]?.score ?? 0) >= AUTO_MATCH_THRESHOLD);
  const productSection =
              q.length >= 2 ? (
                <View style={{ gap: spacing.sm, [productsFirst ? 'marginBottom' : 'marginTop']: results.length > 0 ? spacing.md : 0 }}>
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
              ) : undefined;

  if (scanning) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: c.bg }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: c.text }]}>{t('scan.title')}</Text>
          <Button title={t('common.cancel')} variant="ghost" onPress={() => setScanning(false)} />
        </View>
        <BarcodeScanner paused={looking || !!offline} again={again} onBarcode={(barcode) => void lookUp(barcode)}>
          {looking ? (
            <>
              <ActivityIndicator color={c.primary} />
              <Text style={{ color: c.text }}>{t('scan.looking')}</Text>
            </>
          ) : offline ? (
            <>
              <Text style={{ color: c.text, textAlign: 'center' }}>{t('scan.offline')}</Text>
              <Button title={t('scan.tryAgain')} onPress={() => void lookUp(offline)} />
              <Button title={t('picker.photo')} variant="secondary" onPress={() => { setScanning(false); void photograph(); }} />
            </>
          ) : (
            <Text style={{ color: c.text, textAlign: 'center' }}>{t('scan.hint')}</Text>
          )}
        </BarcodeScanner>
      </SafeAreaView>
    );
  }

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
            placeholderTextColor={c.placeholder}
            style={[styles.input, { color: c.text, backgroundColor: c.card, borderColor: c.border }]}
            returnKeyType="search"
          />
          <View style={styles.actions}>
            <Button title={t('picker.scan')} variant="secondary" disabled={reading} onPress={() => setScanning(true)} style={styles.action} />
            <Button title={t('picker.photo')} variant="secondary" busy={reading} onPress={() => void photograph()} style={styles.action} />
          </View>
          <FlatList
            data={results}
            keyExtractor={(m) => m.food.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
            ListEmptyComponent={searched && productRows.length === 0 ? <Text style={{ color: c.muted }}>{t('picker.empty')}</Text> : undefined}
            ListHeaderComponent={productsFirst ? productSection : undefined}
            ListFooterComponent={productsFirst ? undefined : productSection}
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
  actions: { flexDirection: 'row', gap: spacing.sm, marginHorizontal: spacing.lg, marginTop: spacing.sm },
  action: { flex: 1 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  section: { fontSize: 16, fontWeight: '700' },
});
