// Domain types. Every persisted record is sync-ready: string UUID id, createdAt/updatedAt (epoch ms)
// and an optional `deleted` tombstone so merges between devices (backup import today, cloud sync later)
// can resolve with last-write-wins per record.

export type Id = string;

export interface BaseRecord {
  id: Id;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export type SlotId =
  | 'headwear'
  | 'eyewear'
  | 'neckwear'
  | 'top'
  | 'midlayer'
  | 'outerwear'
  | 'onepiece'
  | 'bottom'
  | 'legwear'
  | 'footwear'
  | 'belt'
  | 'bag'
  | 'jewelry'
  | 'handwear'
  | 'extras';

export type Season = 'spring' | 'summer' | 'fall' | 'winter';
export type Occasion = 'casual' | 'work' | 'formal' | 'active' | 'lounge' | 'going-out' | 'travel';

export type ModelFormat = 'glb' | 'gltf' | 'usdz' | 'usd' | 'obj' | 'ply-splat' | 'ply-mesh' | 'spz' | 'splat' | 'ksplat' | 'sog';

/** 'scan' = show the capture's own (baked, real-world) lighting; 'studio' = physically based studio lighting. */
export type LightingMode = 'scan' | 'studio';

export interface ViewerPrefs {
  /** Extra rotation (degrees) applied around X to fix Z-up or upside-down exports. */
  pitchFix: 0 | 90 | 180 | 270;
  /** Initial turn around Y (degrees) so the model faces the camera. */
  yaw: number;
  exposure: number;
  /** Unset = automatic (as scanned for photogrammetry textures, studio otherwise). */
  lighting?: LightingMode;
}

export interface Person extends BaseRecord {
  name: string;
  /** Accent hex used for this person's chips. */
  color: string;
  order: number;
  model?: {
    blobId: Id;
    format: ModelFormat;
    fileName: string;
    bytes: number;
    posterBlobId?: Id;
    addedAt: number;
  };
  /** Built-in procedural mannequin shown until a real model is uploaded. */
  useMannequin?: boolean;
  viewer: ViewerPrefs;
}

/** 'shared' items show up for everyone. */
export type OwnerId = Id | 'shared';

export interface Item extends BaseRecord {
  ownerId: OwnerId;
  name: string;
  category: string;
  colors: string[];
  brand?: string;
  size?: string;
  material?: string;
  seasons: Season[];
  occasions: Occasion[];
  tags: string[];
  notes?: string;
  favorite: boolean;
  inLaundry?: boolean;
  /** Downscaled original photo (JPEG). */
  photoBlobId?: Id;
  /** Background-removed version (PNG with alpha). */
  cutoutBlobId?: Id;
  /** Small display image derived from cutout if present, else photo. */
  thumbBlobId?: Id;
  price?: number;
  wearCount: number;
  lastWornOn?: string;
  isSample?: boolean;
}

export interface OutfitPiece {
  slot: SlotId;
  itemId: Id;
}

export interface Outfit extends BaseRecord {
  personId: Id;
  name: string;
  pieces: OutfitPiece[];
  favorite: boolean;
  occasions: Occasion[];
  seasons: Season[];
  notes?: string;
  lastWornOn?: string;
  wearCount: number;
}

export type WearKind = 'worn' | 'planned';

export interface WearEntry extends BaseRecord {
  personId: Id;
  /** Local calendar date YYYY-MM-DD. */
  date: string;
  kind: WearKind;
  outfitId?: Id;
  itemIds: Id[];
}

export interface BlobRecord {
  id: Id;
  /** The file, stored natively. Absent when the browser refused to store Blobs (see `data`). */
  blob?: Blob;
  /** Raw bytes, used where IndexedDB can't hold Blobs (Safari Private Browsing, WebKit ephemeral sessions). */
  data?: ArrayBuffer;
  type: string;
  bytes: number;
  createdAt: number;
}

export interface Setting {
  key: string;
  value: unknown;
  updatedAt: number;
}

export type Selection = Partial<Record<SlotId, Id[]>>;
