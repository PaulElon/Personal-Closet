import { db, type ClosetDB } from './db';
import { newId, now } from './ids';
import type { BlobRecord, Id, Item, Outfit, OutfitPiece, Person, Season, Occasion, WearEntry, WearKind, ViewerPrefs } from './types';

// All writes go through this module so updatedAt/tombstone rules stay consistent.
// Deletes are soft (tombstones) so a later merge never resurrects removed records.

let database: ClosetDB = db;
/** Tests swap in a fresh database. */
export function setDatabase(d: ClosetDB): void {
  database = d;
}
export function getDatabase(): ClosetDB {
  return database;
}

export const live = <T extends { deleted?: boolean }>(r: T | undefined): r is T => !!r && !r.deleted;

// ---------- blobs ----------

// WebKit refuses to store Blobs in IndexedDB in private/ephemeral sessions ("Error preparing Blob/File data
// to be stored", WebKit bug 286561). Blobs are stored natively where possible (disk-backed, no memory cost);
// after the first refusal this page stores raw bytes instead.
let blobsAsBytes = false;

function isBlobRefusal(e: unknown): boolean {
  const err = e as { name?: string; message?: string; inner?: { name?: string; message?: string } } | null;
  const names = [err?.name, err?.inner?.name];
  if (names.includes('QuotaExceededError')) return false;
  return (
    names.some((n) => n === 'UnknownError' || n === 'DataCloneError' || n === 'NotSupportedError') ||
    /blob|file data/i.test(`${err?.message ?? ''} ${err?.inner?.message ?? ''}`)
  );
}

/** Stores a blob under `id`, as a Blob or, where the browser refuses Blobs, as bytes. */
export async function storeBlob(id: Id, blob: Blob, opts: { type?: string; createdAt?: number } = {}): Promise<void> {
  const base = { id, type: opts.type ?? (blob.type || 'application/octet-stream'), bytes: blob.size, createdAt: opts.createdAt ?? now() };
  if (!blobsAsBytes) {
    try {
      await database.blobs.put({ ...base, blob });
      return;
    } catch (e) {
      if (!isBlobRefusal(e)) throw e;
      blobsAsBytes = true;
    }
  }
  await database.blobs.put({ ...base, data: await blob.arrayBuffer() });
}

/** The file held by a stored record, whichever way it was stored. */
export function recordBlob(rec: BlobRecord | undefined): Blob | undefined {
  if (!rec) return undefined;
  if (rec.blob) return rec.blob;
  return rec.data ? new Blob([rec.data], { type: rec.type }) : undefined;
}

/** Test hook: start over as if the page had just loaded. */
export function resetBlobStorageMode(): void {
  blobsAsBytes = false;
}

export async function putBlob(blob: Blob): Promise<Id> {
  const id = newId();
  await storeBlob(id, blob);
  return id;
}

export async function getBlob(id: Id | undefined): Promise<Blob | undefined> {
  if (!id) return undefined;
  return recordBlob(await database.blobs.get(id));
}

/** Blobs younger than this are kept even if unreferenced: they may belong to a save still in progress (review M8). */
let gcGraceMs = 10 * 60_000;
/** Tests set 0 so deletions are observable immediately. */
export function setGcGraceMs(ms: number): void {
  gcGraceMs = ms;
}

/** Deletes blobs that no live record references. Returns number of blobs removed. */
export async function collectGarbage(opts: { graceMs?: number } = {}): Promise<number> {
  const cutoff = now() - (opts.graceMs ?? gcGraceMs);
  const referenced = new Set<string>();
  const [people, items] = await Promise.all([database.people.toArray(), database.items.toArray()]);
  for (const p of people) {
    if (p.deleted || !p.model) continue;
    referenced.add(p.model.blobId);
    if (p.model.posterBlobId) referenced.add(p.model.posterBlobId);
  }
  for (const i of items) {
    if (i.deleted) continue;
    for (const b of [i.photoBlobId, i.cutoutBlobId, i.thumbBlobId]) if (b) referenced.add(b);
  }
  // Only blobs older than the grace period are candidates (index query: no blob data is read).
  const old = (await database.blobs.where('createdAt').belowOrEqual(cutoff).primaryKeys()) as string[];
  const orphans = old.filter((id) => !referenced.has(id));
  if (orphans.length) await database.blobs.bulkDelete(orphans);
  return orphans.length;
}

// ---------- people ----------

export const PERSON_COLORS = ['#2f5d8a', '#8a3b5d', '#3f7a52', '#7a5a2f', '#5b4a8a'];

export const DEFAULT_VIEWER: ViewerPrefs = { pitchFix: 0, yaw: 0, exposure: 1 };

export async function createPerson(name: string, order?: number): Promise<Person> {
  const count = await database.people.count();
  const t = now();
  const person: Person = {
    id: newId(),
    name: name.trim() || 'Person',
    color: PERSON_COLORS[count % PERSON_COLORS.length] ?? '#2f5d8a',
    order: order ?? count,
    useMannequin: true,
    viewer: { ...DEFAULT_VIEWER },
    createdAt: t,
    updatedAt: t
  };
  await database.people.put(person);
  return person;
}

export async function updatePerson(id: Id, patch: Partial<Omit<Person, 'id' | 'createdAt'>>): Promise<void> {
  await database.people.update(id, { ...patch, updatedAt: now() });
}

export async function listPeople(): Promise<Person[]> {
  const all = await database.people.orderBy('order').toArray();
  return all.filter(live);
}

/** Removes a person plus the outfits and personal (non-shared) items that belong to them. */
export async function deletePerson(id: Id): Promise<void> {
  await database.transaction('rw', [database.people, database.items, database.outfits, database.wear], async () => {
    const t = now();
    await database.people.update(id, { deleted: true, updatedAt: t });
    const items = await database.items.where('ownerId').equals(id).toArray();
    await Promise.all(items.map((i) => database.items.update(i.id, { deleted: true, updatedAt: t })));
    const outfits = await database.outfits.where('personId').equals(id).toArray();
    await Promise.all(outfits.map((o) => database.outfits.update(o.id, { deleted: true, updatedAt: t })));
    const wear = await database.wear.where('personId').equals(id).toArray();
    await Promise.all(wear.map((w) => database.wear.update(w.id, { deleted: true, updatedAt: t })));
  });
  await recomputeWearStats();
  await collectGarbage();
}

// ---------- items ----------

export type NewItem = Pick<Item, 'ownerId' | 'name' | 'category'> &
  Partial<Omit<Item, 'id' | 'createdAt' | 'updatedAt' | 'ownerId' | 'name' | 'category'>>;

export async function createItem(input: NewItem): Promise<Item> {
  const t = now();
  const item: Item = {
    colors: [],
    seasons: [] as Season[],
    occasions: [] as Occasion[],
    tags: [],
    favorite: false,
    wearCount: 0,
    ...input,
    name: input.name.trim() || 'Untitled item',
    id: newId(),
    createdAt: t,
    updatedAt: t
  };
  await database.items.put(item);
  return item;
}

export async function updateItem(id: Id, patch: Partial<Omit<Item, 'id' | 'createdAt'>>): Promise<void> {
  await database.items.update(id, { ...patch, updatedAt: now() });
}

export async function getItem(id: Id): Promise<Item | undefined> {
  const i = await database.items.get(id);
  return live(i) ? i : undefined;
}

export async function listItems(): Promise<Item[]> {
  return (await database.items.toArray()).filter(live);
}

/** Soft-deletes items and removes them from any outfit that used them. */
export async function deleteItems(ids: Id[]): Promise<void> {
  const set = new Set(ids);
  await database.transaction('rw', [database.items, database.outfits], async () => {
    const t = now();
    await Promise.all(ids.map((id) => database.items.update(id, { deleted: true, updatedAt: t })));
    const outfits = (await database.outfits.toArray()).filter(live);
    for (const o of outfits) {
      if (o.pieces.some((p) => set.has(p.itemId))) {
        const pieces = o.pieces.filter((p) => !set.has(p.itemId));
        // An outfit left with nothing in it would show as a blank tile; remove it (review L14).
        await database.outfits.update(o.id, pieces.length ? { pieces, updatedAt: t } : { pieces, deleted: true, updatedAt: t });
      }
    }
  });
  await collectGarbage();
}

/** Replaces item images, cleaning up the blobs they replace. */
export async function setItemImages(
  id: Id,
  images: { photoBlobId?: Id; cutoutBlobId?: Id | null; thumbBlobId?: Id }
): Promise<void> {
  const patch: Partial<Item> = {};
  if (images.photoBlobId !== undefined) patch.photoBlobId = images.photoBlobId;
  if (images.thumbBlobId !== undefined) patch.thumbBlobId = images.thumbBlobId;
  if (images.cutoutBlobId !== undefined) patch.cutoutBlobId = images.cutoutBlobId ?? undefined;
  await updateItem(id, patch);
  await collectGarbage();
}

// ---------- outfits ----------

export interface OutfitInput {
  id?: Id;
  personId: Id;
  name: string;
  pieces: OutfitPiece[];
  favorite?: boolean;
  occasions?: Occasion[];
  seasons?: Season[];
  notes?: string;
}

export async function saveOutfit(input: OutfitInput): Promise<Outfit> {
  const t = now();
  const existing = input.id ? await database.outfits.get(input.id) : undefined;
  const outfit: Outfit = {
    wearCount: 0,
    occasions: [],
    seasons: [],
    favorite: false,
    ...(existing && !existing.deleted ? existing : {}),
    ...input,
    name: input.name.trim() || 'Untitled outfit',
    id: existing && !existing.deleted ? existing.id : newId(),
    createdAt: existing && !existing.deleted ? existing.createdAt : t,
    updatedAt: t,
    deleted: false
  } as Outfit;
  await database.outfits.put(outfit);
  return outfit;
}

export async function updateOutfit(id: Id, patch: Partial<Omit<Outfit, 'id' | 'createdAt'>>): Promise<void> {
  await database.outfits.update(id, { ...patch, updatedAt: now() });
}

export async function deleteOutfit(id: Id): Promise<void> {
  const t = now();
  await database.transaction('rw', [database.outfits, database.wear], async () => {
    await database.outfits.update(id, { deleted: true, updatedAt: t });
    // Planned (future) entries for a deleted outfit no longer make sense; worn history keeps its items.
    const planned = (await database.wear.toArray()).filter((w) => live(w) && w.outfitId === id && w.kind === 'planned');
    await Promise.all(planned.map((w) => database.wear.update(w.id, { deleted: true, updatedAt: t })));
  });
}

export async function listOutfits(): Promise<Outfit[]> {
  return (await database.outfits.toArray()).filter(live);
}

// ---------- wear log ----------

export async function logWear(input: {
  personId: Id;
  date: string;
  kind: WearKind;
  outfitId?: Id;
  itemIds: Id[];
}): Promise<WearEntry> {
  const t = now();
  const entry: WearEntry = { ...input, id: newId(), createdAt: t, updatedAt: t };
  // One entry per person/day/kind: replace any existing so "wear today" twice doesn't double count. The read
  // happens inside the write transaction, so two quick taps can't both see "nothing logged yet" (review M2).
  await database.transaction('rw', [database.wear], async () => {
    const sameDay = (await database.wear.where('[personId+date]').equals([input.personId, input.date]).toArray()).filter(
      (w) => live(w) && w.kind === input.kind
    );
    await Promise.all(sameDay.map((w) => database.wear.update(w.id, { deleted: true, updatedAt: t })));
    await database.wear.put(entry);
  });
  await recomputeWearStats();
  return entry;
}

export async function removeWear(id: Id): Promise<void> {
  await database.wear.update(id, { deleted: true, updatedAt: now() });
  await recomputeWearStats();
}

/** Clears a person's day completely: both what was planned and what was worn (review L13). */
export async function clearDay(personId: Id, date: string): Promise<void> {
  const t = now();
  await database.transaction('rw', [database.wear], async () => {
    const entries = (await database.wear.where('[personId+date]').equals([personId, date]).toArray()).filter(live);
    await Promise.all(entries.map((w) => database.wear.update(w.id, { deleted: true, updatedAt: t })));
  });
  await recomputeWearStats();
}

export async function listWear(): Promise<WearEntry[]> {
  return (await database.wear.toArray()).filter(live);
}

/**
 * Wear counts are derived from the wear log (never incremented in place) so they can't drift,
 * including after merging a backup from another device. Only writes records whose stats changed.
 */
export async function recomputeWearStats(): Promise<void> {
  await database.transaction('rw', [database.items, database.outfits, database.wear], async () => {
    const worn = (await database.wear.toArray()).filter((w) => live(w) && w.kind === 'worn');
    const itemStats = new Map<string, { count: number; last: string }>();
    const outfitStats = new Map<string, { count: number; last: string }>();
    const bump = (m: Map<string, { count: number; last: string }>, id: string, date: string) => {
      const s = m.get(id) ?? { count: 0, last: '' };
      s.count += 1;
      if (date > s.last) s.last = date;
      m.set(id, s);
    };
    for (const w of worn) {
      for (const id of new Set(w.itemIds)) bump(itemStats, id, w.date);
      if (w.outfitId) bump(outfitStats, w.outfitId, w.date);
    }
    const items = await database.items.toArray();
    for (const i of items) {
      const s = itemStats.get(i.id);
      const count = s?.count ?? 0;
      const last = s?.last || undefined;
      if (i.wearCount !== count || i.lastWornOn !== last) {
        // Derived fields: don't bump updatedAt, they are recomputed on every device.
        await database.items.update(i.id, { wearCount: count, lastWornOn: last });
      }
    }
    const outfits = await database.outfits.toArray();
    for (const o of outfits) {
      const s = outfitStats.get(o.id);
      const count = s?.count ?? 0;
      const last = s?.last || undefined;
      if (o.wearCount !== count || o.lastWornOn !== last) {
        await database.outfits.update(o.id, { wearCount: count, lastWornOn: last });
      }
    }
  });
}

// ---------- settings ----------

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await database.settings.get(key);
  return s ? (s.value as T) : fallback;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await database.settings.put({ key, value, updatedAt: now() });
}
