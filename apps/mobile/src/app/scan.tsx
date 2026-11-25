import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { normalizeBarcode } from '@scc/core';
import { useData } from '../data';
import { Button } from '../components/Button';
import { spacing, useTheme } from '../components/theme';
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
  const [permission, requestPermission] = useCameraPermissions();
  const [looking, setLooking] = useState(false);
  const [offline, setOffline] = useState<string | null>(null);
  /** The code being handled; the camera reports the same code many times a second. */
  const handled = useRef<string | null>(null);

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

  const onScanned = ({ data: text }: { data: string }) => {
    if (handled.current) return;
    const barcode = normalizeBarcode(text);
    if (!barcode) return; // A misread: keep scanning.
    handled.current = barcode;
    void lookUp(barcode);
  };

  const tryAgain = () => {
    if (offline) void lookUp(offline);
  };

  if (!permission) return <View style={{ flex: 1 }} />;

  if (!permission.granted) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <Text style={{ color: c.text, fontSize: 16, textAlign: 'center' }}>{t('scan.permissionDenied')}</Text>
        {permission.canAskAgain ? (
          <Button title={t('scan.allow')} onPress={() => void requestPermission()} />
        ) : (
          <Button title={t('settings.open')} onPress={() => void Linking.openSettings()} />
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {focused ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a'] }}
          onBarcodeScanned={looking || offline ? undefined : onScanned}
        />
      ) : null}
      <View style={styles.overlay} pointerEvents="box-none">
        <View style={[styles.panel, { backgroundColor: c.card }]}>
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
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'flex-end', padding: spacing.lg },
  panel: { borderRadius: 12, padding: spacing.md, gap: spacing.sm, alignItems: 'stretch' },
});
