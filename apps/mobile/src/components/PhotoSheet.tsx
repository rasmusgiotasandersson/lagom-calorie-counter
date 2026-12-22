import { useState } from 'react';
import { Modal, ScrollView, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PendingPhoto } from '../features/pending-photo';
import { Button } from './Button';
import { PhotoStrip } from './PhotoStrip';
import { spacing, useTheme } from './theme';

/** Photos of one package: its sides at most. */
const MAX_PACKAGE_PHOTOS = 4;

export interface PhotoRequest {
  /** The photos chosen; none when cancelled. */
  done(photos: readonly PendingPhoto[]): void;
}

/** Asks for photos of a package, chosen the same way as a meal's. */
export function PhotoSheet({ request }: { request: PhotoRequest | null }) {
  return (
    <Modal visible={request !== null} animationType="slide" onRequestClose={() => request?.done([])}>
      {/* Mounted only while open, so it starts empty each time. */}
      {request ? <Body request={request} /> : null}
    </Modal>
  );
}

function Body({ request }: { request: PhotoRequest }) {
  const { t } = useTranslation();
  const c = useTheme();
  const [photos, setPhotos] = useState<readonly PendingPhoto[]>([]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
        <Text style={{ color: c.text, fontSize: 20, fontWeight: '700' }}>{t('label.sheet.title')}</Text>
        <Text style={{ color: c.muted }}>{t('label.more.body')}</Text>
        <PhotoStrip photos={photos} onChange={setPhotos} max={MAX_PACKAGE_PHOTOS} />
        <Button title={t('label.more.done')} disabled={photos.length === 0} onPress={() => request.done(photos)} />
        <Button title={t('common.cancel')} variant="ghost" onPress={() => request.done([])} />
      </ScrollView>
    </SafeAreaView>
  );
}
