import Dexie, { type EntityTable } from 'dexie';
import type { BlobRecord, Item, Outfit, Person, Setting, WearEntry } from './types';

export const DB_NAME = 'personal-closet';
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
    this.version(SCHEMA_VERSION).stores({
      people: 'id, order, updatedAt',
      items: 'id, ownerId, category, updatedAt',
      outfits: 'id, personId, updatedAt',
      wear: 'id, personId, date, [personId+date], updatedAt',
      blobs: 'id',
      settings: 'key'
    });
  }
}

export const db = new ClosetDB();
