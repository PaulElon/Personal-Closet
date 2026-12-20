import type { ItemDraft, ItemImages } from '../components/ItemForm';
import { processPhoto } from './images';
import { suggestItemName } from './naming';
import { createItem, getBlob, putBlob, setItemImages, updateItem } from './repo';
import { requestPersistence } from './storage';
import type { Item } from './types';

/** Persists a draft: stores image blobs (only when changed) and creates or updates the item. */
export async function saveItemDraft(draft: ItemDraft, existing?: Item): Promise<Item> {
  // An emptied name field means "use the suggestion" (shown as its placeholder), not a nameless item.
  const fields = {
    name: draft.name.trim() || suggestItemName(draft.category, draft.colors),
    category: draft.category,
    ownerId: draft.ownerId,
    colors: draft.colors,
    seasons: draft.seasons,
    occasions: draft.occasions,
    brand: draft.brand.trim() || undefined,
    size: draft.size.trim() || undefined,
    material: draft.material.trim() || undefined,
    notes: draft.notes.trim() || undefined,
    favorite: draft.favorite,
    inLaundry: draft.inLaundry
  };

  let imageIds: { photoBlobId?: string; cutoutBlobId?: string; thumbBlobId?: string } = {};
  if (draft.imagesDirty) {
    const { photo, cutout, cutoutThumb, useCutout } = draft.images;
    let { photoThumb } = draft.images;
    const keepCutout = useCutout && cutout;
    // Switching an edited item back to its original photo: rebuild the small thumbnail.
    if (!keepCutout && photo && !photoThumb) photoThumb = (await processPhoto(photo)).thumb;
    imageIds = {
      photoBlobId: photo ? await putBlob(photo) : undefined,
      cutoutBlobId: keepCutout ? await putBlob(cutout) : undefined,
      thumbBlobId: keepCutout && cutoutThumb ? await putBlob(cutoutThumb) : photoThumb ? await putBlob(photoThumb) : undefined
    };
  }

  void requestPersistence();
  if (!existing) {
    return createItem({ ...fields, name: fields.name, ...imageIds });
  }
  await updateItem(existing.id, fields);
  if (draft.imagesDirty) {
    await setItemImages(existing.id, {
      photoBlobId: imageIds.photoBlobId,
      cutoutBlobId: imageIds.cutoutBlobId ?? null,
      thumbBlobId: imageIds.thumbBlobId
    });
  }
  return { ...existing, ...fields, ...imageIds };
}

/** Loads an existing item's images back into editable blobs. */
export async function loadItemImages(item: Item): Promise<ItemImages> {
  const [photo, cutout, thumb] = await Promise.all([getBlob(item.photoBlobId), getBlob(item.cutoutBlobId), getBlob(item.thumbBlobId)]);
  return {
    photo,
    photoThumb: cutout ? undefined : thumb,
    cutout,
    cutoutThumb: cutout ? thumb : undefined,
    useCutout: !!cutout
  };
}

export function draftFromItem(item: Item, images: ItemImages): ItemDraft {
  return {
    name: item.name,
    nameEdited: true,
    category: item.category,
    ownerId: item.ownerId,
    colors: item.colors,
    colorsEdited: true,
    seasons: item.seasons,
    occasions: item.occasions,
    brand: item.brand ?? '',
    size: item.size ?? '',
    material: item.material ?? '',
    notes: item.notes ?? '',
    favorite: item.favorite,
    inLaundry: !!item.inLaundry,
    images,
    imagesDirty: false
  };
}
