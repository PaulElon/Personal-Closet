import Dexie, { type EntityTable } from 'dexie';
import type { BlobRecord, Item, Outfit, Person, Setting, WearEntry } from './types';

export const DB_NAME = 'personal-closet';
/** Version of the record format inside backups. Bump only when records change shape. */
export const SCHEMA_VERSION = 1;

export class ClosetDB extends Dexie {
  people!: EntityTable<Person, 'id'>;
  items!: EntityTable<Item, 'id'>;
  outfits!: EntityTable<Outfit, 'id'>;
  wear!: EntityTable<WearEntry, 'id'>;
  blobs!: EntityTable<BlobRecord, 'id'>;
  settings!: EntityTable<Setting, 'key'>;

  constructor(name = DB_NAME) {
    super(name);
    // Booleans are not valid IndexedDB keys, so favorites/tombstones are filtered in memory.
    this.version(1).stores({
      people: 'id, order, updatedAt',
      items: 'id, ownerId, category, updatedAt',
      outfits: 'id, personId, updatedAt',
      wear: 'id, personId, date, [personId+date], updatedAt',
      blobs: 'id',
      settings: 'key'
    });
    // v2: index blob age so garbage collection can skip young blobs without reading their data.
    this.version(2).stores({ blobs: 'id, createdAt' });
  }
}

export const db = new ClosetDB();
