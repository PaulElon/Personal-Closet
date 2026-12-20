// Color utilities: hex <-> rgb <-> Lab, nearest clothing color name, and dominant-color extraction
// from raw RGBA pixels (pure functions so they're unit-testable without a canvas).

export type RGB = [number, number, number];
type Lab = [number, number, number];

export const NAMED_COLORS: readonly { name: string; hex: string }[] = [
  { name: 'Black', hex: '#111111' },
  { name: 'Charcoal', hex: '#36393f' },
  { name: 'Gray', hex: '#808285' },
  { name: 'Light gray', hex: '#c5c7c9' },
  { name: 'White', hex: '#f7f7f5' },
  { name: 'Ivory', hex: '#f1ead8' },
  { name: 'Cream', hex: '#efe2c2' },
  { name: 'Beige', hex: '#d9c7a7' },
  { name: 'Tan', hex: '#c19a6b' },
  { name: 'Khaki', hex: '#b5a77c' },
  { name: 'Camel', hex: '#b5824f' },
  { name: 'Brown', hex: '#7a4e2d' },
  { name: 'Chocolate', hex: '#4b2e1f' },
  { name: 'Navy', hex: '#1f2a44' },
  { name: 'Blue', hex: '#2e5fa8' },
  { name: 'Royal blue', hex: '#2747c2' },
  { name: 'Sky blue', hex: '#8ab8e6' },
  { name: 'Denim', hex: '#4a6b8f' },
  { name: 'Teal', hex: '#1f7a7a' },
  { name: 'Turquoise', hex: '#3cc0c0' },
  { name: 'Green', hex: '#2f8a46' },
  { name: 'Forest green', hex: '#24452f' },
  { name: 'Olive', hex: '#6b6b2f' },
  { name: 'Sage', hex: '#9aab8a' },
  { name: 'Mint', hex: '#a8e0c4' },
  { name: 'Yellow', hex: '#f2d43c' },
  { name: 'Mustard', hex: '#c99a2e' },
  { name: 'Gold', hex: '#c8a14a' },
  { name: 'Orange', hex: '#e57a2e' },
  { name: 'Rust', hex: '#a3471f' },
  { name: 'Red', hex: '#c42b2b' },
  { name: 'Burgundy', hex: '#6d1f2e' },
  { name: 'Pink', hex: '#f0a5bd' },
  { name: 'Blush', hex: '#e8c3c0' },
  { name: 'Hot pink', hex: '#e0407f' },
  { name: 'Coral', hex: '#f07a68' },
  { name: 'Purple', hex: '#6a3d9a' },
  { name: 'Lavender', hex: '#b9a6dd' },
  { name: 'Plum', hex: '#5a2a4f' },
  { name: 'Silver', hex: '#b8bcc2' }
];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '').trim();
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function srgbToLinear(v: number): number {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function rgbToLab([r, g, b]: RGB): Lab {
  const R = srgbToLinear(r);
  const G = srgbToLinear(g);
  const B = srgbToLinear(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function deltaE(a: Lab, b: Lab): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

const NAMED_LAB = NAMED_COLORS.map((c) => ({ ...c, lab: rgbToLab(hexToRgb(c.hex)) }));

export function nearestColorName(hex: string): string {
  const lab = rgbToLab(hexToRgb(hex));
  let best = NAMED_LAB[0];
  let bestD = Infinity;
  for (const c of NAMED_LAB) {
    const d = deltaE(lab, c.lab);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best?.name ?? 'Gray';
}

/** Relative luminance (0..1) for choosing readable text on a swatch. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

/** Tiny deterministic PRNG (mulberry32) so color extraction is reproducible. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Dominant garment colors from RGBA pixels.
 * - Transparent pixels (cutouts) are ignored.
 * - For opaque photos, pixels close to the average border color (the likely background) are ignored.
 * Returns up to `max` hex colors, largest share first, each covering at least `minShare` of the garment.
 */
export function dominantColors(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  { k = 4, max = 3, minShare = 0.08 }: { k?: number; max?: number; minShare?: number } = {}
): string[] {
  const n = width * height;
  if (n === 0 || data.length < n * 4) return [];
  let transparent = 0;
  for (let i = 0; i < n; i++) if ((data[i * 4 + 3] ?? 255) < 128) transparent++;
  const hasAlpha = transparent > n * 0.02;

  let bg: Lab | null = null;
  if (!hasAlpha) {
    let r = 0;
    let g = 0;
    let b = 0;
    let c = 0;
    for (let x = 0; x < width; x++) {
      for (const y of [0, height - 1]) {
        const i = (y * width + x) * 4;
        r += data[i] ?? 0;
        g += data[i + 1] ?? 0;
        b += data[i + 2] ?? 0;
        c++;
      }
    }
    for (let y = 0; y < height; y++) {
      for (const x of [0, width - 1]) {
        const i = (y * width + x) * 4;
        r += data[i] ?? 0;
        g += data[i + 1] ?? 0;
        b += data[i + 2] ?? 0;
        c++;
      }
    }
    bg = rgbToLab([r / c, g / c, b / c]);
  }

  const samples: Lab[] = [];
  const sampleRgb: RGB[] = [];
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if ((data[o + 3] ?? 255) < 128) continue;
    const rgb: RGB = [data[o] ?? 0, data[o + 1] ?? 0, data[o + 2] ?? 0];
    const lab = rgbToLab(rgb);
    if (bg && deltaE(lab, bg) < 14) continue;
    samples.push(lab);
    sampleRgb.push(rgb);
  }
  if (samples.length === 0) return [];

  // k-means++ init
  const rand = rng(1234);
  const kk = Math.min(k, samples.length);
  const centers: Lab[] = [samples[Math.floor(rand() * samples.length)] as Lab];
  while (centers.length < kk) {
    const d2 = samples.map((s) => Math.min(...centers.map((c) => deltaE(s, c) ** 2)));
    const total = d2.reduce((a, b) => a + b, 0);
    if (total === 0) break;
    let pick = rand() * total;
    let idx = 0;
    for (; idx < d2.length - 1; idx++) {
      pick -= d2[idx] ?? 0;
      if (pick <= 0) break;
    }
    centers.push(samples[idx] as Lab);
  }

  const assign = new Int32Array(samples.length);
  for (let iter = 0; iter < 12; iter++) {
    for (let s = 0; s < samples.length; s++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = deltaE(samples[s] as Lab, centers[c] as Lab);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      assign[s] = best;
    }
    for (let c = 0; c < centers.length; c++) {
      let l = 0;
      let a = 0;
      let b = 0;
      let cnt = 0;
      for (let s = 0; s < samples.length; s++) {
        if (assign[s] !== c) continue;
        const v = samples[s] as Lab;
        l += v[0];
        a += v[1];
        b += v[2];
        cnt++;
      }
      if (cnt) centers[c] = [l / cnt, a / cnt, b / cnt];
    }
  }

  // Average in RGB per cluster for an accurate swatch.
  const clusters = centers.map(() => ({ r: 0, g: 0, b: 0, count: 0 }));
  for (let s = 0; s < samples.length; s++) {
    const cl = clusters[assign[s] ?? 0];
    const rgb = sampleRgb[s] as RGB;
    if (!cl) continue;
    cl.r += rgb[0];
    cl.g += rgb[1];
    cl.b += rgb[2];
    cl.count++;
  }
  const ranked = clusters
    .filter((c) => c.count > 0)
    .map((c) => ({ rgb: [c.r / c.count, c.g / c.count, c.b / c.count] as RGB, share: c.count / samples.length }))
    .sort((a, b) => b.share - a.share);

  const out: { rgb: RGB; share: number }[] = [];
  for (const c of ranked) {
    if (c.share < minShare && out.length > 0) continue;
    const near = out.find((o) => deltaE(rgbToLab(o.rgb), rgbToLab(c.rgb)) < 10);
    if (near) {
      near.share += c.share;
      continue;
    }
    out.push({ ...c });
    if (out.length >= max) break;
  }
  return out.map((c) => rgbToHex(c.rgb));
}
