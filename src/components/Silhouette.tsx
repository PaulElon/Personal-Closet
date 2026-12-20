import { hexToRgb, luminance, rgbToHex } from '../lib/colors';
import type { SilhouetteKey } from '../lib/taxonomy';

// Flat garment illustrations (100×100) tinted with the item's color. Used for items added without a
// photo and as placeholders while images load, so the closet never shows empty grey boxes.

const P: Record<SilhouetteKey, string[]> = {
  tshirt: ['M36 14 22 20 8 36l12 9 8-7v48h44V38l8 7 12-9-14-16-14-6c-2 6-8 10-14 10s-12-4-14-10Z'],
  shirt: [
    'M37 13 24 19 14 30 8 82l10 2 8-40v44h48V44l8 40 10-2-6-52-10-11-13-6-13 9-13-9Z',
    'M37 13 50 22 63 13M50 22v64'
  ],
  polo: ['M36 14 22 20 8 36l12 9 8-7v48h44V38l8 7 12-9-14-16-14-6-6 9h-16l-6-9Z', 'M44 23l6 10 6-10'],
  tank: ['M36 12h8c0 8 3 12 6 12s6-4 6-12h8c0 10 4 16 10 22v52H26V34c6-6 10-12 10-22Z'],
  sweater: ['M36 14 22 19 12 30 6 80l10 3 9-38v41h50V44l9 38 10-2-6-50-10-11-14-5c-2 5-7 8-14 8s-12-3-14-8Z', 'M25 80h50'],
  hoodie: [
    'M34 15 22 20 12 31 6 80l10 3 9-38v41h50V44l9 38 10-2-6-49-10-12-12-5c0-5-6-10-16-10S34 9 34 15Z',
    'M38 18c2 7 7 11 12 11s10-4 12-11M40 58h20v14H40z'
  ],
  vest: ['M34 12h10l6 22 6-22h10c0 10 3 16 8 20v54H54l-4-10-4 10H26V32c5-4 8-10 8-20Z'],
  jacket: [
    'M36 12 22 18 12 30 6 82l10 2 9-38v42h50V46l9 38 10-2-6-52-10-12-14-6-6 14-8 70-8-70-6-14Z',
    'M50 26v62'
  ],
  coat: ['M36 10 22 16 12 28 4 86l11 2 9-40v46h52V48l9 40 11-2-8-58-10-12-14-6-6 16-8 76-8-76-6-16Z', 'M50 26v68'],
  blazer: [
    'M36 12 22 18 12 30 6 82l10 2 9-38v42h50V46l9 38 10-2-6-52-10-12-14-6-14 40-14-40Z',
    'M36 12l14 40 14-40M42 30l8 22 8-22'
  ],
  dress: ['M38 8h6c0 6 3 10 6 10s6-4 6-10h6c0 8 2 14 6 18l-6 12 20 52H18l20-52-6-12c4-4 6-10 6-18Z'],
  jumpsuit: ['M36 10h8c0 6 3 10 6 10s6-4 6-10h8c0 8 3 14 7 18v20l4 42H56l-6-38-6 38H29l4-42V28c4-4 7-10 7-18Z'],
  pants: ['M28 8h44l6 82H58l-8-56-8 56H22l6-82Z', 'M28 16h44'],
  shorts: ['M24 18h52l8 50H56l-6-24-6 24H16l8-50Z', 'M24 26h52'],
  skirt: ['M32 16h36l18 64H14l18-64Z', 'M32 24h36'],
  socks: ['M28 8h18v42l14 14c6 6 2 18-8 18-4 0-8-2-11-5L30 66c-2-2-2-5-2-8V8Z', 'M28 18h18'],
  sneaker: [
    'M10 52c0-8 6-12 12-12h12l14 10c6 4 14 5 22 6 10 1 18 6 18 14v6H10V52Z',
    'M10 70h80M36 46l6 8M44 50l4 6M52 54l2 4'
  ],
  boot: ['M30 10h26v40c0 6 6 10 14 12 12 3 20 8 20 16v6H30V10Z', 'M30 76h60M30 22h26'],
  dressshoe: ['M8 60c0-6 4-10 10-10h14c10 0 16 6 28 8 14 2 32 4 32 14v4H8V60Z', 'M8 72h84'],
  heel: ['M14 46c6 0 10 6 18 12 10 8 24 10 40 10h14v6H58c-6 0-10 2-12 8l-2 8h-6l2-12c-6-2-14-6-20-12-4 6-6 14-6 24h-6c0-18 2-30 6-44Z'],
  sandal: ['M8 64c0-6 5-10 12-10h60c7 0 12 4 12 10v6H8v-6Z', 'M30 54c0-10 6-16 14-16s14 6 14 16M62 54c0-6 4-10 8-10'],
  hat: ['M14 66c0-6 16-10 36-10s36 4 36 10-16 10-36 10-36-4-36-10Z', 'M30 60c0-20 8-30 20-30s20 10 20 30', 'M30 56h40'],
  cap: ['M18 64c0-20 14-34 32-34s32 14 32 34H18Z', 'M18 64h-4c0 6 18 8 36 8h44c-4-4-12-8-12-8', 'M50 30v34'],
  beanie: ['M20 70V52c0-18 14-30 30-30s30 12 30 30v18H20Z', 'M18 62h64v14H18z', 'M50 22v-6'],
  glasses: ['M8 46h84', 'M12 46c0 10 6 16 16 16s16-6 16-16H12ZM56 46c0 10 6 16 16 16s16-6 16-16H56Z'],
  sunglasses: ['M8 44h84', 'M12 44c0 12 6 18 16 18s16-6 16-18H12ZM56 44c0 12 6 18 16 18s16-6 16-18H56Z'],
  tie: ['M42 8h16l-4 12 10 52-14 20-14-20 10-52-4-12Z', 'M42 8l8 12 8-12'],
  bowtie: ['M14 34l30 12v8L14 66V34ZM86 34 56 46v8l30 12V34Z', 'M44 44h12v12H44z'],
  scarf: ['M22 18c10 6 46 6 56 0l4 16c-12 6-52 6-64 0l4-16Z', 'M56 30l4 56H44l2-52', 'M44 76h16'],
  belt: ['M6 42h88v16H6z', 'M58 38h16v24H58z', 'M66 50h-14'],
  bag: ['M18 40h64l-6 46H24l-6-46Z', 'M34 40c0-14 6-22 16-22s16 8 16 22'],
  backpack: ['M24 30c0-10 10-16 26-16s26 6 26 16v54c0 4-3 6-6 6H30c-3 0-6-2-6-6V30Z', 'M34 56h32v20H34z', 'M42 14c0-6 4-8 8-8s8 2 8 8'],
  watch: ['M38 8h24l2 22H36l2-22ZM36 70h28l-2 22H38l-2-22Z', 'M50 34a16 16 0 1 0 0 32 16 16 0 1 0 0-32Z', 'M50 42v8l6 4'],
  ring: ['M50 34a22 22 0 1 0 0 44 22 22 0 1 0 0-44Zm0 8a14 14 0 1 1 0 28 14 14 0 1 1 0-28Z', 'M42 30l8-12 8 12'],
  necklace: ['M20 16c0 30 12 50 30 50s30-20 30-50', 'M50 66l-8 10 8 12 8-12-8-10Z'],
  earrings: ['M30 20v12M70 20v12', 'M30 32a10 10 0 1 0 0 20 10 10 0 1 0 0-20ZM70 32a10 10 0 1 0 0 20 10 10 0 1 0 0-20Z'],
  bracelet: ['M50 26c-18 0-32 10-32 24s14 24 32 24 32-10 32-24-14-24-32-24Zm0 8c14 0 24 7 24 16s-10 16-24 16-24-7-24-16 10-16 24-16Z'],
  gloves: ['M30 90V56l-10-18c-2-4 2-8 6-6l8 10V20c0-4 6-4 6 0v18-24c0-4 6-4 6 0v24-20c0-4 6-4 6 0v22-14c0-4 6-4 6 0v40l-4 26H30Z', 'M30 80h28'],
  underwear: ['M14 30h72v10c-8 4-14 12-16 26l-10 2c-4-8-6-12-10-12s-6 4-10 12l-10-2c-2-14-8-22-16-26V30Z'],
  pajamas: ['M36 10 22 16 12 28 8 60l10 2 7-26v26h50V36l7 26 10-2-4-32-10-12-14-6c-2 4-8 8-14 8s-12-4-14-8Z', 'M28 64h44l4 28H58l-8-18-8 18H24l4-28Z'],
  swim: ['M26 22c6 8 14 12 24 12s18-4 24-12l6 4c-4 10-10 16-18 20v8c4 6 10 12 18 14l-4 10c-8-2-16-6-26-6s-18 4-26 6l-4-10c8-2 14-8 18-14v-8c-8-4-14-10-18-20l6-4Z'],
  generic: ['M50 30a7 7 0 1 1 7-7c0 4-7 5-7 10v2', 'M50 35 14 62c-4 3-2 8 3 8h66c5 0 7-5 3-8L50 35Z']
};

// Fill per path: c = item color, d = darker shade, w = translucent highlight, - = outline only.
// Default is ['c', '-', '-', ...]: the first path is the garment, the rest are seams/details.
type Fill = 'c' | 'd' | 'w' | '-';
const FILLS: Partial<Record<SilhouetteKey, Fill[]>> = {
  glasses: ['-', 'w'],
  sunglasses: ['-', 'd'],
  necklace: ['-', 'c'],
  earrings: ['-', 'c'],
  generic: ['-', 'c'],
  hat: ['c', 'c', '-'],
  cap: ['c', 'd', '-'],
  beanie: ['c', 'd', '-'],
  watch: ['d', 'c', '-'],
  backpack: ['c', 'd', '-'],
  belt: ['c', 'd', '-'],
  pajamas: ['c', 'c'],
  bowtie: ['c', 'd'],
  scarf: ['c', 'c', '-']
};
const THICK = new Set<SilhouetteKey>(['glasses', 'sunglasses', 'necklace', 'earrings']);

function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex([r * amount, g * amount, b * amount]);
}

export function Silhouette({ kind, color = '#9aa3b2', className }: { kind: SilhouetteKey; color?: string; className?: string }) {
  const paths = P[kind] ?? P.generic;
  const stroke = luminance(color) < 0.08 ? '#5d6472' : shade(color, 0.62);
  const fills = FILLS[kind] ?? ['c'];
  const fillFor = (f: Fill | undefined) =>
    f === 'c' ? color : f === 'd' ? shade(color, 0.72) : f === 'w' ? 'rgba(255,255,255,0.45)' : 'none';
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      {paths.map((d, i) => (
        <path
          key={i}
          d={d}
          fill={fillFor(fills[i] ?? '-')}
          fillRule="evenodd"
          stroke={stroke}
          strokeWidth={THICK.has(kind) ? 3.2 : 2.2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}
