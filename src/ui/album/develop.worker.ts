/// <reference lib="webworker" />
import { STYLES, type StyleId } from './styles';

/** La chambre noire : refait une image à la manière de son époque, sans arrêter le jeu. */
export interface Negative {
  id: number;
  bitmap: ImageBitmap;
  style: StyleId;
  seed: number;
}
self.onmessage = async ({ data }: MessageEvent<Negative>) => {
  const { id, bitmap, style, seed } = data, w = bitmap.width, h = bitmap.height;
  try {
    const canvas = new OffscreenCanvas(w, h), ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const img = ctx.getImageData(0, 0, w, h);
    STYLES[style].make({ data: img.data, w, h }, seed);
    ctx.putImageData(img, 0, 0);
    self.postMessage({ id, blob: await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 }) });
  } catch {
    self.postMessage({ id, blob: null });
  }
};
