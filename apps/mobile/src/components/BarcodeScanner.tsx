import { useEffect, useRef, type ReactNode } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useTranslation } from 'react-i18next';
import { normalizeBarcode } from '@scc/core';
import { Button } from './Button';
import { spacing, useTheme } from './theme';

interface Props {
  /** A barcode with a correct check digit, once per code until `again` changes. */
  onBarcode: (barcode: string) => void;
  /** The camera is shown but codes are not reported, e.g. while one is being looked up. */
  paused?: boolean;
  /** Whether the camera runs at all; false while the screen is in the background. */
  active?: boolean;
  /** Changes to allow the code just handled to be reported again. */
  again?: number;
  /** What the panel over the lower part of the camera view says or offers. */
  children?: ReactNode;
}

/** A camera view that reports barcodes, with the camera permission handled. */
export function BarcodeScanner({ onBarcode, paused = false, active = true, again = 0, children }: Props) {
  const { t } = useTranslation();
  const c = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  /** The code being handled; the camera reports the same code many times a second. */
  const handled = useRef<string | null>(null);
  useEffect(() => {
    handled.current = null;
  }, [again]);

  const onScanned = ({ data: text }: { data: string }) => {
    if (handled.current) return;
    const barcode = normalizeBarcode(text);
    if (!barcode) return; // A misread: keep scanning.
    handled.current = barcode;
    onBarcode(barcode);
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
      {active ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a'] }}
          onBarcodeScanned={paused ? undefined : onScanned}
        />
      ) : null}
      <View style={styles.overlay} pointerEvents="box-none">
        <View style={[styles.panel, { backgroundColor: c.card }]}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'flex-end', padding: spacing.lg },
  panel: { borderRadius: 12, padding: spacing.md, gap: spacing.sm, alignItems: 'stretch' },
});
