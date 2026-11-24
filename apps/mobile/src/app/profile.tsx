import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GOAL_RATES, allowedRates, type FormulaSex } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { useData, useSecrets, type UsageEntry } from '../data';
import { ActivityEditor } from '../components/ActivityEditor';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { Field } from '../components/Field';
import { spacing, useTheme } from '../components/theme';
import { currentLocale, formatNumber } from '../i18n';
import { classifyError, NoApiKeyError, type SuggestErrorKind } from '../features/errors';
import { applyActivity, emptyForm, formFromProfile, parseProfile, type ProfileError, type ProfileForm } from '../features/profile';

const SEX: readonly FormulaSex[] = ['male', 'female', 'unspecified'];

export default function ProfileScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const secrets = useSecrets();
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState<ProfileForm>(emptyForm);
  const [formError, setFormError] = useState<ProfileError | null>(null);
  const [saved, setSaved] = useState<'ok' | 'failed' | null>(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<SuggestErrorKind | null>(null);
  const [goalRate, setGoalRate] = useState<number | undefined>(undefined);
  const [kg, setKg] = useState<number | undefined>(undefined);
  const [hasProfile, setHasProfile] = useState(false);
  const [birthYear, setBirthYear] = useState<number | undefined>(undefined);
  const [heightCm, setHeightCm] = useState<number | undefined>(undefined);
  const counter = useRef(0);
  const newKey = useCallback(() => `s${counter.current++}`, []);
  const year = new Date().getFullYear();

  // Loaded once per focus.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const [profile, rate, weights] = await Promise.all([data.getSetting('profile'), data.getSetting('goalRate'), data.weights()]);
        if (cancelled) return;
        if (profile) {
          setForm(formFromProfile(profile, newKey));
          setHasProfile(true);
          setBirthYear(profile.birthYear);
          setHeightCm(profile.heightCm);
        }
        setGoalRate(rate);
        setKg(weights.at(-1)?.kg);
      })().catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, [data, newKey]),
  );

  const save = async () => {
    setSaved(null);
    const r = parseProfile(form, year);
    if (!r.ok) return setFormError(r.error);
    setFormError(null);
    try {
      await data.setSetting('profile', r.profile);
      setHasProfile(true);
      setBirthYear(r.profile.birthYear);
      setHeightCm(r.profile.heightCm);
      setSaved('ok');
    } catch {
      setSaved('failed');
    }
  };

  const read = async () => {
    setReading(true);
    setReadError(null);
    try {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const result = await model.readActivity({ text: form.activityText.trim(), locale: currentLocale() });
      const entry: UsageEntry = { purpose: 'activity', modelId: result.modelId, usage: result.usage, at: Date.now(), mode: 'byok' };
      data.logUsage([entry]).catch(() => undefined);
      setForm((f) => applyActivity(f, result.activity, newKey));
    } catch (e) {
      setReadError(classifyError(e));
    } finally {
      setReading(false);
    }
  };

  const chooseGoal = async (rate: number) => {
    setGoalRate(rate);
    try {
      await data.setSetting('goalRate', rate);
    } catch {
      setSaved('failed');
    }
  };

  const rates = hasProfile && kg !== undefined && birthYear !== undefined && heightCm !== undefined ? allowedRates({ birthYear, heightCm }, kg, year) : undefined;
  const rateLabel = (r: number) => (r < 0 ? t('goal.lose', { kg: formatNumber(-r) }) : r > 0 ? t('goal.gain', { kg: formatNumber(r) }) : t('goal.maintain'));
  const errorText: Record<ProfileError, string> = {
    birthYear: t('profile.error.birthYear', { year: String(year) }),
    height: t('profile.error.height'),
    steps: t('profile.error.steps'),
    session: t('profile.error.session'),
  };

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: c.muted }}>{t('profile.intro')}</Text>

      <Card style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: c.muted }}>{t('profile.sex')}</Text>
          <View style={styles.wrap}>
            {SEX.map((s) => (
              <Chip key={s} label={t(`profile.sex.${s}` as 'profile.sex.male')} selected={form.sex === s} onPress={() => setForm((f) => ({ ...f, sex: s }))} />
            ))}
          </View>
          <Text style={{ color: c.muted }}>{t('profile.sex.note')}</Text>
        </View>
        <Field label={t('profile.birthYear')} value={form.birthYear} onChangeText={(birthYear) => setForm((f) => ({ ...f, birthYear }))} keyboardType="number-pad" maxLength={4} error={formError === 'birthYear' ? errorText.birthYear : undefined} />
        <Field label={t('profile.height')} value={form.heightCm} onChangeText={(heightCm) => setForm((f) => ({ ...f, heightCm }))} keyboardType="decimal-pad" error={formError === 'height' ? errorText.height : undefined} />
      </Card>

      <Card style={{ gap: spacing.md }}>
        <Text style={[styles.heading, { color: c.text }]}>{t('profile.activity.title')}</Text>
        <Text style={{ color: c.muted }}>{t('profile.activity.hint')}</Text>
        <Field label={t('profile.activity.title')} value={form.activityText} onChangeText={(activityText) => setForm((f) => ({ ...f, activityText }))} multiline placeholder={t('profile.activity.placeholder')} />
        {readError ? <Text style={{ color: c.danger }}>{t(`error.${readError}` as 'error.network')}</Text> : null}
        <Button title={t('profile.read')} variant="secondary" busy={reading} disabled={form.activityText.trim() === ''} onPress={() => void read()} />
        <ActivityEditor form={form} setForm={setForm} newKey={newKey} error={formError === 'steps' || formError === 'session' ? formError : undefined} errorText={formError ? errorText[formError] : undefined} />
      </Card>

      {saved === 'ok' ? <Text style={{ color: c.muted }}>{t('profile.saved')}</Text> : null}
      {saved === 'failed' ? <Text style={{ color: c.danger }}>{t('profile.saveFailed')}</Text> : null}
      <Button title={t('profile.save')} onPress={() => void save()} />

      {rates ? (
        <Card style={{ gap: spacing.md }}>
          <Text style={[styles.heading, { color: c.text }]}>{t('goal.title')}</Text>
          <Text style={{ color: c.muted }}>{t('goal.intro')}</Text>
          <View style={styles.wrap}>
            {rates.map((r) => (
              <Chip key={r} label={rateLabel(r)} selected={goalRate === r} onPress={() => void chooseGoal(r)} />
            ))}
          </View>
          {rates.length < GOAL_RATES.length ? <Text style={{ color: c.muted }}>{t('goal.limited')}</Text> : null}
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  heading: { fontSize: 18, fontWeight: '700' },
});
