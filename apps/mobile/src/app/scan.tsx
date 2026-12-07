import { useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useData } from '../data';
import { Button } from '../components/Button';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { useTheme } from '../components/theme';
import { currentLocale } from '../i18n';
import { isLocalDay } from '../features/days';
import { setPendingPackage } from '../features/pending-package';
import { findByBarcode } from '../features/scan';
import { productSource } from '../features/use-products';

export default function Scan() {
  const { t } = useTranslation();
  const c = useTheme();
  const data = useData();
  const params = useLocalSearchParams<{ day?: string }>();
  const day = isLocalDay(params.day) ? params.day : undefined;
  const focused = useIsFocused();
  const [looking, setLooking] = useState(false);
  const [offline, setOffline] = useState<string | null>(null);

  const proceed = (barcode: string, product?: Parameters<typeof setPendingPackage>[0]['product']) => {
    setPendingPackage({ barcode, ...(product ? { product } : {}) });
    router.replace({ pathname: '/review', params: day ? { day } : {} });
  };

  const lookUp = async (barcode: string) => {
    setOffline(null);
    setLooking(true);
    try {
      const own = await data.products().catch(() => []);
      const r = await findByBarcode(barcode, own, productSource, currentLocale());
      if (r.status === 'found') proceed(barcode, r.product);
      else if (r.status === 'unknown') proceed(barcode);
      else setOffline(barcode);
    } finally {
      setLooking(false);
    }
  };

  const tryAgain = () => {
    if (offline) void lookUp(offline);
  };

  return (
    <BarcodeScanner active={focused} paused={looking || !!offline} onBarcode={(barcode) => void lookUp(barcode)}>
      {looking ? (
        <>
          <ActivityIndicator color={c.primary} />
          <Text style={{ color: c.text }}>{t('scan.looking')}</Text>
        </>
      ) : offline ? (
        <>
          <Text style={{ color: c.text, textAlign: 'center' }}>{t('scan.offline')}</Text>
          <Button title={t('scan.tryAgain')} onPress={tryAgain} />
          <Button title={t('scan.continue')} variant="secondary" onPress={() => proceed(offline)} />
        </>
      ) : (
        <Text style={{ color: c.text, textAlign: 'center' }}>{t('scan.hint')}</Text>
      )}
    </BarcodeScanner>
  );
}
