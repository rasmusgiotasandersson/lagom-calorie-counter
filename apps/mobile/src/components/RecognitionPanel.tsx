import { ActivityIndicator, Text, View } from 'react-native';
import { PhotoThumb } from './PhotoThumb';
import { useTranslation } from 'react-i18next';
import type { Rerecognition } from '../features/use-recognition';
import { isRetryable } from '../features/errors';
import { Button } from './Button';
import { Field } from './Field';
import { spacing, useTheme } from './theme';

/** What the meal was recognized from: the photos and the words. A changed text offers Update, which recognizes the whole meal again from it. */
export function RecognitionPanel({ rec }: { rec: Rerecognition }) {
  const { t } = useTranslation();
  const c = useTheme();
  if (!rec.source) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {rec.source.photos.map((p, i) => (
          <PhotoThumb key={i} photo={p} height={96} />
        ))}
      </View>
      <Field label={t('rerecognize.note')} value={rec.draft} onChangeText={rec.setDraft} editable={!rec.busy} multiline placeholder={t('compose.placeholder')} />
      {rec.pending && !rec.busy ? (
        // Only for a changed text, right under it: the whole meal is recognized again from it, a paid call, so it waits for a tap.
        <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' }}>
          <Button title={t('rerecognize.revert')} variant="ghost" onPress={rec.revert} />
          <Button title={t('rerecognize.button')} onPress={rec.rerun} />
        </View>
      ) : null}
      {rec.busy ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <ActivityIndicator color={c.primary} />
          <Text style={{ color: c.text }}>{t('rerecognize.busy')}</Text>
        </View>
      ) : null}
      {rec.foundNothing ? <Text style={{ color: c.warn }}>{t('rerecognize.nothing')}</Text> : null}
      {rec.error ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ color: c.danger }}>{t(`error.${rec.error}` as 'error.network')}</Text>
          {isRetryable(rec.error) ? <Button title={t('review.retry')} variant="secondary" onPress={rec.rerun} /> : null}
        </View>
      ) : null}
    </View>
  );
}
