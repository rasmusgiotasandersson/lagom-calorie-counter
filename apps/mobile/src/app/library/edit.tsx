import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useData } from '../../data';
import { NameDialog } from '../../components/NameDialog';
import { ProductForm } from '../../components/ProductForm';
import { RecipeForm } from '../../components/RecipeForm';
import { spacing, useTheme } from '../../components/theme';
import { deleteEntry, loadEntries, nameTaken, versionsOf, type Entry, type Past } from '../../features/library';

/** One product or recipe of the library, to change or delete. */
export default function EditEntry() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  const [entry, setEntry] = useState<Entry | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState<readonly Entry[]>([]);
  /** A variant being named, and how to store it. */
  const [naming, setNaming] = useState<{ initial: string; write: (name: string) => Promise<void> } | null>(null);

  useEffect(() => {
    let stale = false;
    loadEntries(data)
      .then((found) => {
        if (stale) return;
        setAll(found);
        setEntry(found.find((e) => e.kind === kind && e.id === id) ?? null);
      })
      .catch(() => !stale && setEntry(null));
    return () => {
      stale = true;
    };
  }, [data, kind, id]);

  if (entry === undefined) return <ActivityIndicator style={{ flex: 1 }} color={c.primary} />;
  if (entry === null) return <Text style={{ color: c.muted, padding: spacing.xl }}>{t('library.gone')}</Text>;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setFailed(false);
    try {
      await fn();
      router.back();
    } catch (e) {
      console.warn('Changing the library failed:', e);
      setFailed(true);
      setBusy(false);
    }
  };

  /** `contents`: whether what it holds changed, and so what past meals would count. A new name alone asks nothing. */
  const save = async (contents: boolean, write: (past?: Past) => Promise<void>) => {
    const { live, older } = await versionsOf(data, entry);
    const used = contents ? await data.mealsUsing([...live, ...older]) : 0;
    if (used === 0) return run(() => write());
    Alert.alert(t('library.past.title'), t('library.past.body', { n: used }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('library.past.keep'), onPress: () => void run(() => write('keep')) },
      { text: t('library.past.recount'), onPress: () => void run(() => write('recount')) },
    ]);
  };

  const remove = () =>
    Alert.alert(t('library.delete.title', { name: entry.name }), t('library.delete.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('library.delete'), style: 'destructive', onPress: () => void run(() => deleteEntry(data, entry)) },
    ]);

  const variant = (initial: string, write: (name: string) => Promise<void>) => setNaming({ initial, write });
  const common = { busy, error: failed ? t('meal.saveFailed') : undefined, onDelete: remove, variant };
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl * 2 }} keyboardShouldPersistTaps="handled">
      {entry.kind === 'product' ? <ProductForm product={entry.product} save={save} {...common} /> : null}
      {entry.kind === 'recipe' ? <RecipeForm recipe={entry.recipe} save={save} {...common} /> : null}
      {naming ? (
        <NameDialog
          initial={naming.initial}
          taken={(n) => nameTaken(all, n)}
          onDone={(name) => {
            setNaming(null);
            if (name) void run(() => naming.write(name));
          }}
        />
      ) : null}
    </ScrollView>
  );
}
