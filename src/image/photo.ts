import type { Size } from '../viewer/viewport';

/** Long edge of stored photos. Sharp enough to read map labels, small enough for phone memory. */
export const MAX_EDGE = 4096;
const THUMB_EDGE = 320;

export function fitWithin(size: Size, maxEdge: number): Size {
  const f = Math.min(1, maxEdge / Math.max(size.width, size.height));
  return { width: Math.max(1, Math.round(size.width * f)), height: Math.max(1, Math.round(size.height * f)) };
}

/** Decodes an image with its EXIF orientation applied. */
export function decode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: 'from-image' });
}

/** Draws the photo rotated by quarter turns clockwise, with its long edge at most `maxEdge`. */
export function render(source: ImageBitmap, turns: number, maxEdge: number, canvas = document.createElement('canvas')): HTMLCanvasElement {
  const { width, height } = fitWithin(source, maxEdge);
  const sideways = turns % 2 !== 0;
  canvas.width = sideways ? height : width;
  canvas.height = sideways ? width : height;
  const ctx = canvas.getContext('2d')!;
  // JPEG has no transparency, so see-through areas would turn black.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(source, -width / 2, -height / 2, width, height);
  return canvas;
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the photo'))), 'image/jpeg', quality),
  );
}

export async function preparePhoto(source: ImageBitmap, turns: number): Promise<Size & { photo: Blob; thumbnail: Blob }> {
  const canvas = render(source, turns, MAX_EDGE);
  const { width, height } = canvas;
  const photo = await toJpeg(canvas, 0.9);
  const thumbnail = await toJpeg(render(source, turns, THUMB_EDGE), 0.8);
  canvas.width = canvas.height = 0; // Frees the pixels right away; matters on phones.
  return { width, height, photo, thumbnail };
}
