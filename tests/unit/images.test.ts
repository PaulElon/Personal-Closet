import { describe, expect, it } from 'vitest';
import { decontaminateEdges, fitWithin } from '../../src/lib/images';

function strip(pixels: [number, number, number, number][]): Uint8ClampedArray {
  return new Uint8ClampedArray(pixels.flat());
}

describe('decontaminateEdges', () => {
  it('replaces the background color in soft edge pixels with the garment color', () => {
    // A red garment on a white background, with a soft (alpha 128) edge pixel that is half white.
    const data = strip([
      [200, 20, 20, 255],
      [200, 20, 20, 255],
      [228, 138, 138, 128],
      [255, 255, 255, 40],
      [255, 255, 255, 0]
    ]);
    decontaminateEdges(data, 5, 1);
    // Edge pixel is now mostly red instead of pink, alpha untouched.
    expect(data[8]).toBeGreaterThan(195);
    expect(data[9]).toBeLessThan(60);
    expect(data[11]).toBe(128);
    // The faint pixel two steps out also takes the garment color.
    expect(data[13]).toBeLessThan(40);
    // Fully transparent and fully opaque pixels are not changed.
    expect([...data.slice(16, 20)]).toEqual([255, 255, 255, 0]);
    expect([...data.slice(0, 4)]).toEqual([200, 20, 20, 255]);
  });

  it('leaves soft pixels far from any opaque pixel alone', () => {
    const data = strip(Array.from({ length: 12 }, (_, i) => (i === 0 ? [0, 0, 255, 255] : [255, 255, 255, 100]) as [number, number, number, number]));
    decontaminateEdges(data, 12, 1, 3);
    expect([...data.slice(4 * 11, 4 * 12)]).toEqual([255, 255, 255, 100]);
    expect(data[4 * 1 + 2]).toBe(255);
    expect(data[4 * 1]).toBeLessThan(255);
  });
});

describe('fitWithin', () => {
  it('scales the long side down to the limit and never up', () => {
    expect(fitWithin(4032, 3024, 2048)).toEqual({ w: 2048, h: 1536 });
    expect(fitWithin(800, 600, 2048)).toEqual({ w: 800, h: 600 });
  });
});
