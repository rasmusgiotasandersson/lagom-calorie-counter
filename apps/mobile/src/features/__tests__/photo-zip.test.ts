import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { PendingPhoto } from '../pending-photo';
import { photosZip } from '../photo-zip';

const photo = (text: string, detail?: string): PendingPhoto => ({ base64: btoa(text), mimeType: 'image/jpeg', ...(detail ? { detail: btoa(detail) } : {}) });
const at = new Date(2026, 11, 11, 8, 5, 9).getTime();

describe('the kept photos as one file', () => {
  it('holds each photo once, in its largest size, under the first time given', () => {
    const plate = photo('plate', 'plate in large');
    const zip = photosZip([{ at, photos: [plate] }, { at: at + 60_000, photos: [plate, photo('glass')] }])!;
    const files = unzipSync(zip.bytes);
    expect(zip.count).toBe(2);
    expect(Object.fromEntries(Object.entries(files).map(([n, b]) => [n, String.fromCharCode(...b)]))).toEqual({ '2026-12-11 08.05.09.jpg': 'plate in large', '2026-12-11 08.06.09.jpg': 'glass' });
  });

  it('keeps photos of the same second apart, and makes no empty file', () => {
    expect(Object.keys(unzipSync(photosZip([{ at, photos: [photo('a'), photo('b')] }])!.bytes))).toEqual(['2026-12-11 08.05.09.jpg', '2026-12-11 08.05.09 (2).jpg']);
    expect(photosZip([{ at, photos: [] }])).toBeUndefined();
  });
});
