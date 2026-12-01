import type { Dispatch, SetStateAction } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ActivityFields, Intensity } from '@scc/core';
import { newSession, type ProfileForm } from '../features/profile';
import { Button } from './Button';
import { Card } from './Card';
import { Chip } from './Chip';
import { Field } from './Field';
import { spacing, useTheme } from './theme';

const WORK = ['seated', 'standing', 'physical'] as const;
const INTENSITY: readonly Intensity[] = ['light', 'moderate', 'vigorous'];

interface Props {
  form: ProfileForm;
  /** Typed edits: the owner saves them when the field loses focus. */
  setForm: Dispatch<SetStateAction<ProfileForm>>;
  /** Discrete edits (chips, switches, add/remove): the owner saves them at once. */
  setFormNow: Dispatch<SetStateAction<ProfileForm>>;
  /** Called when a text field loses focus. */
  onCommit: () => void;
  newKey: () => string;
  error?: 'steps' | 'session';
  errorText?: string;
}

/** The structured activity fields: steps, work type and exercise sessions, editable by hand. */
export function ActivityEditor({ form, setForm, setFormNow, onCommit, newKey, errorText, error }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  const patchSession = (set: Dispatch<SetStateAction<ProfileForm>>, key: string, patch: Partial<ProfileForm['sessions'][number]>) =>
    set((f) => ({ ...f, sessions: f.sessions.map((s) => (s.key === key ? { ...s, ...patch } : s)) }));
  return (
    <View style={{ gap: spacing.md }}>
      <Field label={t('profile.steps')} value={form.steps} onChangeText={(steps) => setForm((f) => ({ ...f, steps }))} onBlur={onCommit} keyboardType="number-pad" error={error === 'steps' ? errorText : undefined} />
      <View style={{ gap: spacing.xs }}>
        <Text style={{ color: c.muted }}>{t('profile.work')}</Text>
        <View style={styles.wrap}>
          {WORK.map((w: ActivityFields['work']) => (
            <Chip key={w} label={t(`profile.work.${w}` as 'profile.work.seated')} selected={form.work === w} onPress={() => setFormNow((f) => ({ ...f, work: w }))} />
          ))}
        </View>
      </View>
      <Text style={{ color: c.muted }}>{t('profile.sessions')}</Text>
      {form.sessions.map((s) => (
        <Card key={s.key} style={{ backgroundColor: 'transparent' }}>
          <Field label={t('profile.session.label')} value={s.label} onChangeText={(label) => patchSession(setForm, s.key, { label })} onBlur={onCommit} />
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Field label={t('profile.session.minutes')} value={s.minutes} onChangeText={(minutes) => patchSession(setForm, s.key, { minutes })} onBlur={onCommit} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label={t('profile.session.times')} value={s.timesPerWeek} onChangeText={(timesPerWeek) => patchSession(setForm, s.key, { timesPerWeek })} onBlur={onCommit} keyboardType="number-pad" />
            </View>
          </View>
          <View style={styles.wrap}>
            {INTENSITY.map((i) => (
              <Chip key={i} label={t(`profile.session.${i}` as 'profile.session.light')} selected={s.intensity === i} onPress={() => patchSession(setFormNow, s.key, { intensity: i })} />
            ))}
          </View>
          <View style={styles.switchRow}>
            <Text style={{ color: c.text, flex: 1 }}>{t('profile.session.counted')}</Text>
            <Switch accessibilityLabel={t('profile.session.counted')} value={s.countedInSteps} onValueChange={(countedInSteps) => patchSession(setFormNow, s.key, { countedInSteps })} trackColor={{ true: c.primary }} />
          </View>
          {error === 'session' ? <Text style={{ color: c.danger }}>{errorText}</Text> : null}
          <Button title={t('profile.session.remove')} variant="ghost" onPress={() => setFormNow((f) => ({ ...f, sessions: f.sessions.filter((x) => x.key !== s.key) }))} />
        </Card>
      ))}
      <Button title={t('profile.session.add')} variant="secondary" onPress={() => setFormNow((f) => ({ ...f, sessions: [...f.sessions, newSession(newKey())] }))} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
});
