import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_MODEL } from '@scc/providers';
import { router } from 'expo-router';
import { DEFAULT_DAY_PREFS, type DayPrefs, type Weekday } from '@scc/core';
import { BackupError, useData, useReopen, useSecrets } from '../data';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { radius, spacing, TOUCH, useTheme } from '../components/theme';
import { formatDate, formatDay, setLanguage, supportedLocales, type SourceKey } from '../i18n';
import { clockLabel, stepSwitch } from '../features/days';
import { loadCarbStyle, type CarbStyle } from '../features/carbs';
import { getLocales } from 'expo-localization';
import { shareExport } from '../features/share-export';
import { savePhotosToPhone, sharePhotos, type PhotosResult } from '../features/share-photos';
import { pickBackup, saveBackupToPhone, shareBackup } from '../features/share-backup';
import { FEEDBACK_URL } from '../features/feedback';
import { useToast } from '../components/Toast';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { versionLine } from '../features/app-version';

/** Fixed for the life of the process: a downloaded update only takes over at the next start. */
const running = versionLine({
  version: Constants.expoConfig?.version ?? '?',
  updatesEnabled: Updates.isEnabled,
  embedded: Updates.isEmbeddedLaunch,
  updateId: Updates.updateId,
  createdAt: Updates.createdAt,
});

/** 2026-11-22 is a Sunday, so day 22 + d is the weekday numbered d (0 = Sunday). */
const SUNDAY_BASE = '2026-11-22';
const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export default function Settings() {
  const { t, i18n } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const insets = useSafeAreaInsets();
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<DayPrefs>(DEFAULT_DAY_PREFS);
  const [carbs, setCarbs] = useState<CarbStyle | null>(null);
  const [exporting, setExporting] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [savingOnPhone, setSavingOnPhone] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [photosBusy, setPhotosBusy] = useState<'share' | 'save' | null>(null);
  const toast = useToast();
  const reopen = useReopen();

  useEffect(() => {
    secrets.getApiKey().then((k) => setHasKey(!!k)).catch(() => setHasKey(false));
  }, [secrets]);

  useEffect(() => {
    data.getSetting('dayPrefs').then((p) => p && setPrefs(p)).catch(() => undefined);
    loadCarbStyle(data, getLocales().map((l) => l.regionCode)).then(setCarbs).catch(() => undefined);
  }, [data]);

  const chooseCarbs = (style: CarbStyle) => {
    setCarbs(style);
    data.setSetting('carbs', style).catch(() => undefined);
  };

  const changePrefs = (next: DayPrefs) => {
    setPrefs(next);
    data.setSetting('dayPrefs', next).catch(() => undefined);
  };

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

  const saveOnPhone = async () => {
    setSavingOnPhone(true);
    try {
      if (await saveBackupToPhone(data)) toast({ message: t('settings.backup.saved') });
    } catch (e) {
      console.warn('Saving a backup failed:', e);
      toast({ message: t('settings.backup.failed') });
    } finally {
      setSavingOnPhone(false);
    }
  };

  const exportData = async () => {
    setExporting(true);
    try {
      await shareExport(data, t('settings.export.button'));
    } catch {
      toast({ message: t('settings.export.failed') });
    } finally {
      setExporting(false);
    }
  };

  const takePhotos = async (how: 'share' | 'save', run: () => Promise<PhotosResult>) => {
    setPhotosBusy(how);
    try {
      const r = await run();
      if (r === 'none') toast({ message: t('settings.photos.none') });
      else if (r === 'done' && how === 'save') toast({ message: t('settings.photos.saved') });
    } catch (e) {
      console.warn('Taking out the photos failed:', e);
      toast({ message: t('settings.photos.failed') });
    } finally {
      setPhotosBusy(null);
    }
  };

  const saveBackup = async () => {
    setBackingUp(true);
    try {
      await shareBackup(data, t('settings.backup.button'));
    } catch {
      toast({ message: t('settings.backup.failed') });
    } finally {
      setBackingUp(false);
    }
  };

  /** An unexpected failure keeps its technical reason on screen, the only place it can be read off a phone. */
  const restoreFailed = (step: 'read' | 'restore', e: unknown) => {
    console.warn(`Restore failed (${step}):`, e);
    Alert.alert(t('settings.restore.failed'), `${step}: ${e instanceof Error ? e.message : String(e)}`);
  };

  const replaceWith = async (image: Uint8Array) => {
    setRestoring(true);
    try {
      await data.restoreBackup(image);
      reopen(); // every screen starts over from the restored data
    } catch (e) {
      setRestoring(false);
      const problem = e instanceof BackupError ? e.problem : undefined;
      if (problem) return toast({ message: t(problem === 'newer' ? 'settings.restore.newer' : 'settings.restore.notBackup') });
      restoreFailed('restore', e);
    }
  };

  const restore = async () => {
    let image: Uint8Array | undefined;
    try {
      image = await pickBackup();
    } catch (e) {
      restoreFailed('read', e);
      return;
    }
    if (!image) return;
    const picked = image;
    Alert.alert(t('settings.restore.confirmTitle'), t('settings.restore.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('settings.restore.confirm'), style: 'destructive', onPress: () => void replaceWith(picked) },
    ]);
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
        <Text style={[styles.heading, { color: c.text }]}>{t('settings.day.title')}</Text>
        <Text style={{ color: c.muted }}>{t('settings.day.switch')}</Text>
        <View style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('settings.day.earlier')} disabled={prefs.switchMinutes <= 0} onPress={() => changePrefs({ ...prefs, switchMinutes: stepSwitch(prefs.switchMinutes, -1) })} style={[styles.step, { borderColor: c.primary }, prefs.switchMinutes <= 0 && { opacity: 0.4 }]}>
            <Text style={{ color: c.primary, fontSize: 22, fontWeight: '700' }}>−</Text>
          </Pressable>
          <Text style={{ color: c.text, fontSize: 24, fontWeight: '700', minWidth: 80, textAlign: 'center' }}>{clockLabel(prefs.switchMinutes)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('settings.day.later')} disabled={prefs.switchMinutes >= 720} onPress={() => changePrefs({ ...prefs, switchMinutes: stepSwitch(prefs.switchMinutes, 1) })} style={[styles.step, { borderColor: c.primary }, prefs.switchMinutes >= 720 && { opacity: 0.4 }]}>
            <Text style={{ color: c.primary, fontSize: 22, fontWeight: '700' }}>+</Text>
          </Pressable>
        </View>
        <Text style={{ color: c.muted }}>{t('settings.day.hint')}</Text>
        <Text style={{ color: c.muted }}>{t('settings.week.start')}</Text>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {WEEKDAYS.map((d) => (
            <Chip key={d} label={formatDay(SUNDAY_BASE.replace(/\d+$/, String(22 + d)), { weekday: 'short' })} accessibilityLabel={formatDay(SUNDAY_BASE.replace(/\d+$/, String(22 + d)), { weekday: 'long' })} selected={prefs.weekStart === d} onPress={() => changePrefs({ ...prefs, weekStart: d })} />
          ))}
        </View>
        <Text style={{ color: c.muted }}>{t('settings.week.hint')}</Text>
        <Text style={[styles.heading, { color: c.text }]}>{t('settings.carbs.title')}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          {(['available', 'total'] as const).map((style) => (
            <Chip key={style} label={t(style === 'total' ? 'settings.carbs.total' : 'settings.carbs.available')} selected={carbs === style} onPress={() => chooseCarbs(style)} />
          ))}
        </View>
        <Text style={{ color: c.muted }}>{t('settings.carbs.hint')}</Text>
      </View>

      <View style={card}>
        <Button title={t('settings.profile')} variant="secondary" onPress={() => router.push('/profile')} />
        <Button title={t('settings.weight')} variant="secondary" onPress={() => router.push('/weight')} />
        {FEEDBACK_URL ? <Button title={t('feedback.title')} variant="secondary" onPress={() => router.push('/feedback')} /> : null}
      </View>

      <View style={card}>
        <Text style={[styles.heading, { color: c.text }]}>{t('settings.export.title')}</Text>
        <Button title={t('settings.export.button')} variant="secondary" busy={exporting} onPress={() => void exportData()} />
        <Text style={{ color: c.muted }}>{t('settings.export.explain')}</Text>
        <Button title={t('settings.backup.button')} variant="secondary" busy={backingUp} disabled={restoring} onPress={() => void saveBackup()} />
        <Button title={t('settings.backup.save')} variant="secondary" busy={savingOnPhone} disabled={restoring} onPress={() => void saveOnPhone()} />
        <Button title={t('settings.restore.button')} variant="secondary" busy={restoring} disabled={backingUp} onPress={() => void restore()} />
        <Text style={{ color: c.muted }}>{t('settings.backup.explain')}</Text>
      </View>

      <View style={card}>
        <Text style={[styles.heading, { color: c.text }]}>{t('settings.photos.title')}</Text>
        <Button title={t('settings.photos.share')} variant="secondary" busy={photosBusy === 'share'} disabled={photosBusy !== null} onPress={() => void takePhotos('share', () => sharePhotos(t('settings.photos.share')))} />
        <Button title={t('settings.photos.save')} variant="secondary" busy={photosBusy === 'save'} disabled={photosBusy !== null} onPress={() => void takePhotos('save', savePhotosToPhone)} />
        <Text style={{ color: c.muted }}>{t('settings.photos.explain')}</Text>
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
          placeholderTextColor={c.placeholder}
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
      <Text style={{ color: c.muted }}>
        {running.kind === 'update'
          ? t('settings.version.update', { version: running.version, id: running.id, date: running.createdAt ? formatDate(running.createdAt, { dateStyle: 'medium', timeStyle: 'short' }) : '' })
          : t(running.kind === 'dev' ? 'settings.version.dev' : 'settings.version.installed', { version: running.version })}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius, padding: spacing.lg, gap: spacing.md },
  heading: { fontSize: 18, fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  chip: { minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  step: { width: TOUCH, height: TOUCH, borderWidth: 1, borderRadius: radius, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: TOUCH, borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, fontSize: 16 },
});
