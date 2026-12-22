import { ActivityIndicator, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { isRetryable } from '../features/errors';
import type { MealInputs } from '../features/use-recognition';
import { Button } from './Button';
import { Field } from './Field';
import { PhotoStrip } from './PhotoStrip';
import { spacing, useTheme } from './theme';

interface Props {
  inputs: MealInputs;
  onScan: () => void;
  /** A scanned product is being made ready. */
  scanning: boolean;
  /** A scanned barcode was not known: the package is to be photographed. */
  unknownBarcode: boolean;
}

/**
 * What the meal is estimated from, all of it optional and open to change at any time: photos, a barcode and words,
 * which may hold a link to the recipe. Estimating is a paid call, so it waits for a tap.
 */
export function InputsPanel({ inputs, onScan, scanning, unknownBarcode }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  const { busy, changed, estimated, error, recipeProblem } = inputs;
  const something = inputs.photos.length > 0 || inputs.note.trim() !== '';
  return (
    <View style={{ gap: spacing.sm }}>
      {unknownBarcode ? <Text style={{ color: c.text, fontSize: 16 }}>{t('compose.unknownBarcode')}</Text> : null}
      <PhotoStrip photos={inputs.photos} onChange={inputs.setPhotos} disabled={busy} />
      <Button title={t('scan.button')} variant="secondary" busy={scanning} disabled={busy} onPress={onScan} />
      <Text style={{ color: c.muted }}>{t('compose.photos.hint')}</Text>
      <Field
        label={t(inputs.photos.length ? 'compose.label.photo' : 'compose.label.text')}
        value={inputs.note}
        onChangeText={inputs.setNote}
        editable={!busy}
        multiline
        placeholder={t('compose.placeholder')}
      />
      <Text style={{ color: c.muted }}>{t('compose.link.hint')}</Text>
      {recipeProblem ? <Text style={{ color: c.danger }}>{t(recipeProblem === 'link' ? 'compose.recipe.problem.link' : 'compose.recipe.problem.shots')}</Text> : null}
      {inputs.foundNothing && estimated ? <Text style={{ color: c.warn }}>{t('rerecognize.nothing')}</Text> : null}
      {error ? <Text style={{ color: c.danger }}>{t(`error.${error}` as 'error.network')}</Text> : null}
      {error === 'noKey' || error === 'invalidKey' ? <Button title={t('settings.open')} variant="secondary" onPress={() => router.push('/settings')} /> : null}
      {busy ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <ActivityIndicator color={c.primary} />
          <Text style={{ color: c.text }}>{t(inputs.reading ? 'compose.recipe.reading' : estimated ? 'rerecognize.busy' : inputs.photos.length ? 'capture.analyzing' : 'recall.analyzing')}</Text>
        </View>
      ) : changed && something ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' }}>
          {estimated ? <Button title={t('rerecognize.revert')} variant="ghost" onPress={inputs.revert} /> : null}
          <Button title={t(error && isRetryable(error) ? 'review.retry' : estimated ? 'rerecognize.button' : 'compose.estimate')} style={estimated ? undefined : { flex: 1 }} onPress={inputs.rerun} />
        </View>
      ) : null}
    </View>
  );
}
