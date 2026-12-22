import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isRetryable } from '../features/errors';
import { MAX_PHOTOS } from '../features/pending-photo';
import type { MealInputs } from '../features/use-recognition';
import { Button } from './Button';
import { PhotoStrip } from './PhotoStrip';
import { PhotoThumb } from './PhotoThumb';
import { radius, spacing, TOUCH, useTheme } from './theme';

interface Props {
  inputs: MealInputs;
  onScan: () => void;
  /** A scanned product is being made ready. */
  scanning: boolean;
  /** A scanned barcode was not known: the package is to be photographed. */
  unknownBarcode: boolean;
  /** There is a meal below, so what it came from is folded to one line until asked for. */
  hasItems: boolean;
}

/**
 * What the meal is estimated from, all of it optional and open to change at any time: photos, a barcode and words,
 * which may hold a recipe or a link to one. Estimating is a paid call, so it waits for a tap.
 */
export function InputsPanel({ inputs, onScan, scanning, unknownBarcode, hasItems }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  const { busy, changed, estimated, error, recipeProblem, photos, note } = inputs;
  const [open, setOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const something = photos.length > 0 || note.trim() !== '';
  const folded = hasItems && !open && !changed && !busy && !scanning && !unknownBarcode && !error && !recipeProblem && !inputs.foundNothing;

  if (folded) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: TOUCH }}>
        {photos.slice(0, 3).map((p, i) => (
          <PhotoThumb key={i} photo={p} height={TOUCH} />
        ))}
        <Text numberOfLines={1} style={{ flex: 1, color: c.muted }}>
          {note.trim() || (photos.length ? '' : t('compose.add'))}
        </Text>
        <Text style={{ color: c.primary, fontSize: 20 }}>✎</Text>
      </Pressable>
    );
  }

  const label = t(photos.length ? 'compose.label.photo' : 'compose.label.text');
  const done = (act: () => void) => () => {
    setOpen(false);
    act();
  };
  return (
    <View style={{ gap: spacing.sm }}>
      {unknownBarcode ? <Text style={{ color: c.text, fontSize: 16 }}>{t('compose.unknownBarcode')}</Text> : null}
      <PhotoStrip photos={photos} onChange={inputs.setPhotos} disabled={busy} adding={false} />
      <TextInput
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={c.placeholder}
        value={note}
        onChangeText={inputs.setNote}
        editable={!busy}
        multiline
        style={{ minHeight: 72, borderWidth: 1, borderRadius: radius, borderColor: c.border, backgroundColor: c.inputBg, color: c.text, fontSize: 16, padding: spacing.md, textAlignVertical: 'top' }}
      />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button title={t('compose.photo')} variant="secondary" style={{ flex: 1 }} disabled={busy || photos.length >= MAX_PHOTOS} onPress={() => setChoosing(true)} />
        <Button title={t('scan.button')} variant="secondary" style={{ flex: 1 }} busy={scanning} disabled={busy} onPress={onScan} />
      </View>
      {recipeProblem ? <Text style={{ color: c.danger }}>{t(recipeProblem === 'link' ? 'compose.recipe.problem.link' : 'compose.recipe.problem.shots')}</Text> : null}
      {inputs.foundNothing && estimated ? <Text style={{ color: c.warn }}>{t('rerecognize.nothing')}</Text> : null}
      {error ? <Text style={{ color: c.danger }}>{t(`error.${error}` as 'error.network')}</Text> : null}
      {error === 'noKey' || error === 'invalidKey' ? <Button title={t('settings.open')} variant="secondary" onPress={() => router.push('/settings')} /> : null}
      {busy ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <ActivityIndicator color={c.primary} />
          <Text style={{ color: c.text }}>{t(inputs.reading ? 'compose.recipe.reading' : estimated ? 'rerecognize.busy' : photos.length ? 'capture.analyzing' : 'recall.analyzing')}</Text>
        </View>
      ) : changed && something ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' }}>
          {estimated ? <Button title={t('rerecognize.revert')} variant="ghost" onPress={done(inputs.revert)} /> : null}
          <Button title={t(error && isRetryable(error) ? 'review.retry' : estimated ? 'rerecognize.button' : 'compose.estimate')} style={estimated ? undefined : { flex: 1 }} onPress={done(inputs.rerun)} />
        </View>
      ) : null}
      <Modal visible={choosing} animationType="slide" onRequestClose={() => setChoosing(false)}>
        {choosing ? (
          <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
            <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
              <PhotoStrip
                photos={photos}
                onChange={(next) => {
                  inputs.setPhotos(next);
                  if (next.length > photos.length) setChoosing(false);
                }}
              />
              <Button title={t('common.cancel')} variant="ghost" onPress={() => setChoosing(false)} />
            </ScrollView>
          </SafeAreaView>
        ) : null}
      </Modal>
    </View>
  );
}
