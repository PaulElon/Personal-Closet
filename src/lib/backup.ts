import { SCHEMA_VERSION } from './db';
import { localDate, now } from './ids';
import { collectGarbage, getDatabase, recomputeWearStats, recordBlob, storeBlob } from './repo';
import { createZip, readVerified, readZip, ZipFormatError } from './zip';
import type { BaseRecord, BlobRecord, Item, Outfit, Person, Setting, WearEntry } from './types';

// Backups are plain ZIP files (open them on any computer):
//   manifest.json  — format id, schema version, counts
//   data.json      — every record, including deletion tombstones so merges propagate deletes
//   blobs.json     — blob metadata
//   blobs/<id>     — photos, cutouts, 3D models
// Import merges per record with last-write-wins on updatedAt, which is how iPhone ⇄ iPad stay in step
// until cloud sync exists. People with the same name are treated as the same person.

export const BACKUP_FORMAT = 'personal-closet-backup';

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  includesModels: boolean;
  counts: { people: number; items: number; outfits: number; wear: number; blobs: number };
}

interface BackupData {
  people: Person[];
  items: Item[];
  outfits: Outfit[];
  wear: WearEntry[];
  settings: Setting[];
}

export interface ExportOptions {
  includeModels: boolean;
  appVersion?: string;
  onProgress?: (fraction: number) => void;
}

export function backupFileName(d = new Date()): string {
  return `Personal-Closet-backup-${localDate(d)}.zip`;
}

export async function exportBackup(opts: ExportOptions): Promise<{ blob: Blob; manifest: BackupManifest }> {
  const db = getDatabase();
  const [people, items, outfits, wear, settings, blobMeta] = await Promise.all([
    db.people.toArray(),
    db.items.toArray(),
    db.outfits.toArray(),
    db.wear.toArray(),
    db.settings.toArray(),
    db.blobs.toArray()
  ]);

  const modelBlobIds = new Set(people.flatMap((p) => (p.model ? [p.model.blobId] : [])));
  const referenced = new Set<string>();
  for (const p of people) {
    if (p.deleted || !p.model) continue;
    if (opts.includeModels) referenced.add(p.model.blobId);
    if (p.model.posterBlobId) referenced.add(p.model.posterBlobId);
  }
  for (const i of items) {
    if (i.deleted) continue;
    for (const b of [i.photoBlobId, i.cutoutBlobId, i.thumbBlobId]) if (b) referenced.add(b);
  }
  const blobs = blobMeta.filter((b) => referenced.has(b.id) && (opts.includeModels || !modelBlobIds.has(b.id)));

  // Device-only settings (e.g. when this device last made a backup) stay on the device (review M15).
  const data: BackupData = { people, items, outfits, wear, settings: settings.filter((st) => !DEVICE_ONLY_SETTINGS.has(st.key)) };
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    appVersion: opts.appVersion ?? 'dev',
    exportedAt: new Date().toISOString(),
    includesModels: opts.includeModels,
    counts: {
      people: people.filter((r) => !r.deleted).length,
      items: items.filter((r) => !r.deleted).length,
      outfits: outfits.filter((r) => !r.deleted).length,
      wear: wear.filter((r) => !r.deleted).length,
      blobs: blobs.length
    }
  };
  const blob = await createZip(
    [
      { name: 'manifest.json', data: JSON.stringify(manifest, null, 2) },
      { name: 'data.json', data: JSON.stringify(data) },
      {
        name: 'blobs.json',
        data: JSON.stringify(blobs.map(({ id, type, bytes, createdAt }) => ({ id, type, bytes, createdAt })))
      },
      ...blobs.flatMap((b) => {
        const data = recordBlob(b);
        return data ? [{ name: `blobs/${b.id}`, data }] : [];
      })
    ],
    opts.onProgress
  );
  return { blob, manifest };
}

export interface ImportResult {
  added: number;
  updated: number;
  unchanged: number;
  blobsAdded: number;
  peopleMatchedByName: number;
  manifest: BackupManifest;
}

export class BackupError extends Error {}

function isRecordArray(v: unknown): v is BaseRecord[] {
  return (
    Array.isArray(v) &&
    v.every((r) => r && typeof r === 'object' && typeof (r as BaseRecord).id === 'string' && typeof (r as BaseRecord).updatedAt === 'number')
  );
}

function parseManifest(text: string): BackupManifest {
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    throw new BackupError('The backup manifest is unreadable.');
  }
  const man = m as Partial<BackupManifest>;
  if (man?.format !== BACKUP_FORMAT) throw new BackupError('This ZIP is not a Personal Closet backup.');
  if (typeof man.schemaVersion !== 'number' || man.schemaVersion > SCHEMA_VERSION) {
    throw new BackupError('This backup was made by a newer version of Personal Closet. Update the app, then import again.');
  }
  return man as BackupManifest;
}

function parseData(text: string): BackupData {
  let d: unknown;
  try {
    d = JSON.parse(text);
  } catch {
    throw new BackupError('The backup data is unreadable.');
  }
  const data = d as Partial<BackupData>;
  for (const key of ['people', 'items', 'outfits', 'wear'] as const) {
    if (!isRecordArray(data[key])) throw new BackupError(`The backup is missing valid “${key}” data.`);
  }
  return {
    people: data.people as Person[],
    items: data.items as Item[],
    outfits: data.outfits as Outfit[],
    wear: data.wear as WearEntry[],
    settings: Array.isArray(data.settings) ? (data.settings as Setting[]) : []
  };
}

const nameKey = (s: string) => s.trim().toLowerCase();

/** Settings that describe this device, not the closet; never exported or imported. */
export const DEVICE_ONLY_SETTINGS = new Set(['lastBackupAt']);

export async function importBackup(
  file: Blob,
  { mode = 'merge', onProgress }: { mode?: 'merge' | 'replace'; onProgress?: (fraction: number) => void } = {}
): Promise<ImportResult> {
  let entries;
  try {
    entries = await readZip(file);
  } catch (e) {
    if (e instanceof ZipFormatError) throw new BackupError(e.message);
    throw e;
  }
  const manEntry = entries.get('manifest.json');
  const dataEntry = entries.get('data.json');
  if (!manEntry || !dataEntry) throw new BackupError('This ZIP is not a Personal Closet backup.');
  const manifest = parseManifest(await manEntry.text());
  const incoming = parseData(await dataEntry.text());
  const metaEntry = entries.get('blobs.json');
  const blobMeta: Pick<BlobRecord, 'id' | 'type' | 'bytes' | 'createdAt'>[] = metaEntry ? JSON.parse(await metaEntry.text()) : [];

  const db = getDatabase();
  const result: ImportResult = { added: 0, updated: 0, unchanged: 0, blobsAdded: 0, peopleMatchedByName: 0, manifest };

  // 1) Blobs first (immutable, keyed by UUID): add any we don't have. Nothing existing is changed or removed
  //    here, so if a file is damaged, storage runs out, or the backup becomes unreadable mid-way (iCloud
  //    eviction), the closet on this device is untouched; extra blobs are cleaned up by the next GC.
  const existingBlobIds = new Set((await db.blobs.toCollection().primaryKeys()) as string[]);
  let i = 0;
  for (const meta of blobMeta) {
    i++;
    onProgress?.((i / Math.max(blobMeta.length, 1)) * 0.8);
    if (existingBlobIds.has(meta.id)) continue;
    const entry = entries.get(`blobs/${meta.id}`);
    if (!entry) continue;
    let raw: Blob;
    try {
      raw = await readVerified(entry);
    } catch (e) {
      if (e instanceof ZipFormatError) throw new BackupError(`${e.message} Nothing on this device was changed.`);
      throw e;
    }
    await storeBlob(meta.id, new Blob([raw], { type: meta.type }), { type: meta.type, createdAt: meta.createdAt ?? now() });
    result.blobsAdded++;
  }

  if (mode === 'replace') {
    // 2) Replace: swap every record in one transaction, so the closet is either fully the old one or fully
    //    the backup's (review C4). Blobs no longer referenced are removed by GC afterwards.
    await db.transaction('rw', [db.people, db.items, db.outfits, db.wear, db.settings, db.blobs], async () => {
      await Promise.all([
        db.people.clear(),
        db.items.clear(),
        db.outfits.clear(),
        db.wear.clear(),
        db.settings.where('key').noneOf([...DEVICE_ONLY_SETTINGS]).delete()
      ]);
      for (const p of incoming.people) {
        const modelHere = p.model ? !!(await db.blobs.get(p.model.blobId)) : false;
        await db.people.put(p.model && !modelHere ? { ...p, model: undefined, useMannequin: true } : p);
      }
      await db.items.bulkPut(incoming.items);
      await db.outfits.bulkPut(incoming.outfits);
      await db.wear.bulkPut(incoming.wear);
      await db.settings.bulkPut(incoming.settings.filter((s) => typeof s?.key === 'string' && !DEVICE_ONLY_SETTINGS.has(s.key)));
    });
    result.added = incoming.people.length + incoming.items.length + incoming.outfits.length + incoming.wear.length;
    await recomputeWearStats();
    await collectGarbage();
    onProgress?.(1);
    return result;
  }

  // 2) People: match by name so two devices that each set up "Paul" don't end up with two Pauls.
  const localPeople = (await db.people.toArray()).filter((p) => !p.deleted);
  const byName = new Map(localPeople.map((p) => [nameKey(p.name), p]));
  const remap = new Map<string, string>();
  for (const p of incoming.people) {
    if (p.deleted) continue;
    const local = byName.get(nameKey(p.name));
    if (local && local.id !== p.id && !(await db.people.get(p.id))) {
      remap.set(p.id, local.id);
      result.peopleMatchedByName++;
      // Adopt the incoming 3D model if this device doesn't have one yet.
      if (!local.model && p.model && (await db.blobs.get(p.model.blobId))) {
        await db.people.update(local.id, { model: p.model, useMannequin: false, viewer: p.viewer, updatedAt: now() });
        result.updated++;
      }
    }
  }
  const mapId = (id: string) => remap.get(id) ?? id;

  // 3) Records: last-write-wins.
  await db.transaction('rw', [db.people, db.items, db.outfits, db.wear, db.settings, db.blobs], async () => {
    const upsert = async <T extends BaseRecord>(
      table: NoInfer<{ get(id: string): PromiseLike<T | undefined>; put(r: T): PromiseLike<unknown> }>,
      r: T
    ) => {
      const existing = await table.get(r.id);
      if (!existing) {
        await table.put(r);
        result.added++;
      } else if (r.updatedAt > existing.updatedAt) {
        await table.put(r);
        result.updated++;
      } else {
        result.unchanged++;
      }
    };
    for (const p of incoming.people) {
      if (remap.has(p.id)) continue;
      let person = p;
      // Backups made without 3D models still reference the model blob: keep this device's model instead
      // of pointing at a file that isn't here.
      const existing = await db.people.get(person.id);
      if (person.model && !(await db.blobs.get(person.model.blobId))) {
        const keep = existing?.model && (await db.blobs.get(existing.model.blobId)) ? existing.model : undefined;
        person = { ...person, model: keep, useMannequin: keep ? false : true };
      }
      // An older record may still carry the 3D model this device is missing: adopt the model only.
      if (existing && !existing.deleted && !existing.model && person.model && person.updatedAt <= existing.updatedAt) {
        await db.people.update(existing.id, { model: person.model, useMannequin: false, viewer: person.viewer });
        result.updated++;
        continue;
      }
      await upsert(db.people, person);
    }
    for (const it of incoming.items) await upsert(db.items, { ...it, ownerId: it.ownerId === 'shared' ? 'shared' : mapId(it.ownerId) });
    for (const o of incoming.outfits) await upsert(db.outfits, { ...o, personId: mapId(o.personId) });
    for (const w of incoming.wear) await upsert(db.wear, { ...w, personId: mapId(w.personId) });
    for (const s of incoming.settings) {
      if (typeof s?.key !== 'string' || DEVICE_ONLY_SETTINGS.has(s.key)) continue;
      const existing = await db.settings.get(s.key);
      if (!existing || (s.updatedAt ?? 0) > existing.updatedAt) await db.settings.put(s);
    }
  });

  await recomputeWearStats();
  await collectGarbage();
  onProgress?.(1);
  return result;
}
