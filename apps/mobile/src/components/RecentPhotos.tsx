import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { PendingPhoto } from '../features/pending-photo';
import { loadRecent } from '../features/recent-photos';
import { PhotoThumb } from './PhotoThumb';
import { spacing, useTheme } from './theme';

/** The photos taken in the app lately, to choose from; nothing when there are none left to choose. */
export function RecentPhotos({ chosen = [], onPick }: { chosen?: readonly PendingPhoto[]; onPick: (photo: PendingPhoto) => void }) {
  const { t } = useTranslation();
  const c = useTheme();
  const [recent, setRecent] = useState<readonly PendingPhoto[]>([]);
  // Read again when the screen is shown, and when the choice changes: a photo just taken is among them.
  useFocusEffect(
    useCallback(() => {
      let stale = false;
      loadRecent().then((r) => !stale && setRecent(r)).catch(() => undefined);
      return () => {
        stale = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chosen.length]),
  );
  const taken = new Set(chosen.map((p) => p.base64));
  const left = recent.filter((p) => !taken.has(p.base64));
  if (left.length === 0) return null;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ color: c.muted }}>{t('photos.recent')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        {left.map((p, i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={t('photos.recent.add')} onPress={() => onPick(p)}>
            <PhotoThumb photo={p} height={72} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
