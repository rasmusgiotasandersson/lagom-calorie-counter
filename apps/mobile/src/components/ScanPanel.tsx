import { useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Product } from '@scc/core';
import { useData } from '../data';
import { currentLocale } from '../i18n';
import { findByBarcode } from '../features/scan';
import { productSource } from '../features/use-products';
import { BarcodeScanner } from './BarcodeScanner';
import { Button } from './Button';
import { spacing, useTheme } from './theme';

interface Props {
  onFound: (product: Product) => void;
  /** Photograph the package instead; `unknown` says that no database has the barcode, rather than that none could be asked. */
  onPhoto: (barcode: string, unknown: boolean) => void;
  onClose: () => void;
}

/** Scanning a barcode and looking the product up, over the whole screen. */
export function ScanPanel({ onFound, onPhoto, onClose }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const [looking, setLooking] = useState(false);
  const [offline, setOffline] = useState<string | null>(null);
  const [again, setAgain] = useState(0);

  const lookUp = async (barcode: string) => {
    setOffline(null);
    setLooking(true);
    try {
      const own = await data.products().catch(() => []);
      const r = await findByBarcode(barcode, own, productSource, currentLocale());
      if (r.status === 'found') onFound(r.product);
      else if (r.status === 'offline') setOffline(barcode);
      else {
        const scanAgain = () => setAgain((n) => n + 1);
        Alert.alert(
          t('picker.scan.unknown.title'),
          t('picker.scan.unknown.body'),
          [
            { text: t('picker.photo'), onPress: () => onPhoto(barcode, true) },
            { text: t('common.cancel'), style: 'cancel', onPress: scanAgain },
          ],
          { onDismiss: scanAgain },
        );
      }
    } finally {
      setLooking(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: spacing.lg, paddingRight: spacing.sm }}>
        <Text style={{ color: c.text, fontSize: 20, fontWeight: '700' }}>{t('scan.title')}</Text>
        <Button title={t('common.cancel')} variant="ghost" onPress={onClose} />
      </View>
      <BarcodeScanner paused={looking || !!offline} again={again} onBarcode={(barcode) => void lookUp(barcode)}>
        {looking ? (
          <>
            <ActivityIndicator color={c.primary} />
            <Text style={{ color: c.text }}>{t('scan.looking')}</Text>
          </>
        ) : offline ? (
          <>
            <Text style={{ color: c.text, textAlign: 'center' }}>{t('scan.offline')}</Text>
            <Button title={t('scan.tryAgain')} onPress={() => void lookUp(offline)} />
            <Button title={t('picker.photo')} variant="secondary" onPress={() => onPhoto(offline, false)} />
          </>
        ) : (
          <Text style={{ color: c.text, textAlign: 'center' }}>{t('scan.hint')}</Text>
        )}
      </BarcodeScanner>
    </SafeAreaView>
  );
}
