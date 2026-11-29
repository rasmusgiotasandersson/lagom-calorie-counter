import { ActivityIndicator, Text, View } from 'react-native';
import { PhotoThumb } from './PhotoThumb';
import { useTranslation } from 'react-i18next';
import type { Rerecognition } from '../features/use-recognition';
import { isRetryable } from '../features/errors';
import { Button } from './Button';
import { Field } from './Field';
import { spacing, useTheme } from './theme';

/** What the meal was recognized from: the photos and the words, which can be changed and then recognized again with the button. */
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
      {!rec.busy && !rec.error ? (
        <View style={{ gap: spacing.xs }}>
          <Button title={t('rerecognize.button')} variant="secondary" disabled={!rec.pending} onPress={rec.rerun} />
          <Text style={{ color: rec.pending ? c.warn : c.muted }}>{t(rec.pending ? 'rerecognize.pending' : 'rerecognize.idle')}</Text>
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
