import { dominantColors } from './colors';

// Browser image pipeline: decode → downscale → encode, plus color sampling.
// iPhone photos can be 48 MP; everything stored is downscaled so a closet of hundreds of items stays small.

// 2048 px keeps knit, weave and print detail sharp on a 3x iPad/iPhone screen when zoomed in;
// thumbnails at 720 px stay crisp at 3x in 240 px grid cells.
export const PHOTO_MAX = 2048;
export const THUMB_MAX = 720;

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

/**
 * Encodes with libwebp compiled to WebAssembly (Apache-2.0, lazy ~300 KB) for browsers whose canvas can't
 * write WebP (all Safari versions through 26.x). Used for transparent cut-outs, where the PNG fallback is
 * typically 5–10x larger. Returns null if the encoder can't load (e.g. offline before first use).
 */
async function encodeWebpWasm(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const { default: encodeWebp } = await import('@jsquash/webp/encode');
    // Lossless alpha keeps cut-out edges exact; sharp YUV avoids color bleed along fabric edges.
    const buf = await encodeWebp(pixels, { quality, alpha_quality: 100, use_sharp_yuv: 1, method: 4 });
    return new Blob([buf], { type: 'image/webp' });
  } catch {
    return null;
  }
}

export async function encode(canvas: HTMLCanvasElement, alpha: boolean): Promise<Blob> {
  if (await canEncodeWebp()) return canvasToBlob(canvas, 'image/webp', alpha ? 0.9 : 0.86);
  if (alpha) return (await encodeWebpWasm(canvas, 90)) ?? canvasToBlob(canvas, 'image/png');
  return canvasToBlob(canvas, 'image/jpeg', 0.88);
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
  // Read the full-resolution image once (a 48 MP photo is ~190 MB decoded); everything else is derived
  // from the 2048 px canvas (review M13).
  const large = drawToCanvas(img, PHOTO_MAX);
  img.removeAttribute('src');
  try {
    const alpha = hasTransparency(large);
    const photo = await encode(large, alpha);
    const thumb = await encode(drawToCanvas(large, THUMB_MAX), alpha);
    return { photo, thumb, colors: sampleColors(large), isCutout: alpha };
  } finally {
    // Safari keeps canvas memory until the canvas shrinks; free it now rather than at garbage collection.
    large.width = large.height = 0;
  }
}

/** Poster size: sharp in the lookbook mirror on a Retina iPad (review L11). */
export const POSTER_W = 900;
export const POSTER_H = 1200;

/** Re-encodes a rendered PNG poster as WebP (alpha kept); several times smaller with no visible loss. */
export async function compressPoster(png: Blob): Promise<Blob> {
  const img = await decodeImage(png);
  return encode(drawToCanvas(img, Math.max(POSTER_W, POSTER_H)), true);
}

/** Builds the display thumbnail + colors for a background-removed cutout. Trims empty margins. */
export async function processCutout(cutout: Blob): Promise<{ cutout: Blob; thumb: Blob; colors: string[] }> {
  const img = await decodeImage(cutout);
  const trimmed = trimTransparent(drawToCanvas(img, PHOTO_MAX));
  const ctx = trimmed.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    const pixels = ctx.getImageData(0, 0, trimmed.width, trimmed.height);
    decontaminateEdges(pixels.data, trimmed.width, trimmed.height);
    ctx.putImageData(pixels, 0, 0);
  }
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

/**
 * Removes the background-colored halo from soft cut-out edges. A pixel with partial alpha still carries the
 * old background in its RGB (observed = α·garment + (1−α)·background), so on a new backdrop it shows a fringe.
 * We estimate the garment color at each edge pixel by growing the colors of fully opaque neighbors outward
 * (layer by layer, up to `radius` px), then blend toward that estimate: low-alpha pixels take mostly the
 * estimate, near-opaque pixels keep most of their own texture. Fully transparent pixels are left alone.
 * Mutates `data` (RGBA). Works only on the edge band, so it stays fast on 2048 px images.
 */
export function decontaminateEdges(data: Uint8ClampedArray, width: number, height: number, radius = 6): void {
  const n = width * height;
  const OPAQUE = 250;
  // 0 = no estimate, 1 = estimate known (opaque source or assigned in an earlier layer).
  const known = new Uint8Array(n);
  const est = new Uint8ClampedArray(n * 3);
  let frontier: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = data[i * 4 + 3]!;
    if (a >= OPAQUE) {
      known[i] = 1;
      est[i * 3] = data[i * 4]!;
      est[i * 3 + 1] = data[i * 4 + 1]!;
      est[i * 3 + 2] = data[i * 4 + 2]!;
    }
  }
  // Seed: soft pixels touching an opaque pixel.
  const isSoft = (i: number) => {
    const a = data[i * 4 + 3]!;
    return a > 0 && a < OPAQUE;
  };
  const neighbors = (i: number, cb: (j: number) => void) => {
    const x = i % width;
    const y = (i - x) / width;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx;
        if ((dx === 0 && dy === 0) || xx < 0 || xx >= width) continue;
        cb(yy * width + xx);
      }
    }
  };
  for (let i = 0; i < n; i++) {
    if (!isSoft(i)) continue;
    let touches = false;
    neighbors(i, (j) => {
      if (data[j * 4 + 3]! >= OPAQUE) touches = true;
    });
    if (touches) frontier.push(i);
  }
  const queued = new Uint8Array(n);
  for (const i of frontier) queued[i] = 1;
  for (let layer = 0; layer < radius && frontier.length; layer++) {
    const assigned: number[] = [];
    for (const i of frontier) {
      let r = 0;
      let g = 0;
      let b = 0;
      let c = 0;
      neighbors(i, (j) => {
        if (!known[j]) return;
        r += est[j * 3]!;
        g += est[j * 3 + 1]!;
        b += est[j * 3 + 2]!;
        c++;
      });
      if (!c) continue;
      est[i * 3] = r / c;
      est[i * 3 + 1] = g / c;
      est[i * 3 + 2] = b / c;
      assigned.push(i);
    }
    const next: number[] = [];
    for (const i of assigned) {
      known[i] = 1;
      const a = data[i * 4 + 3]! / 255;
      const keep = a * a; // how much of the observed color to keep
      for (let k = 0; k < 3; k++) data[i * 4 + k] = est[i * 3 + k]! * (1 - keep) + data[i * 4 + k]! * keep;
      neighbors(i, (j) => {
        if (!queued[j] && isSoft(j)) {
          queued[j] = 1;
          next.push(j);
        }
      });
    }
    frontier = next;
  }
}
