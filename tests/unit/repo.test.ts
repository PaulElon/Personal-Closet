import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearDay,
  collectGarbage,
  createItem,
  createPerson,
  deleteItems,
  deleteOutfit,
  deletePerson,
  getSetting,
  listItems,
  listOutfits,
  listPeople,
  listWear,
  logWear,
  putBlob,
  removeWear,
  saveOutfit,
  setSetting,
  updateItem
} from '../../src/lib/repo';
import type { ClosetDB } from '../../src/lib/db';
import { freshDb } from './helpers';

let db: ClosetDB;
beforeEach(() => {
  db = freshDb();
});

describe('people', () => {
  it('creates people in order with a mannequin until a model is uploaded', async () => {
    const a = await createPerson('Paul');
    const b = await createPerson('  ');
    const people = await listPeople();
    expect(people.map((p) => p.id)).toEqual([a.id, b.id]);
    expect(b.name).toBe('Person');
    expect(a.useMannequin).toBe(true);
    expect(a.color).not.toBe(b.color);
  });

  it('deleting a person removes their personal items and outfits but keeps shared items', async () => {
    const p = await createPerson('A');
    const mine = await createItem({ ownerId: p.id, name: 'Hat', category: 'hat' });
    const shared = await createItem({ ownerId: 'shared', name: 'Scarf', category: 'scarf' });
    await saveOutfit({ personId: p.id, name: 'Look', pieces: [{ slot: 'headwear', itemId: mine.id }] });
    await deletePerson(p.id);
    expect(await listPeople()).toHaveLength(0);
    expect((await listItems()).map((i) => i.id)).toEqual([shared.id]);
    expect(await listOutfits()).toHaveLength(0);
    // Tombstones remain for merging.
    expect((await db.people.get(p.id))?.deleted).toBe(true);
  });
});

describe('items', () => {
  it('fills defaults and bumps updatedAt on edit', async () => {
    const i = await createItem({ ownerId: 'shared', name: ' ', category: 'socks' });
    expect(i).toMatchObject({ name: 'Untitled item', colors: [], seasons: [], favorite: false, wearCount: 0 });
    await updateItem(i.id, { favorite: true });
    const after = await db.items.get(i.id);
    expect(after?.favorite).toBe(true);
    expect(after!.updatedAt).toBeGreaterThan(i.updatedAt);
  });

  it('deleting items removes them from outfits and frees their images', async () => {
    const p = await createPerson('A');
    const photo = await putBlob(new Blob(['img'], { type: 'image/jpeg' }));
    const a = await createItem({ ownerId: p.id, name: 'Top', category: 't-shirt', photoBlobId: photo, thumbBlobId: photo });
    const b = await createItem({ ownerId: p.id, name: 'Jeans', category: 'jeans' });
    const o = await saveOutfit({
      personId: p.id,
      name: 'Look',
      pieces: [
        { slot: 'top', itemId: a.id },
        { slot: 'bottom', itemId: b.id }
      ]
    });
    await deleteItems([a.id]);
    const outfit = await db.outfits.get(o.id);
    expect(outfit?.pieces).toEqual([{ slot: 'bottom', itemId: b.id }]);
    expect(await db.blobs.get(photo)).toBeUndefined();
  });

  it('garbage collection spares new blobs that a save in progress may still reference (review M8)', async () => {
    await putBlob(new Blob(['being saved']));
    expect(await collectGarbage({ graceMs: 60_000 })).toBe(0);
    expect(await db.blobs.count()).toBe(1);
  });

  it('two quick "wear today" taps log one entry (review M2)', async () => {
    const p = await createPerson('A');
    const it1 = await createItem({ ownerId: p.id, name: 'Tee', category: 't-shirt' });
    await Promise.all([1, 2].map(() => logWear({ personId: p.id, date: '2026-12-20', kind: 'worn', itemIds: [it1.id] })));
    expect((await db.wear.toArray()).filter((w) => !w.deleted)).toHaveLength(1);
    expect((await db.items.get(it1.id))?.wearCount).toBe(1);
  });

  it('clearing a day removes both the plan and what was worn (review L13)', async () => {
    const p = await createPerson('A');
    const tee = await createItem({ ownerId: p.id, name: 'Tee', category: 't-shirt' });
    await logWear({ personId: p.id, date: '2026-12-21', kind: 'planned', itemIds: [tee.id] });
    await logWear({ personId: p.id, date: '2026-12-21', kind: 'worn', itemIds: [tee.id] });
    await clearDay(p.id, '2026-12-21');
    expect((await db.wear.toArray()).filter((w) => !w.deleted)).toHaveLength(0);
    expect((await db.items.get(tee.id))?.wearCount).toBe(0);
  });

  it('removing a person forgets their wears of shared items (review L13)', async () => {
    const a = await createPerson('A');
    const shared = await createItem({ ownerId: 'shared', name: 'Scarf', category: 'scarf' });
    await logWear({ personId: a.id, date: '2026-12-01', kind: 'worn', itemIds: [shared.id] });
    expect((await db.items.get(shared.id))?.wearCount).toBe(1);
    await deletePerson(a.id);
    expect((await db.items.get(shared.id))?.wearCount).toBe(0);
  });

  it('an outfit whose last piece is deleted is removed, not left blank (review L14)', async () => {
    const p = await createPerson('A');
    const tee = await createItem({ ownerId: p.id, name: 'Tee', category: 't-shirt' });
    const jeans = await createItem({ ownerId: p.id, name: 'Jeans', category: 'jeans' });
    const solo = await saveOutfit({ personId: p.id, name: 'Solo', pieces: [{ slot: 'top', itemId: tee.id }] });
    const duo = await saveOutfit({ personId: p.id, name: 'Duo', pieces: [{ slot: 'top', itemId: tee.id }, { slot: 'bottom', itemId: jeans.id }] });
    await deleteItems([tee.id]);
    expect((await db.outfits.get(solo.id))?.deleted).toBe(true);
    expect((await db.outfits.get(duo.id))?.pieces).toHaveLength(1);
  });

  it('garbage collection keeps referenced blobs only', async () => {
    const keep = await putBlob(new Blob(['a']));
    await putBlob(new Blob(['b']));
    await createItem({ ownerId: 'shared', name: 'X', category: 'hat', photoBlobId: keep });
    expect(await collectGarbage()).toBe(1);
    expect(await db.blobs.count()).toBe(1);
  });
});

describe('outfits + wear log', () => {
  it('saveOutfit updates in place when given an id', async () => {
    const p = await createPerson('A');
    const o = await saveOutfit({ personId: p.id, name: 'One', pieces: [] });
    const o2 = await saveOutfit({ id: o.id, personId: p.id, name: 'Renamed', pieces: [], favorite: true });
    expect(o2.id).toBe(o.id);
    expect(o2.createdAt).toBe(o.createdAt);
    expect((await listOutfits()).map((x) => x.name)).toEqual(['Renamed']);
  });

  it('derives wear counts from the log and replaces same-day entries', async () => {
    const p = await createPerson('A');
    const top = await createItem({ ownerId: p.id, name: 'Top', category: 't-shirt' });
    const jeans = await createItem({ ownerId: p.id, name: 'Jeans', category: 'jeans' });
    const o = await saveOutfit({
      personId: p.id,
      name: 'Look',
      pieces: [
        { slot: 'top', itemId: top.id },
        { slot: 'bottom', itemId: jeans.id }
      ]
    });
    await logWear({ personId: p.id, date: '2026-12-01', kind: 'worn', outfitId: o.id, itemIds: [top.id, jeans.id] });
    await logWear({ personId: p.id, date: '2026-12-01', kind: 'worn', outfitId: o.id, itemIds: [top.id, jeans.id] });
    const e = await logWear({ personId: p.id, date: '2026-12-05', kind: 'worn', itemIds: [top.id] });
    expect((await db.items.get(top.id))?.wearCount).toBe(2);
    expect((await db.items.get(top.id))?.lastWornOn).toBe('2026-12-05');
    expect((await db.items.get(jeans.id))?.wearCount).toBe(1);
    expect((await db.outfits.get(o.id))?.wearCount).toBe(1);

    await removeWear(e.id);
    expect((await db.items.get(top.id))?.wearCount).toBe(1);
    expect((await db.items.get(top.id))?.lastWornOn).toBe('2026-12-01');
    expect(await listWear()).toHaveLength(1);
  });

  it('planned entries do not count as worn, and are removed with their outfit', async () => {
    const p = await createPerson('A');
    const o = await saveOutfit({ personId: p.id, name: 'Look', pieces: [] });
    await logWear({ personId: p.id, date: '2026-12-24', kind: 'planned', outfitId: o.id, itemIds: [] });
    expect((await db.outfits.get(o.id))?.wearCount).toBe(0);
    await deleteOutfit(o.id);
    expect(await listWear()).toHaveLength(0);
  });
});

describe('settings', () => {
  it('stores and reads values with fallback', async () => {
    expect(await getSetting('x', 5)).toBe(5);
    await setSetting('x', { a: 1 });
    expect(await getSetting('x', null)).toEqual({ a: 1 });
  });
});
