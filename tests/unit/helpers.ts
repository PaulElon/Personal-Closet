import { ClosetDB } from '../../src/lib/db';
import { setDatabase } from '../../src/lib/repo';

let n = 0;
/** Fresh, isolated IndexedDB (fake-indexeddb) wired into the repo layer. */
export function freshDb(): ClosetDB {
  const db = new ClosetDB(`test-${Date.now()}-${n++}`);
  setDatabase(db);
  return db;
}

export function seededRand(seed = 42): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** RGBA buffer filled with a background color and a centered rectangle of another color. */
export function rgbaImage(
  w: number,
  h: number,
  bg: [number, number, number, number],
  fg: [number, number, number, number],
  frac = 0.5
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4);
  const x0 = Math.floor((w * (1 - frac)) / 2);
  const y0 = Math.floor((h * (1 - frac)) / 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inside = x >= x0 && x < w - x0 && y >= y0 && y < h - y0;
      const c = inside ? fg : bg;
      data.set(c, (y * w + x) * 4);
    }
  }
  return data;
}
