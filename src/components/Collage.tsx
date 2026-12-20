import { memo, type CSSProperties, type ReactNode } from 'react';
import { useBlobUrl } from '../lib/hooks';
import { categoryOf } from '../lib/taxonomy';
import type { Item, OutfitPiece, SlotId } from '../lib/types';
import { Silhouette } from './Silhouette';

// Flat-lay composition of an outfit, laid out like clothes on a bed: head at the top, shoes at the
// bottom, accessories around the edges. Percent-based so it scales from a grid thumbnail to full screen.

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
}

const ZONES: Record<SlotId, Box> = {
  headwear: { x: 36, y: 1, w: 28, h: 15, z: 4 },
  eyewear: { x: 67, y: 4, w: 24, h: 11, z: 5 },
  neckwear: { x: 5, y: 14, w: 20, h: 28, z: 6 },
  outerwear: { x: 16, y: 15, w: 48, h: 38, z: 1 },
  midlayer: { x: 26, y: 17, w: 46, h: 35, z: 2 },
  top: { x: 34, y: 16, w: 46, h: 35, z: 3 },
  onepiece: { x: 27, y: 14, w: 46, h: 62, z: 3 },
  bottom: { x: 30, y: 49, w: 40, h: 34, z: 2 },
  belt: { x: 72, y: 50, w: 24, h: 10, z: 5 },
  legwear: { x: 4, y: 74, w: 20, h: 18, z: 4 },
  footwear: { x: 33, y: 82, w: 34, h: 17, z: 4 },
  bag: { x: 72, y: 62, w: 25, h: 23, z: 6 },
  jewelry: { x: 4, y: 45, w: 19, h: 26, z: 6 },
  handwear: { x: 76, y: 22, w: 20, h: 18, z: 5 },
  extras: { x: 76, y: 86, w: 20, h: 13, z: 5 }
};

/** When only one torso layer is worn, it takes the centered position. */
function zoneFor(slot: SlotId, slotsPresent: Set<SlotId>): Box {
  const torso = (['outerwear', 'midlayer', 'top'] as SlotId[]).filter((s) => slotsPresent.has(s));
  if (torso.length === 1 && torso[0] === slot) return { x: 27, y: 15, w: 46, h: 36, z: 3 };
  if (torso.length === 2 && torso.includes(slot)) {
    const first = torso[0] === slot;
    return first ? { x: 18, y: 15, w: 47, h: 37, z: 2 } : { x: 37, y: 17, w: 45, h: 35, z: 3 };
  }
  return ZONES[slot];
}

const Piece = memo(function Piece({ item, box, index, count }: { item: Item; box: Box; index: number; count: number }) {
  const cut = !!item.cutoutBlobId;
  const url = useBlobUrl(item.thumbBlobId ?? item.cutoutBlobId ?? item.photoBlobId);
  // Several items in one zone (e.g. watch + ring): stack them vertically inside the zone.
  const h = box.h / count;
  const style: CSSProperties = {
    left: `${box.x}%`,
    top: `${box.y + h * index}%`,
    width: `${box.w}%`,
    height: `${h}%`,
    zIndex: box.z
  };
  return (
    <div className="collage-piece" style={style} data-slot-piece={item.id}>
      {url ? (
        cut ? (
          <img className="cut" src={url} alt={item.name} draggable={false} />
        ) : (
          <img className="photo" src={url} alt={item.name} draggable={false} />
        )
      ) : (
        <Silhouette kind={categoryOf(item.category).silhouette} color={item.colors[0]} />
      )}
    </div>
  );
});

export function Collage({
  pieces,
  items,
  className = '',
  label,
  empty
}: {
  pieces: OutfitPiece[];
  items: Map<string, Item>;
  className?: string;
  label?: string;
  empty?: ReactNode;
}) {
  const resolved = pieces.map((p) => ({ ...p, item: items.get(p.itemId) })).filter((p): p is OutfitPiece & { item: Item } => !!p.item);
  const present = new Set(resolved.map((p) => p.slot));
  const bySlot = new Map<SlotId, Item[]>();
  for (const p of resolved) bySlot.set(p.slot, [...(bySlot.get(p.slot) ?? []), p.item]);
  return (
    <div className={`collage ${className}`} role="img" aria-label={label ?? resolved.map((p) => p.item.name).join(', ')}>
      {resolved.length === 0 && empty}
      {[...bySlot.entries()].map(([slot, list]) => {
        const box = zoneFor(slot, present);
        return list.map((item, i) => <Piece key={`${slot}-${item.id}`} item={item} box={box} index={i} count={list.length} />);
      })}
    </div>
  );
}
