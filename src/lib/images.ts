import { dominantColors } from './colors';

// Browser image pipeline: decode → downscale → encode, plus color sampling.
// iPhone photos can be 48 MP; everything stored is downscaled so a closet of hundreds of items stays small.

export const PHOTO_MAX = 1600;
export const THUMB_MAX = 600;

export async function decodeImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error('This file could not be read as an image. Try a JPEG, PNG or HEIC photo.');
  } finally {
    // The decoded bitmap stays usable after revoking.
    URL.revokeObjectURL(url);
  }
}

type Source = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

function sourceSize(src: Source): { w: number; h: number } {
  if (src instanceof HTMLImageElement) return { w: src.naturalWidth, h: src.naturalHeight };
  return { w: src.width, h: src.height };
}

export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: 0, h: 0 };
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

export function drawToCanvas(src: Source, max: number): HTMLCanvasElement {
  const { w, h } = sourceSize(src);
  const size = fitWithin(w, h, max);
  const canvas = document.createElement('canvas');
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, size.w, size.h);
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image.'))), type, quality);
  });
}

let webpSupport: boolean | undefined;
/** Safari doesn't encode WebP from canvas; detect once and fall back to PNG/JPEG. */
export async function canEncodeWebp(): Promise<boolean> {
  if (webpSupport !== undefined) return webpSupport;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 2;
    const b = await canvasToBlob(c, 'image/webp', 0.8);
    webpSupport = b.type === 'image/webp';
  } catch {
    webpSupport = false;
  }
  return webpSupport;
}

export async function encode(canvas: HTMLCanvasElement, alpha: boolean): Promise<Blob> {
  if (await canEncodeWebp()) return canvasToBlob(canvas, 'image/webp', alpha ? 0.9 : 0.85);
  return alpha ? canvasToBlob(canvas, 'image/png') : canvasToBlob(canvas, 'image/jpeg', 0.86);
}

export function hasTransparency(src: Source): boolean {
  const c = drawToCanvas(src, 96);
  const ctx = c.getContext('2d');
  if (!ctx) return false;
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  let transparent = 0;
  for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 255) < 250) transparent++;
  return transparent > (data.length / 4) * 0.02;
}

export function sampleColors(src: Source): string[] {
  const c = drawToCanvas(src, 64);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  return dominantColors(data, c.width, c.height);
}

export interface ProcessedPhoto {
  photo: Blob;
  thumb: Blob;
  colors: string[];
  /** Source already had transparency (e.g. a subject lifted in the iOS Photos app). */
  isCutout: boolean;
}

export async function processPhoto(file: Blob): Promise<ProcessedPhoto> {
  const img = await decodeImage(file);
  const alpha = hasTransparency(img);
  const photo = await encode(drawToCanvas(img, PHOTO_MAX), alpha);
  const thumb = await encode(drawToCanvas(img, THUMB_MAX), alpha);
  return { photo, thumb, colors: sampleColors(img), isCutout: alpha };
}

/** Builds the display thumbnail + colors for a background-removed cutout. Trims empty margins. */
export async function processCutout(cutout: Blob): Promise<{ cutout: Blob; thumb: Blob; colors: string[] }> {
  const img = await decodeImage(cutout);
  const trimmed = trimTransparent(drawToCanvas(img, PHOTO_MAX));
  const out = await encode(trimmed, true);
  const thumb = await encode(drawToCanvas(trimmed, THUMB_MAX), true);
  return { cutout: out, thumb, colors: sampleColors(trimmed) };
}

/** Crops fully transparent borders (with a small pad) so cutouts fill collage slots. */
export function trimTransparent(canvas: HTMLCanvasElement, pad = 8): HTMLCanvasElement {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;
  const { width, height } = canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return canvas;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  if (w === width && h === height) return canvas;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d')?.drawImage(canvas, minX, minY, w, h, 0, 0, w, h);
  return out;
}
