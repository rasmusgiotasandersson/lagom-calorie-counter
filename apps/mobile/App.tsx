import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formatNumber, setLanguage, supportedLocales } from './src/i18n';
import type { SourceKey } from './src/i18n';

const SAMPLE_KCAL = 1250.4;

export default function App() {
  const { t, i18n } = useTranslation();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('app.title')}</Text>
      <Text style={styles.total}>{t('meal.total', { kcal: formatNumber(SAMPLE_KCAL, { maximumFractionDigits: 0 }) })}</Text>
      <Text style={styles.label}>{t('settings.language')}</Text>
      <View style={styles.row}>
        {supportedLocales.map((locale) => (
          <Pressable
            key={locale}
            onPress={() => void setLanguage(locale)}
            style={[styles.chip, i18n.language === locale && styles.chipActive]}
          >
            <Text>{t(`language.name.${locale}` as SourceKey)}</Text>
          </Pressable>
        ))}
      </View>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 12 },
  title: { fontSize: 24, fontWeight: '600' },
  total: { fontSize: 32 },
  label: { marginTop: 24, color: '#666' },
  row: { flexDirection: 'row', gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: '#ccc' },
  chipActive: { backgroundColor: '#dfe', borderColor: '#3a6' },
});
