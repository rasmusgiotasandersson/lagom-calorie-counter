import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { radius, spacing, TOUCH, useTheme } from '../../components/theme';
import { useData } from '../../data';
import { deleteEntry, loadEntries, type Entry } from '../../features/library';

const LABEL = { product: 'library.product', recipe: 'library.recipe', kept: 'library.saved' } as const;

/** Every product and recipe (#86): add one without logging it, change it or delete it. */
export default function Library() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const insets = useSafeAreaInsets();
  const [entries, setEntries] = useState<readonly Entry[] | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(() => {
    loadEntries(data).then(setEntries).catch(() => setEntries([]));
  }, [data]);
  useFocusEffect(load);

  const open = (e: Entry) => {
    if (e.kind !== 'kept') return router.push({ pathname: '/library/edit', params: { kind: e.kind, id: e.id } });
    // Several foods saved together have nothing of their own to change.
    Alert.alert(t('library.delete.title', { name: e.name }), t('library.delete.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('library.delete'), style: 'destructive', onPress: () => void deleteEntry(data, e).then(load).catch(() => undefined) },
    ]);
  };

  // Plain search: the person reads the rows.
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries?.filter((e) => words.every((w) => e.name.toLowerCase().includes(w)));

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: insets.bottom + spacing.xl }} keyboardShouldPersistTaps="handled">
      <Button title={t('library.add')} onPress={() => router.push({ pathname: '/review', params: { keep: '1' } })} />
      <Field label={t('library.search')} value={query} onChangeText={setQuery} />
      {shown && shown.length === 0 ? <Text style={{ color: c.muted }}>{t(words.length ? 'library.noMatch' : 'library.empty')}</Text> : null}
      {shown?.map((e) => (
        <Pressable
          key={`${e.kind}:${e.id}`}
          accessibilityRole="button"
          onPress={() => open(e)}
          style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderColor: c.border }, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{e.name}</Text>
          <Text style={{ color: c.muted }}>{t(LABEL[e.kind])}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ row: { minHeight: TOUCH, borderWidth: 1, borderRadius: radius, padding: spacing.md, gap: 2 } });
