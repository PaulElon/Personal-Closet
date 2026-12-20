import { describe, expect, it } from 'vitest';
import {
  describeMissing,
  groupBySlot,
  hasConflict,
  itemsForPerson,
  piecesToSelection,
  selectionToPieces,
  setSlot,
  shuffle,
  toggleInSlot
} from '../../src/lib/outfit';
import type { Item } from '../../src/lib/types';
import { seededRand } from './helpers';

let seq = 0;
function item(category: string, extra: Partial<Item> = {}): Item {
  seq++;
  return {
    id: `i${seq}`,
    ownerId: 'p1',
    name: `${category} ${seq}`,
    category,
    colors: [],
    seasons: [],
    occasions: [],
    tags: [],
    favorite: false,
    wearCount: 0,
    createdAt: 0,
    updatedAt: 0,
    ...extra
  };
}

describe('selection rules', () => {
  it('a dress replaces top and bottom, and vice versa', () => {
    let sel = setSlot({}, 'top', 't');
    sel = setSlot(sel, 'bottom', 'b');
    sel = setSlot(sel, 'onepiece', 'd');
    expect(sel).toEqual({ onepiece: ['d'] });
    sel = setSlot(sel, 'top', 't2');
    expect(sel).toEqual({ top: ['t2'] });
  });

  it('clears a slot with null', () => {
    expect(setSlot({ top: ['t'] }, 'top', null)).toEqual({});
  });

  it('multi slots toggle membership; single slots replace', () => {
    let sel = toggleInSlot({}, 'jewelry', 'watch');
    sel = toggleInSlot(sel, 'jewelry', 'ring');
    expect(sel.jewelry).toEqual(['watch', 'ring']);
    sel = toggleInSlot(sel, 'jewelry', 'watch');
    expect(sel.jewelry).toEqual(['ring']);
    sel = toggleInSlot(sel, 'jewelry', 'ring');
    expect(sel.jewelry).toBeUndefined();
    expect(toggleInSlot({ top: ['a'] }, 'top', 'b')).toEqual({ top: ['b'] });
  });

  it('round-trips pieces in dressing order', () => {
    const pieces = selectionToPieces({ footwear: ['s'], top: ['t'], headwear: ['h'], jewelry: ['w', 'r'] });
    expect(pieces.map((p) => p.slot)).toEqual(['headwear', 'top', 'footwear', 'jewelry', 'jewelry']);
    expect(piecesToSelection(pieces)).toEqual({ headwear: ['h'], top: ['t'], footwear: ['s'], jewelry: ['w', 'r'] });
  });

  it('detects conflicting imported outfits', () => {
    expect(hasConflict({ onepiece: ['d'], top: ['t'] })).toBe(true);
    expect(hasConflict({ top: ['t'], bottom: ['b'] })).toBe(false);
  });
});

describe('closet scoping', () => {
  it('shows a person their own items plus shared ones', () => {
    const mine = item('hat');
    const shared = item('scarf', { ownerId: 'shared' });
    const theirs = item('cap', { ownerId: 'p2' });
    const gone = item('belt', { deleted: true });
    expect(itemsForPerson([mine, shared, theirs, gone], 'p1').map((i) => i.id)).toEqual([mine.id, shared.id]);
    expect(itemsForPerson([mine, shared, theirs, gone], null)).toHaveLength(3);
  });
});

describe('shuffle', () => {
  const closet = [
    item('t-shirt'),
    item('button-up'),
    item('jeans'),
    item('chinos'),
    item('sneakers'),
    item('boots'),
    item('dress'),
    item('hoodie'),
    item('coat'),
    item('cap'),
    item('belt'),
    item('socks'),
    item('watch')
  ];
  const bySlot = groupBySlot(closet);

  it('always produces a wearable core (dress, or top + bottom) and shoes', () => {
    const rand = seededRand(7);
    for (let n = 0; n < 200; n++) {
      const sel = shuffle({}, bySlot, { rand });
      expect(hasConflict(sel)).toBe(false);
      const core = !!sel.onepiece?.length || (!!sel.top?.length && !!sel.bottom?.length);
      expect(core).toBe(true);
      expect(sel.footwear?.length).toBe(1);
      if (sel.belt) expect(sel.bottom?.length).toBe(1);
    }
  });

  it('with dresses and skirts but no usable tops, always picks a dress (review M1)', () => {
    const noTops = groupBySlot([item('dress'), item('dress'), item('skirt'), item('skirt'), item('sneakers'), item('t-shirt', { inLaundry: true })]);
    const rand = seededRand(11);
    for (let n = 0; n < 500; n++) {
      const sel = shuffle({}, noTops, { rand });
      expect(sel.onepiece?.length).toBe(1);
      expect(sel.bottom).toBeUndefined();
    }
  });

  it('keeps locked rails, including a locked empty rail', () => {
    const rand = seededRand(3);
    const start = { top: [closet[1]!.id], bottom: [closet[3]!.id] };
    for (let n = 0; n < 50; n++) {
      const sel = shuffle(start, bySlot, { rand, locked: { top: true, headwear: true } });
      expect(sel.top).toEqual(start.top);
      expect(sel.onepiece).toBeUndefined();
      expect(sel.headwear).toBeUndefined();
    }
  });

  it('a locked dress prevents top and bottom', () => {
    const dress = closet.find((i) => i.category === 'dress')!;
    const sel = shuffle({ onepiece: [dress.id] }, bySlot, { rand: seededRand(1), locked: { onepiece: true } });
    expect(sel.onepiece).toEqual([dress.id]);
    expect(sel.top).toBeUndefined();
    expect(sel.bottom).toBeUndefined();
  });

  it('skips laundry and out-of-season items', () => {
    const tops = [item('t-shirt', { inLaundry: true }), item('t-shirt', { seasons: ['winter'] }), item('t-shirt', { seasons: ['summer'] })];
    const by = groupBySlot([...tops, item('jeans')]);
    const rand = seededRand(11);
    for (let n = 0; n < 50; n++) {
      const sel = shuffle({}, by, { rand, season: 'summer' });
      expect(sel.top).toEqual([tops[2]!.id]);
    }
  });

  it('explains what is missing', () => {
    expect(describeMissing({}, groupBySlot([]))).toMatch(/Add a top or a dress/);
    expect(describeMissing({}, bySlot)).toBe('Pick a top.');
    expect(describeMissing({ top: ['x'] }, bySlot)).toBe('Pick a bottom.');
    expect(describeMissing({ onepiece: ['d'] }, bySlot)).toBeNull();
  });
});
