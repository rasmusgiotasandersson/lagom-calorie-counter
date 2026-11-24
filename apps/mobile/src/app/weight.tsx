import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LocalDay, WeightEntry } from '@scc/core';
import { newId, useData } from '../data';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { DayNav } from '../components/DayNav';
import { Field } from '../components/Field';
import { TrendChart } from '../components/TrendChart';
import { spacing, TOUCH, useTheme } from '../components/theme';
import { formatDate, formatDay, formatNumber } from '../i18n';
import { stepDay, localNoon } from '../features/days';
import { loadHome, type HomeData } from '../features/plan';
import { parseKg } from '../features/weight';

const fmt0 = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
const fmt1 = (n: number) => formatNumber(n, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default function WeightScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const insets = useSafeAreaInsets();
  const [home, setHome] = useState<HomeData | null>(null);
  const [text, setText] = useState('');
  const [touched, setTouched] = useState(false);
  const [earlier, setEarlier] = useState(false);
  const [day, setDay] = useState<LocalDay>('');
  const [morning, setMorning] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const load = useCallback(async () => {
    const h = await loadHome(data, Date.now());
    setHome(h);
    setDay((d) => (d === '' || d > h.today ? h.today : d));
  }, [data]);

  // Loaded once per focus, and again after adding or deleting a weigh-in.
  useFocusEffect(
    useCallback(() => {
      load().catch(() => undefined);
    }, [load]),
  );

  if (!home) return <ScrollView contentContainerStyle={{ padding: spacing.lg }} />;
  const today = home.today;
  const kg = parseKg(text);

  const add = async () => {
    setTouched(true);
    if (kg === undefined) return;
    setSaving(true);
    setSaveError(false);
    try {
      const now = Date.now();
      const forDay = earlier ? day : today;
      const entry: WeightEntry = { id: newId(), createdAt: now, updatedAt: now, measuredAt: forDay === today ? now : localNoon(forDay), day: forDay, morning, kg };
      await data.saveWeight(entry);
      setText('');
      setTouched(false);
      await load();
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  const remove = (w: WeightEntry) =>
    Alert.alert(t('weight.delete.title'), t('weight.delete.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          void data
            .deleteWeight(w.id)
            .then(load)
            .catch(() => undefined),
      },
    ]);

  const result = home.result;
  const cal = result.ready ? result.plan.calibration : undefined;
  const list = [...home.weights].reverse();

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }} keyboardShouldPersistTaps="handled">
      <Card style={{ gap: spacing.md }}>
        <Field label={t('weight.kg')} value={text} onChangeText={setText} keyboardType="decimal-pad" error={touched && kg === undefined ? t('weight.invalid') : undefined} />
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: c.muted }}>{t('weight.when')}</Text>
          <View style={styles.wrap}>
            <Chip label={t('weight.now')} selected={!earlier} onPress={() => setEarlier(false)} />
            <Chip label={t('weight.earlier')} selected={earlier} onPress={() => { setEarlier(true); if (day === today) setDay(stepDay(today, -1, today)); }} />
          </View>
          {earlier ? (
            <DayNav
              title={formatDay(day)}
              prevLabel={t('today.prevDay')}
              nextLabel={t('today.nextDay')}
              canPrev
              canNext={day < today}
              onPrev={() => setDay(stepDay(day, -1, today))}
              onNext={() => setDay(stepDay(day, 1, today))}
            />
          ) : null}
        </View>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 16 }}>{t('weight.morning')}</Text>
            <Text style={{ color: c.muted }}>{t('weight.morning.hint')}</Text>
          </View>
          <Switch accessibilityLabel={t('weight.morning')} value={morning} onValueChange={setMorning} trackColor={{ true: c.primary }} />
        </View>
        {saveError ? <Text style={{ color: c.danger }}>{t('weight.saveFailed')}</Text> : null}
        <Button title={t('weight.add')} busy={saving} onPress={() => void add()} />
      </Card>

      <Card style={{ gap: spacing.md }}>
        {home.weights.length === 0 ? (
          <Text style={{ color: c.muted }}>{t('weight.chart.empty')}</Text>
        ) : (
          <TrendChart weights={home.weights} trend={cal?.trend ?? []} today={today} label={t('weight.chart.label')} dotsLabel={t('weight.chart.dots')} lineLabel={t('weight.chart.line')} />
        )}
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={[styles.heading, { color: c.text }]}>{t('weight.know.title')}</Text>
        {cal ? (
          <>
            <Text style={{ color: c.text }}>
              {t('weight.know.maintenance', { kcal: fmt0(cal.maintenance), low: fmt0(cal.maintenance - 2 * cal.sd), high: fmt0(cal.maintenance + 2 * cal.sd) })}
            </Text>
            <Text style={{ color: c.muted }}>{t('weight.know.formula')}</Text>
            <Text style={{ color: c.muted }}>{t('weight.know.data', { percent: fmt0(cal.dataShare * 100) })}</Text>
          </>
        ) : (
          <>
            <Text style={{ color: c.muted }}>{t(!home.profile ? 'weight.know.needProfile' : 'weight.know.needWeight')}</Text>
            {!home.profile ? <Button title={t('plan.setup.profileButton')} variant="secondary" onPress={() => router.push('/profile')} /> : null}
          </>
        )}
        <Text style={{ color: c.muted }}>{t('weight.know.guidance')}</Text>
      </Card>

      <View style={{ gap: spacing.sm }}>
        <Text style={[styles.heading, { color: c.text }]}>{t('weight.list')}</Text>
        {list.length === 0 ? <Text style={{ color: c.muted }}>{t('weight.empty')}</Text> : null}
        {list.map((w) => (
          <View key={w.id} style={[styles.entry, { backgroundColor: c.card, borderColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: '700' }}>{t('weight.entry', { kg: fmt1(w.kg) })}</Text>
              <Text style={{ color: c.muted }}>
                {formatDay(w.day, { weekday: 'short', day: 'numeric', month: 'short' })} {formatDate(w.measuredAt, { timeStyle: 'short' })}
                {w.morning ? ` · ${t('weight.entry.morning')}` : ''}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('weight.delete')} onPress={() => remove(w)} style={styles.delete}>
              <Text style={{ color: c.danger, fontSize: 22 }}>×</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  heading: { fontSize: 18, fontWeight: '700' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  entry: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, paddingLeft: spacing.md, minHeight: 56 },
  delete: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
