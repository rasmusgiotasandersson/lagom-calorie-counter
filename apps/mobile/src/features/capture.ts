/**
 * Getting a photo from the camera or library, downscaled for the model, into the in-memory pending store.
 * The photo is never kept: only base64 in memory, and the cache files the picker and manipulator write are deleted.
 */

import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { setPendingPhoto } from './pending-photo';

export type CaptureResult = 'ok' | 'canceled' | 'denied' | 'failed';

/**
 * The size the model benchmark measured, and its gram correction with it: Nutrition5k's overhead photos are 640×480,
 * the same 4:3 shape as a phone photo. Gemini charges the same per image at any size, so this is not about cost; it
 * keeps the app's photos like the benchmarked ones and the upload small. A test of the same frames at 640 and 1920 px
 * gave the same estimates, so nothing is lost.
 */
const MAX_SIDE = 640;
const JPEG_QUALITY = 0.7;

function discard(uri: string | undefined): void {
  if (!uri) return;
  try {
    new File(uri).delete();
  } catch {
    // Already gone or not ours to delete; nothing to do.
  }
}

export async function capturePhoto(source: 'camera' | 'library'): Promise<CaptureResult> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return 'denied';
  }
  const picked =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (picked.canceled || !picked.assets[0]) return 'canceled';
  const asset = picked.assets[0];

  let outUri: string | undefined;
  try {
    const context = ImageManipulator.manipulate(asset.uri);
    try {
      if (Math.max(asset.width, asset.height) > MAX_SIDE) {
        context.resize(asset.width >= asset.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
      }
      const rendered = await context.renderAsync();
      const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true });
      outUri = result.uri;
      if (!result.base64) return 'failed';
      setPendingPhoto({ base64: result.base64, mimeType: 'image/jpeg' });
      return 'ok';
    } finally {
      context.release();
    }
  } catch {
    return 'failed';
  } finally {
    discard(outUri);
    if (source === 'camera' || asset.uri.includes('/cache/')) discard(asset.uri);
  }
}
