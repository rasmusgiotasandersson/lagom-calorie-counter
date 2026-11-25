import { Alert, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { captureImages } from '../features/capture';
import type { PendingPhoto } from '../features/pending-photo';
import { Button } from './Button';
import { radius, spacing, useTheme } from './theme';

export const MAX_PHOTOS = 4;

/** The photos of one entry, kept in memory by the screen: thumbnails to remove, and buttons to add. */
export function PhotoStrip({ photos, onChange }: { photos: readonly PendingPhoto[]; onChange: (next: PendingPhoto[]) => void }) {
  const { t } = useTranslation();
  const c = useTheme();
  const full = photos.length >= MAX_PHOTOS;

  const add = async (source: 'camera' | 'library') => {
    const r = await captureImages(source, true, MAX_PHOTOS - photos.length);
    if (r.status === 'ok') onChange([...photos, ...r.images].slice(0, MAX_PHOTOS));
    else if (r.status === 'denied') Alert.alert(t('capture.permissionDenied'), undefined, [{ text: t('common.cancel') }, { text: t('settings.open'), onPress: () => void Linking.openSettings() }]);
    else if (r.status === 'failed') Alert.alert(t('capture.failed'));
  };

  return (
    <View style={{ gap: spacing.sm }}>
      {photos.length > 0 ? (
        <View style={styles.thumbs}>
          {photos.map((p, i) => (
            <View key={i}>
              <Image source={{ uri: `data:${p.mimeType};base64,${p.base64}` }} style={styles.thumb} />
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
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button title={t('capture.button')} variant="secondary" style={{ flex: 1 }} disabled={full} onPress={() => void add('camera')} />
        <Button title={t('capture.choose')} variant="secondary" style={{ flex: 1 }} disabled={full} onPress={() => void add('library')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumb: { width: 120, height: 120, borderRadius: radius },
  remove: { position: 'absolute', top: -6, right: -6, width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
