import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportBackup, importBackup } from '../../src/lib/backup';
import { createItem, getBlob, putBlob, resetBlobStorageMode } from '../../src/lib/repo';
import type { BlobRecord } from '../../src/lib/types';
import { freshDb } from './helpers';

/** Makes the table refuse Blob values the way WebKit does in private / ephemeral sessions. */
function refuseBlobs(db: ReturnType<typeof freshDb>) {
  const realPut = db.blobs.put.bind(db.blobs);
  return vi.spyOn(db.blobs, 'put').mockImplementation(((rec: BlobRecord) =>
    rec.blob
      ? Promise.reject(Object.assign(new Error('Error preparing Blob/File data to be stored in object store'), { name: 'UnknownError' }))
      : realPut(rec)) as never);
}

afterEach(() => resetBlobStorageMode());

describe('blob storage', () => {
  it('stores Blobs natively where the browser allows it', async () => {
    const db = freshDb();
    const id = await putBlob(new Blob(['hello'], { type: 'text/plain' }));
    expect((await db.blobs.get(id))?.blob).toBeInstanceOf(Blob);
    expect(await (await getBlob(id))!.text()).toBe('hello');
  });

  it('falls back to raw bytes where IndexedDB refuses Blobs (Safari private browsing)', async () => {
    const db = freshDb();
    const put = refuseBlobs(db);
    const id = await putBlob(new Blob(['hello'], { type: 'text/plain' }));
    const rec = await db.blobs.get(id);
    expect(rec?.blob).toBeUndefined();
    expect(rec?.data?.byteLength).toBe(5);
    const back = await getBlob(id);
    expect(back?.type).toBe('text/plain');
    expect(await back!.text()).toBe('hello');
    // Later writes go straight to bytes instead of failing first.
    put.mockClear();
    await putBlob(new Blob(['again']));
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('does not hide a full disk behind the fallback', async () => {
    const db = freshDb();
    vi.spyOn(db.blobs, 'put').mockRejectedValue(Object.assign(new Error('quota'), { name: 'QuotaExceededError' }));
    await expect(putBlob(new Blob(['x']))).rejects.toThrow('quota');
  });

  it('backups round-trip photos stored as bytes', async () => {
    const db = freshDb();
    refuseBlobs(db);
    const photo = await putBlob(new Blob(['jpeg-bytes'], { type: 'image/jpeg' }));
    await createItem({ ownerId: 'shared', name: 'Tee', category: 't-shirt', photoBlobId: photo, thumbBlobId: photo });
    const { blob } = await exportBackup({ includeModels: true });
    resetBlobStorageMode();
    freshDb();
    await importBackup(blob, { mode: 'replace' });
    expect(await (await getBlob(photo))!.text()).toBe('jpeg-bytes');
  });
});
