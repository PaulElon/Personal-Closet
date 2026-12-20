import { describe, expect, it } from 'vitest';
import { dominantColors, hexToRgb, luminance, nearestColorName, rgbToHex } from '../../src/lib/colors';
import { suggestItemName, suggestOutfitName } from '../../src/lib/naming';
import { rgbaImage } from './helpers';

describe('colors', () => {
  it('converts hex both ways', () => {
    expect(hexToRgb('#1f2a44')).toEqual([31, 42, 68]);
    expect(hexToRgb('fff')).toEqual([255, 255, 255]);
    expect(rgbToHex([31, 42, 68])).toBe('#1f2a44');
    expect(rgbToHex([300, -5, 12.4])).toBe('#ff000c');
  });

  it('names clothing colors', () => {
    expect(nearestColorName('#1d2842')).toBe('Navy');
    expect(nearestColorName('#000000')).toBe('Black');
    expect(nearestColorName('#ffffff')).toBe('White');
    expect(nearestColorName('#c22a2a')).toBe('Red');
  });

  it('luminance orders dark below light', () => {
    expect(luminance('#000')).toBeLessThan(luminance('#fff'));
  });

  it('finds the garment color on a plain photo background', () => {
    const img = rgbaImage(40, 40, [240, 240, 238, 255], [200, 30, 30, 255], 0.6);
    const colors = dominantColors(img, 40, 40);
    expect(colors.length).toBeGreaterThan(0);
    expect(nearestColorName(colors[0] as string)).toBe('Red');
  });

  it('ignores transparent pixels in cutouts', () => {
    const img = rgbaImage(40, 40, [0, 0, 0, 0], [30, 60, 170, 255], 0.5);
    const colors = dominantColors(img, 40, 40);
    expect(colors).toHaveLength(1);
    expect(['Blue', 'Royal blue', 'Denim']).toContain(nearestColorName(colors[0] as string));
  });

  it('returns nothing for empty input', () => {
    expect(dominantColors(new Uint8ClampedArray(0), 0, 0)).toEqual([]);
    expect(dominantColors(rgbaImage(8, 8, [0, 0, 0, 0], [0, 0, 0, 0]), 8, 8)).toEqual([]);
  });
});

describe('naming', () => {
  it('suggests item names from color + category', () => {
    expect(suggestItemName('hoodie', ['#1d2842'])).toBe('Navy hoodie');
    expect(suggestItemName('t-shirt', [])).toBe('T-shirt');
    expect(suggestItemName('joggers', ['#111111'])).toBe('Black joggers');
  });

  it('suggests outfit names', () => {
    expect(suggestOutfitName([])).toBe('New outfit');
    expect(suggestOutfitName(['A'])).toBe('A');
    expect(suggestOutfitName(['A', 'B'])).toBe('A + B');
    expect(suggestOutfitName(['A', 'B', 'C', 'D'])).toBe('A + B + 2 more');
  });
});
