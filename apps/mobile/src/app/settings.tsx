import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_MODEL } from '@scc/providers';
import { useData, useSecrets } from '../data';
import { Button } from '../components/Button';
import { radius, spacing, TOUCH, useTheme } from '../components/theme';
import { setLanguage, supportedLocales, type SourceKey } from '../i18n';

export default function Settings() {
  const { t, i18n } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const insets = useSafeAreaInsets();
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    secrets.getApiKey().then((k) => setHasKey(!!k)).catch(() => setHasKey(false));
  }, [secrets]);

  const chooseLanguage = useCallback(
    async (locale: string) => {
      await setLanguage(locale);
      await data.setSetting('locale', locale);
    },
    [data],
  );

  const updateKey = async (key: string | null) => {
    setBusy(true);
    try {
      await secrets.setApiKey(key);
      setHasKey(key !== null);
      setDraft('');
    } finally {
      setBusy(false);
    }
  };

  const card = [styles.card, { backgroundColor: c.card, borderColor: c.border }];

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }} keyboardShouldPersistTaps="handled">
      <View style={card}>
        <Text style={[styles.heading, { color: c.text }]}>{t('settings.language')}</Text>
        <View style={styles.row}>
          {supportedLocales.map((locale) => {
            const active = i18n.language === locale;
            return (
              <Pressable
                key={locale}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => void chooseLanguage(locale)}
                style={[styles.chip, { borderColor: c.primary }, active && { backgroundColor: c.primary }]}
              >
                <Text style={{ color: active ? c.onPrimary : c.primary, fontWeight: '600' }}>{t(`language.name.${locale}` as SourceKey)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={card}>
        <Text style={[styles.heading, { color: c.text }]}>{t('settings.apiKey.title')}</Text>
        {hasKey !== null ? <Text style={{ color: c.muted }}>{t(hasKey ? 'settings.apiKey.stored' : 'settings.apiKey.none')}</Text> : null}
        <TextInput
          value={draft}
          onChangeText={setDraft}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={t('settings.apiKey.placeholder')}
          placeholderTextColor={c.muted}
          style={[styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.inputBg }]}
        />
        <Button title={t('settings.apiKey.save')} busy={busy} disabled={draft.trim() === ''} onPress={() => void updateKey(draft.trim())} />
        {hasKey ? <Button title={t('settings.apiKey.remove')} variant="danger" disabled={busy} onPress={() => void updateKey(null)} /> : null}
        <Text style={{ color: c.muted }}>{t('settings.apiKey.explain')}</Text>
      </View>

      <View style={card}>
        <Text style={[styles.heading, { color: c.text }]}>{t('settings.model')}</Text>
        <Text style={{ color: c.text }}>{DEFAULT_MODEL.modelId}</Text>
      </View>

      <Text style={{ color: c.muted }}>{t('attribution.livsmedelsverket')}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius, padding: spacing.lg, gap: spacing.md },
  heading: { fontSize: 18, fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.sm },
  chip: { minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, fontSize: 16 },
});
