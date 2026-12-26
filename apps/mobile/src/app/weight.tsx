import { useCallback, useEffect, useRef, useState, type ComponentProps, type Ref } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, fitTrend, questionableWeighIn, trendStart, weekOf, type LocalDay, type WeightEntry } from '@scc/core';
import { newId, useData } from '../data';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { useToast } from '../components/Toast';
import { Chip } from '../components/Chip';
import { DayNav } from '../components/DayNav';
import { DatePickerModal } from '../components/DatePickerModal';
import { Field } from '../components/Field';
import { TrendChart } from '../components/TrendChart';
import { spacing, TOUCH, useTheme } from '../components/theme';
import { formatDate, formatDay, formatNumber } from '../i18n';
import { stepDay, localNoon } from '../features/days';
import { loadHome, type HomeData } from '../features/plan';
import { trendStatement } from '../features/trend-text';
import { parseKg } from '../features/weight';

/** The ScrollView's instance type, which react-native does not export by name. */
type ScrollInstance = ComponentProps<typeof ScrollView> extends { ref?: Ref<infer I> } ? I : never;

const fmt0 = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
const fmt1 = (n: number) => formatNumber(n, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmtSigned = (n: number) => formatNumber(n, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });
/** A day without its year when it is in the same year as today. */
const shortDay = (day: LocalDay, today: LocalDay) => formatDay(day, day.slice(0, 4) === today.slice(0, 4) ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });

export default function WeightScreen() {
  const { t } = useTranslation();
  const toast = useToast();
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
  const [editing, setEditing] = useState<WeightEntry | null>(null);
  const scroll = useRef<ScrollInstance>(null);
  // The interval the trend line is fitted over; the default is worked out when the home data has loaded.
  const [defaultFrom, setDefaultFrom] = useState<LocalDay | undefined>();
  const [from, setFrom] = useState<LocalDay | undefined>();
  const [to, setTo] = useState<LocalDay | undefined>();
  const [explain, setExplain] = useState(false);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);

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

  // The default start follows the saved goal weeks, so it is worked out when the data loads, not on every render.
  useEffect(() => {
    if (!home) return;
    let current = true;
    const plan = home.result.ready ? home.result.plan : undefined;
    const rate = plan?.weekTarget.rateKgPerWeek ?? 0;
    const weekStart = plan?.weekTarget.weekStart ?? weekOf(home.today, home.prefs.weekStart)[0]!;
    const firstWeigh = home.weights.reduce<LocalDay | undefined>((a, w) => (a === undefined || w.day < a ? w.day : a), undefined);
    trendStart({ today: home.today, firstDay: home.firstDay, firstWeigh, rate, weekStart, rateOfWeek: async (start) => (await data.getWeekTarget(start))?.rateKgPerWeek })
      .then((start) => {
        if (!current) return;
        setDefaultFrom(start);
        // Keep what the user chose, except an end that is now in the future.
        setFrom((f) => f ?? start);
        setTo((x) => (x === undefined || x > home.today ? home.today : x));
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [home, data]);

  if (!home) return <ScrollView contentContainerStyle={{ padding: spacing.lg }} />;
  const today = home.today;
  const kg = parseKg(text);

  const resetForm = () => {
    setEditing(null);
    setText('');
    setTouched(false);
    setEarlier(false);
    setMorning(true);
    setSaveError(false);
  };

  /**
   * Saves the form as a new weigh-in, or over the entry being edited (same id, so the row is replaced). A weigh-in for
   * today far from what the data expects is likely a typo, so the user is asked first; calibration itself trusts every
   * weigh-in it is given.
   */
  const save = async (kg: number) => {
    setSaving(true);
    setSaveError(false);
    try {
      const now = Date.now();
      const forDay = earlier ? day : today;
      const measuredAt = editing && editing.day === forDay ? editing.measuredAt : forDay === today ? now : localNoon(forDay);
      const entry: WeightEntry = { id: editing?.id ?? newId(), createdAt: editing?.createdAt ?? now, updatedAt: now, measuredAt, day: forDay, morning, kg };
      await data.saveWeight(entry);
      resetForm();
      await load();
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };
  const add = () => {
    setTouched(true);
    if (kg === undefined) return;
    if (!earlier && home.result.ready && questionableWeighIn(home.result.plan.calibration, kg, morning)) {
      Alert.alert(t('weight.unusual.title', { kg: fmt1(kg) }), t('weight.unusual.body'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('weight.unusual.save'), onPress: () => void save(kg) },
      ]);
      return;
    }
    void save(kg);
  };

  const startEdit = (w: WeightEntry) => {
    setEditing(w);
    setText(String(w.kg));
    setTouched(false);
    setSaveError(false);
    setEarlier(w.day !== today);
    setDay(w.day);
    setMorning(w.morning);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };

  // Deleted at once, with Undo: deleting only marks the entry.
  const remove = (w: WeightEntry) =>
    void data
      .deleteWeight(w.id)
      .then(() => {
        if (editing?.id === w.id) resetForm();
        toast({ message: t('weight.deleted'), action: { label: t('common.undo'), onPress: () => void data.restoreWeight(w.id).then(load).catch(() => undefined) } });
      })
      .then(load)
      .catch(() => undefined);

  const result = home.result;
  const cal = result.ready ? result.plan.calibration : undefined;
  const list = [...home.weights].reverse();
  const rangeFrom = from ?? defaultFrom ?? today;
  const rangeTo = to ?? today;
  const fit = fitTrend(home.weights, rangeFrom, rangeTo, cal?.fit);
  const statement = trendStatement(fit, { magnitude: fmt1, signed: fmtSigned, day: (d) => shortDay(d, today) });
  const isDefault = rangeFrom === defaultFrom && rangeTo === today;

  return (
    <ScrollView ref={scroll} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }} keyboardShouldPersistTaps="handled">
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
        <Button title={t(editing ? 'weight.save' : 'weight.add')} busy={saving} onPress={add} />
        {editing ? <Button title={t('common.cancel')} variant="ghost" disabled={saving} onPress={resetForm} /> : null}
      </Card>

      <Card style={{ gap: spacing.md }}>
        {home.weights.length === 0 ? (
          <Text style={{ color: c.muted }}>{t('weight.chart.empty')}</Text>
        ) : (
          <>
            <View style={{ gap: spacing.xs }}>
              {statement.kind === 'tooFew' ? (
                <Text style={{ color: c.muted }}>{t('weight.trend.tooFew')}</Text>
              ) : (
                <>
                  <Text style={[styles.heading, { color: c.text }]}>
                    {statement.kind === 'level'
                      ? t('weight.trend.level', { date: statement.since })
                      : t(statement.kind === 'down' ? 'weight.trend.down' : 'weight.trend.up', { week: statement.week, month: statement.month })}
                  </Text>
                  {statement.kind === 'level' ? null : <Text style={{ color: c.text }}>{t('weight.trend.change', { change: statement.change, date: statement.since })}</Text>}
                  <Text style={{ color: c.muted }}>
                    {t(statement.range.kind === 'across' ? 'weight.trend.range.across' : 'weight.trend.range', { low: statement.range.low, high: statement.range.high })}
                  </Text>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: explain }} onPress={() => setExplain(!explain)} style={{ minHeight: TOUCH, justifyContent: 'center' }}>
                    <Text style={{ color: c.primary }}>{t('weight.trend.how')}</Text>
                  </Pressable>
                  {explain ? <Text style={{ color: c.muted }}>{t(cal?.fit ? 'weight.trend.how.text' : 'weight.trend.how.plain')}</Text> : null}
                </>
              )}
            </View>
            <TrendChart weights={home.weights} from={rangeFrom} to={rangeTo} fit={fit} label={t('weight.chart.label')} dotsLabel={t('weight.chart.dots')} lineLabel={t('weight.chart.line')} />
            <View style={styles.wrap}>
              <Button title={t('weight.range.from', { date: shortDay(rangeFrom, today) })} variant="secondary" onPress={() => setPicking('from')} />
              <Button title={rangeTo === today ? t('weight.range.toToday') : t('weight.range.to', { date: shortDay(rangeTo, today) })} variant="secondary" onPress={() => setPicking('to')} />
              {!isDefault ? (
                <Button
                  title={t('weight.range.reset')}
                  variant="ghost"
                  onPress={() => {
                    setFrom(defaultFrom);
                    setTo(today);
                  }}
                />
              ) : null}
            </View>
            <DatePickerModal
              visible={picking !== null}
              title={t(picking === 'to' ? 'weight.range.pickTo' : 'weight.range.pickFrom')}
              value={picking === 'to' ? rangeTo : rangeFrom}
              min={picking === 'to' ? addDays(rangeFrom, 1) : '1970-01-01'}
              max={picking === 'to' ? today : addDays(rangeTo, -1)}
              onPick={(day) => {
                if (picking === 'to') setTo(day);
                else setFrom(day);
                setPicking(null);
              }}
              onCancel={() => setPicking(null)}
            />
          </>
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
          <View key={w.id} style={[styles.entry, { backgroundColor: c.card, borderColor: editing?.id === w.id ? c.primary : c.border }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('weight.edit')} onPress={() => startEdit(w)} style={{ flex: 1, paddingVertical: spacing.sm }}>
              <Text style={{ color: c.text, fontWeight: '700' }}>{t('weight.entry', { kg: fmt1(w.kg) })}</Text>
              <Text style={{ color: c.muted }}>
                {formatDay(w.day, { weekday: 'short', day: 'numeric', month: 'short' })} {formatDate(w.measuredAt, { timeStyle: 'short' })}
                {w.morning ? ` · ${t('weight.entry.morning')}` : ''}
              </Text>
            </Pressable>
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
