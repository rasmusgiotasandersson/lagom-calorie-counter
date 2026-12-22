/**
 * Getting a photo from the camera or library, downscaled for the model, into the in-memory pending store.
 * Only base64 in memory is kept here; the cache files the picker and manipulator write are deleted.
 */

import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { keepRecent } from './recent-photos';
import { MAX_PHOTOS, detailsOf, setPendingPhotos, type PendingPhoto } from './pending-photo';

export type CaptureResult = 'ok' | 'canceled' | 'denied' | 'failed';

/**
 * The size the model benchmark measured, and its gram correction with it: Nutrition5k's overhead photos are 640×480,
 * the same 4:3 shape as a phone photo. Gemini charges the same per image at any size, so this is not about cost; it
 * keeps the app's photos like the benchmarked ones and the upload small. A test of the same frames at 640 and 1920 px
 * gave the same estimates, so nothing is lost.
 */
const MAX_SIDE = 640;
/** Small print on a label needs more pixels than a plate does. */
const LABEL_MAX_SIDE = 1600;
const JPEG_QUALITY = 0.7;
/**
 * A picture at least this much longer than wide is a phone screenshot (a camera's are 4:3 or 16:9). It holds text, which
 * the plate size would make unreadable: a tall screenshot at 640 px is under 300 px wide.
 */
const SCREENSHOT_SHAPE = 1.9;
const sizeFor = (a: ImagePicker.ImagePickerAsset): number => (Math.max(a.width, a.height) >= SCREENSHOT_SHAPE * Math.min(a.width, a.height) ? LABEL_MAX_SIDE : MAX_SIDE);

function discard(uri: string | undefined): void {
  if (!uri) return;
  try {
    new File(uri).delete();
  } catch {
    // Already gone or not ours to delete; nothing to do.
  }
}

export type ImagesResult = { status: 'ok'; images: PendingPhoto[] } | { status: 'canceled' | 'denied' | 'failed' };

/** Shrink one picked asset to a base64 JPEG and delete the cache files it and the manipulator wrote. */
async function shrink(asset: ImagePicker.ImagePickerAsset, deleteSource: boolean, maxSide: number): Promise<PendingPhoto | null> {
  let outUri: string | undefined;
  try {
    const context = ImageManipulator.manipulate(asset.uri);
    try {
      if (Math.max(asset.width, asset.height) > maxSide) {
        context.resize(asset.width >= asset.height ? { width: maxSide } : { height: maxSide });
      }
      const rendered = await context.renderAsync();
      const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true });
      outUri = result.uri;
      return result.base64 ? { base64: result.base64, mimeType: 'image/jpeg', width: result.width, height: result.height } : null;
    } finally {
      context.release();
    }
  } catch {
    return null;
  } finally {
    discard(outUri);
    if (deleteSource) discard(asset.uri);
  }
}

/** One or several photos, in memory only. Several are possible from the library. */
export async function captureImages(source: 'camera' | 'library', multiple = false, limit = MAX_PHOTOS): Promise<ImagesResult> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return { status: 'denied' };
  }
  const picked =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: multiple, selectionLimit: multiple ? limit : 1 });
  if (picked.canceled || picked.assets.length === 0) return { status: 'canceled' };
  const images: PendingPhoto[] = [];
  for (const asset of picked.assets.slice(0, limit)) {
    const detail = await shrink(asset, false, LABEL_MAX_SIDE);
    const img = await shrink(asset, source === 'camera' || asset.uri.includes('/cache/'), sizeFor(asset));
    if (img) images.push({ ...img, ...(detail ? { detail: detail.base64 } : {}) });
  }
  // What the camera took is not in the phone's gallery, so the app offers it again itself for a while.
  if (source === 'camera') await keepRecent(images).catch(() => undefined);
  return images.length ? { status: 'ok', images } : { status: 'failed' };
}

export { detailsOf };

export async function capturePhoto(source: 'camera' | 'library'): Promise<CaptureResult> {
  const r = await captureImages(source, true);
  if (r.status !== 'ok') return r.status;
  setPendingPhotos(r.images);
  return 'ok';
}
