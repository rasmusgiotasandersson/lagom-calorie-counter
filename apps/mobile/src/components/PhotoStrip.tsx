import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { PhotoThumb } from './PhotoThumb';
import { useTranslation } from 'react-i18next';
import { captureImages } from '../features/capture';
import { MAX_PHOTOS, type PendingPhoto } from '../features/pending-photo';
import { Button } from './Button';
import { RecentPhotos } from './RecentPhotos';
import { spacing, useTheme } from './theme';

interface Props {
  photos: readonly PendingPhoto[];
  onChange: (next: PendingPhoto[]) => void;
  /** How many may be added; the photos of a meal by default. */
  max?: number;
  disabled?: boolean;
  /** False where only what is chosen is shown, and adding happens elsewhere. */
  adding?: boolean;
}

/** The photos of one entry, kept in memory by the screen: thumbnails to remove, and buttons to add. */
export function PhotoStrip({ photos, onChange, max = MAX_PHOTOS, disabled, adding = true }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  const full = disabled || photos.length >= max;

  const add = async (source: 'camera' | 'library') => {
    const r = await captureImages(source, true, max - photos.length);
    if (r.status === 'ok') onChange([...photos, ...r.images].slice(0, max));
    else if (r.status === 'denied') Alert.alert(t('capture.permissionDenied'), undefined, [{ text: t('common.cancel') }, { text: t('settings.open'), onPress: () => void Linking.openSettings() }]);
    else if (r.status === 'failed') Alert.alert(t('capture.failed'));
  };

  return (
    <View style={{ gap: spacing.sm }}>
      {photos.length > 0 ? (
        <View style={styles.thumbs}>
          {photos.map((p, i) => (
            <View key={i}>
              <PhotoThumb photo={p} height={120} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('recall.removePhoto')}
                onPress={() => onChange(photos.filter((_, k) => k !== i))}
                style={[styles.remove, { backgroundColor: c.card, borderColor: c.border }]}
              >
                <Text style={{ color: c.danger, fontSize: 18 }}>×</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {adding ? (
        <>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button title={t('capture.button')} variant="secondary" style={{ flex: 1 }} disabled={full} onPress={() => void add('camera')} />
            <Button title={t('capture.choose')} variant="secondary" style={{ flex: 1 }} disabled={full} onPress={() => void add('library')} />
          </View>
          {full ? null : <RecentPhotos chosen={photos} onPick={(p) => onChange([...photos, p])} />}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  remove: { position: 'absolute', top: -6, right: -6, width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
