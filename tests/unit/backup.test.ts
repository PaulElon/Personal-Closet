import { beforeEach, describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { BackupError, exportBackup, importBackup } from '../../src/lib/backup';
import { createItem, createPerson, logWear, putBlob, recordBlob, saveOutfit, updateItem, updatePerson, deleteItems } from '../../src/lib/repo';
import { createZip, readZip } from '../../src/lib/zip';
import { freshDb } from './helpers';

async function seed() {
  const paul = await createPerson('Paul');
  const model = await putBlob(new Blob([new Uint8Array(2048).fill(7)], { type: 'model/gltf-binary' }));
  const poster = await putBlob(new Blob(['poster'], { type: 'image/png' }));
  await updatePerson(paul.id, { model: { blobId: model, format: 'glb', fileName: 'paul.glb', bytes: 2048, posterBlobId: poster, addedAt: 1 }, useMannequin: false });
  const photo = await putBlob(new Blob(['jpeg-bytes'], { type: 'image/jpeg' }));
  const top = await createItem({ ownerId: paul.id, name: 'Navy tee', category: 't-shirt', photoBlobId: photo, thumbBlobId: photo, colors: ['#1d2842'] });
  const jeans = await createItem({ ownerId: 'shared', name: 'Jeans', category: 'jeans' });
  const outfit = await saveOutfit({
    personId: paul.id,
    name: 'Weekend',
    favorite: true,
    pieces: [
      { slot: 'top', itemId: top.id },
      { slot: 'bottom', itemId: jeans.id }
    ]
  });
  await logWear({ personId: paul.id, date: '2026-12-01', kind: 'worn', outfitId: outfit.id, itemIds: [top.id, jeans.id] });
  return { paul, model, poster, photo, top, jeans, outfit };
}

describe('zip', () => {
  it('round-trips stored entries and reads deflated entries made by other tools', async () => {
    const z = await createZip([
      { name: 'a.txt', data: 'hello' },
      { name: 'b/c.bin', data: new Blob([new Uint8Array([1, 2, 3])]) }
    ]);
    const entries = await readZip(z);
    expect(await entries.get('a.txt')!.text()).toBe('hello');
    expect(new Uint8Array(await (await entries.get('b/c.bin')!.blob()).arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));

    const deflated = zipSync({ 'x.json': strToU8('{"ok":true}') }, { level: 9 });
    const e2 = await readZip(new Blob([deflated]));
    expect(JSON.parse(await e2.get('x.json')!.text())).toEqual({ ok: true });
  });

  it('rejects non-zip files', async () => {
    await expect(readZip(new Blob(['not a zip']))).rejects.toThrow(/not a Personal Closet backup/);
  });
});

describe('backup export/import', () => {
  beforeEach(() => {
    freshDb();
  });

  it('restores everything into an empty device with zero data loss', async () => {
    const s = await seed();
    const { blob, manifest } = await exportBackup({ includeModels: true, appVersion: 'test' });
    expect(manifest.counts).toMatchObject({ people: 1, items: 2, outfits: 1, wear: 1, blobs: 3 });

    const target = freshDb();
    const res = await importBackup(blob);
    expect(res.added).toBe(5);
    expect(res.blobsAdded).toBe(3);
    const person = await target.people.get(s.paul.id);
    expect(person?.model?.fileName).toBe('paul.glb');
    const modelBlob = await target.blobs.get(s.model);
    expect(modelBlob?.bytes).toBe(2048);
    expect(new Uint8Array(await recordBlob(modelBlob)!.arrayBuffer())[10]).toBe(7);
    expect((await target.items.get(s.top.id))?.wearCount).toBe(1);
    expect((await target.outfits.get(s.outfit.id))?.favorite).toBe(true);
  });

  it('is idempotent: importing the same backup twice changes nothing', async () => {
    await seed();
    const { blob } = await exportBackup({ includeModels: true });
    const res = await importBackup(blob);
    expect(res.added).toBe(0);
    expect(res.updated).toBe(0);
    expect(res.blobsAdded).toBe(0);
  });

  it('merges by last-write-wins and propagates deletions', async () => {
    const s = await seed();
    const { blob: base } = await exportBackup({ includeModels: false });

    // "iPad" starts from the base backup, then edits the tee.
    const ipad = freshDb();
    await importBackup(base);
    await updateItem(s.top.id, { name: 'Navy tee (iPad)' });
    await deleteItems([s.jeans.id]);
    const { blob: fromIpad } = await exportBackup({ includeModels: false });

    // Back on the "iPhone" (fresh copy of base), import the iPad changes.
    const iphone = freshDb();
    await importBackup(base);
    const res = await importBackup(fromIpad);
    expect(res.updated).toBeGreaterThanOrEqual(2);
    expect((await iphone.items.get(s.top.id))?.name).toBe('Navy tee (iPad)');
    expect((await iphone.items.get(s.jeans.id))?.deleted).toBe(true);
    const outfit = await iphone.outfits.get(s.outfit.id);
    expect(outfit?.pieces.map((p) => p.itemId)).toEqual([s.top.id]);
    expect(ipad).toBeDefined();
  });

  it('keeps the newer local record when the backup is older', async () => {
    const s = await seed();
    const { blob } = await exportBackup({ includeModels: true });
    await updateItem(s.top.id, { name: 'Edited after backup' });
    const res = await importBackup(blob);
    expect(res.updated).toBe(0);
  });

  it('matches people by name instead of duplicating them', async () => {
    const s = await seed();
    const { blob } = await exportBackup({ includeModels: true });

    const other = freshDb();
    const localPaul = await createPerson('paul ');
    const res = await importBackup(blob);
    expect(res.peopleMatchedByName).toBe(1);
    const people = (await other.people.toArray()).filter((p) => !p.deleted);
    expect(people).toHaveLength(1);
    expect(people[0]!.id).toBe(localPaul.id);
    // Items/outfits were re-pointed at the local person and the model was adopted.
    expect((await other.items.get(s.top.id))?.ownerId).toBe(localPaul.id);
    expect((await other.outfits.get(s.outfit.id))?.personId).toBe(localPaul.id);
    expect(people[0]!.model?.blobId).toBe(s.model);
  });

  it('a backup without 3D models does not break the model on the receiving device', async () => {
    const s = await seed();
    const { blob: full } = await exportBackup({ includeModels: true });
    await updatePerson(s.paul.id, { name: 'Paul' }); // newer person record, model blob excluded below
    const { blob: light } = await exportBackup({ includeModels: false });

    const other = freshDb();
    await importBackup(light);
    expect((await other.people.get(s.paul.id))?.model).toBeUndefined();
    expect((await other.people.get(s.paul.id))?.useMannequin).toBe(true);

    // The full backup is older, but it carries the model this device is missing: adopt just the model.
    await importBackup(full);
    const p = await other.people.get(s.paul.id);
    expect(p?.model?.blobId).toBe(s.model);
    expect(await other.blobs.get(s.model)).toBeDefined();
    expect(p?.name).toBe('Paul');
  });

  it('replace mode leaves this device untouched when the backup is damaged (review C4)', async () => {
    await seed();
    const { blob } = await exportBackup({ includeModels: true });
    // Flip one byte inside the stored 3D model (2048 bytes of 0x07) so its CRC no longer matches.
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const at = bytes.findIndex((b, i) => b === 7 && bytes[i + 1] === 7 && bytes[i + 2] === 7 && bytes[i + 3] === 7);
    expect(at).toBeGreaterThan(0);
    bytes[at + 100] = 8;
    const damaged = new Blob([bytes]);

    const db = freshDb();
    const local = await createPerson('Maya');
    await createItem({ ownerId: local.id, name: 'Local coat', category: 'coat' });
    await expect(importBackup(damaged, { mode: 'replace' })).rejects.toThrow(/damaged\. Nothing on this device was changed/);
    expect((await db.items.toArray()).map((i) => i.name)).toEqual(['Local coat']);
    expect((await db.people.toArray()).map((p) => p.name)).toEqual(['Maya']);
  });

  it('replace mode swaps the closet for the backup, and keeps no stale model links', async () => {
    await seed();
    const { blob } = await exportBackup({ includeModels: true });
    await createItem({ ownerId: 'shared', name: 'Local only', category: 'hat' });
    const db = freshDb();
    await createItem({ ownerId: 'shared', name: 'Local only', category: 'hat' });
    await importBackup(blob, { mode: 'replace' });
    expect((await db.items.toArray()).map((i) => i.name).sort()).toEqual(['Jeans', 'Navy tee']);
    const [paul] = await db.people.toArray();
    expect(paul?.model?.fileName).toBe('paul.glb');
    expect(await db.blobs.get(paul!.model!.blobId)).toBeTruthy();

    // A backup made without 3D models replaces into a mannequin, not a broken link.
    const { blob: noModels } = await exportBackup({ includeModels: false });
    const db2 = freshDb();
    await importBackup(noModels, { mode: 'replace' });
    const [paul2] = await db2.people.toArray();
    expect(paul2?.model).toBeUndefined();
    expect(paul2?.useMannequin).toBe(true);
  });

  it('rejects files that are not backups, or from a newer app', async () => {
    await expect(importBackup(new Blob(['hello']))).rejects.toBeInstanceOf(BackupError);
    const notOurs = await createZip([{ name: 'manifest.json', data: '{"format":"other"}' }, { name: 'data.json', data: '{}' }]);
    await expect(importBackup(notOurs)).rejects.toThrow(/not a Personal Closet backup/);
    const future = await createZip([
      { name: 'manifest.json', data: '{"format":"personal-closet-backup","schemaVersion":999}' },
      { name: 'data.json', data: '{}' }
    ]);
    await expect(importBackup(future)).rejects.toThrow(/newer version/);
    const broken = await createZip([
      { name: 'manifest.json', data: '{"format":"personal-closet-backup","schemaVersion":1}' },
      { name: 'data.json', data: '{"people":[{"nope":1}]}' }
    ]);
    await expect(importBackup(broken)).rejects.toThrow(/missing valid/);
  });
});
