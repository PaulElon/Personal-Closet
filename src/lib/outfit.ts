import { EXCLUSIVE_WITH, SLOTS, SLOT_BY_ID, slotOfCategory } from './taxonomy';
import type { Id, Item, OutfitPiece, Season, Selection, SlotId } from './types';

export const BUILDER_SLOTS: SlotId[] = SLOTS.filter((s) => s.inBuilder).map((s) => s.id);
const SLOT_ORDER = new Map(SLOTS.map((s, i) => [s.id, i]));

export function itemsForPerson(items: Item[], personId: Id | null): Item[] {
  return items.filter((i) => !i.deleted && (personId === null || i.ownerId === personId || i.ownerId === 'shared'));
}

export function groupBySlot(items: Item[]): Record<SlotId, Item[]> {
  const out = Object.fromEntries(SLOTS.map((s) => [s.id, [] as Item[]])) as Record<SlotId, Item[]>;
  for (const i of items) out[slotOfCategory(i.category)].push(i);
  return out;
}

export function piecesToSelection(pieces: OutfitPiece[]): Selection {
  const sel: Selection = {};
  for (const p of pieces) (sel[p.slot] ??= []).push(p.itemId);
  return sel;
}

export function selectionToPieces(sel: Selection): OutfitPiece[] {
  return (Object.keys(sel) as SlotId[])
    .sort((a, b) => (SLOT_ORDER.get(a) ?? 0) - (SLOT_ORDER.get(b) ?? 0))
    .flatMap((slot) => (sel[slot] ?? []).map((itemId) => ({ slot, itemId })));
}

export function selectedIds(sel: Selection): Id[] {
  return selectionToPieces(sel).map((p) => p.itemId);
}

/** Clears slots that can't be worn together with `slot` (a dress replaces top + bottom and vice versa). */
function clearConflicts(sel: Selection, slot: SlotId): Selection {
  const next = { ...sel };
  for (const other of EXCLUSIVE_WITH[slot] ?? []) delete next[other];
  return next;
}

/** Single-choice slot: set or clear. */
export function setSlot(sel: Selection, slot: SlotId, itemId: Id | null): Selection {
  if (itemId === null) {
    const next = { ...sel };
    delete next[slot];
    return next;
  }
  return { ...clearConflicts(sel, slot), [slot]: [itemId] };
}

/** Multi-choice slot (jewelry, neckwear, extras): toggle membership. */
export function toggleInSlot(sel: Selection, slot: SlotId, itemId: Id): Selection {
  const current = sel[slot] ?? [];
  if (current.includes(itemId)) {
    const rest = current.filter((x) => x !== itemId);
    const next = { ...sel };
    if (rest.length) next[slot] = rest;
    else delete next[slot];
    return next;
  }
  if (!SLOT_BY_ID[slot].multi) return setSlot(sel, slot, itemId);
  return { ...clearConflicts(sel, slot), [slot]: [...current, itemId] };
}

/** True when the selection breaks the dress-vs-top/bottom rule (e.g. from an imported outfit). */
export function hasConflict(sel: Selection): boolean {
  return !!sel.onepiece?.length && (!!sel.top?.length || !!sel.bottom?.length);
}

export function currentSeason(d: Date = new Date()): Season {
  const m = d.getMonth();
  if (m <= 1 || m === 11) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'fall';
}

export interface ShuffleOptions {
  locked?: Partial<Record<SlotId, boolean>>;
  season?: Season | null;
  rand?: () => number;
}

/** Chance that shuffle adds an optional slot when items exist for it. */
const OPTIONAL_CHANCE: Partial<Record<SlotId, number>> = {
  midlayer: 0.4,
  outerwear: 0.45,
  headwear: 0.3,
  eyewear: 0.3,
  neckwear: 0.2,
  belt: 0.5,
  legwear: 0.7,
  bag: 0.35,
  jewelry: 0.5,
  handwear: 0.1
};

/**
 * "Clueless closet" shuffle: keeps locked rails, then builds a wearable outfit — either a one-piece or a
 * top + bottom, shoes when available, and a sprinkle of optional layers/accessories. Items in the laundry
 * and (optionally) out-of-season items are skipped.
 */
export function shuffle(sel: Selection, bySlot: Record<SlotId, Item[]>, opts: ShuffleOptions = {}): Selection {
  const rand = opts.rand ?? Math.random;
  const locked = opts.locked ?? {};
  const pool = (slot: SlotId) =>
    (bySlot[slot] ?? []).filter(
      (i) => !i.inLaundry && (!opts.season || i.seasons.length === 0 || i.seasons.includes(opts.season))
    );
  const pick = (slot: SlotId): Id | undefined => {
    const p = pool(slot);
    return p.length ? p[Math.floor(rand() * p.length)]?.id : undefined;
  };

  const next: Selection = {};
  for (const slot of BUILDER_SLOTS) if (locked[slot] && sel[slot]?.length) next[slot] = [...(sel[slot] ?? [])];

  const lockedOnepiece = !!next.onepiece?.length;
  const lockedTopOrBottom = !!next.top?.length || !!next.bottom?.length;
  const ones = pool('onepiece').length;
  const tops = pool('top').length;
  let useOnepiece: boolean;
  if (lockedOnepiece) useOnepiece = true;
  else if (lockedTopOrBottom || locked.onepiece) useOnepiece = false;
  // No tops available (none owned, all in the laundry or out of season): a dress is the only way to get a
  // wearable core (review M1).
  else if (tops === 0) useOnepiece = ones > 0;
  else useOnepiece = ones > 0 && rand() < (ones / (ones + tops)) * 0.8;

  const fill = (slot: SlotId) => {
    if (locked[slot]) return;
    const id = pick(slot);
    if (id) next[slot] = [id];
  };

  if (useOnepiece) {
    fill('onepiece');
    if (!next.onepiece?.length) {
      fill('top');
      fill('bottom');
    } else {
      if (!locked.top) delete next.top;
      if (!locked.bottom) delete next.bottom;
    }
  } else {
    fill('top');
    fill('bottom');
    if (!locked.onepiece) delete next.onepiece;
    // Locked bottom but no top could be found: fall back to a one-piece only if nothing locks top/bottom.
    if (!next.top?.length && !lockedTopOrBottom && !locked.onepiece && ones > 0) {
      fill('onepiece');
      if (next.onepiece?.length) delete next.bottom;
    }
  }
  fill('footwear');

  for (const [slot, chance] of Object.entries(OPTIONAL_CHANCE) as [SlotId, number][]) {
    if (locked[slot]) continue;
    if (slot === 'belt' && !next.bottom?.length) continue;
    if (slot === 'legwear' && !next.footwear?.length) continue;
    if (rand() < chance) fill(slot);
  }
  return next;
}

export function describeMissing(sel: Selection, bySlot: Record<SlotId, Item[]>): string | null {
  const hasCore = !!sel.onepiece?.length || (!!sel.top?.length && !!sel.bottom?.length);
  if (hasCore) return null;
  if (!bySlot.top.length && !bySlot.onepiece.length) return 'Add a top or a dress to your closet to build outfits.';
  if (!sel.onepiece?.length && !sel.top?.length) return 'Pick a top.';
  if (!sel.onepiece?.length && !sel.bottom?.length) return bySlot.bottom.length ? 'Pick a bottom.' : null;
  return null;
}
