import { Image, View } from 'react-native';
import type { PendingPhoto } from '../features/pending-photo';
import { radius, useTheme } from './theme';

/**
 * A photo shown whole, at a fixed height and its own proportions: a square crop would hide the plate's edges, which is
 * where a side dish or a glass often is, and make it look as if the model saw less than it did. A photo kept without
 * its size (saved before sizes were recorded) is fitted inside a square instead.
 */
export function PhotoThumb({ photo, height }: { photo: PendingPhoto; height: number }) {
  const c = useTheme();
  const ratio = photo.width && photo.height ? photo.width / photo.height : undefined;
  const source = { uri: `data:${photo.mimeType};base64,${photo.base64}` };
  if (ratio) return <Image source={source} style={{ height, aspectRatio: ratio, borderRadius: radius }} />;
  return (
    <View style={{ height, width: height, borderRadius: radius, backgroundColor: c.border, overflow: 'hidden' }}>
      <Image source={source} resizeMode="contain" style={{ height, width: height }} />
    </View>
  );
}
