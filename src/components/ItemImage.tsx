import { useBlobUrl } from '../lib/hooks';
import { categoryOf } from '../lib/taxonomy';
import type { Item } from '../lib/types';
import { Silhouette } from './Silhouette';

/** Thumbnail for an item: cutout (floats), photo (fills), or a tinted garment drawing when there's no photo. */
export function ItemImage({ item, variant = 'thumb' }: { item: Item; variant?: 'thumb' | 'full' }) {
  const isCutout = !!item.cutoutBlobId;
  const blobId = variant === 'full' ? (item.cutoutBlobId ?? item.photoBlobId) : (item.thumbBlobId ?? item.cutoutBlobId ?? item.photoBlobId);
  const url = useBlobUrl(blobId);
  const cat = categoryOf(item.category);
  if (blobId && url) {
    return <img src={url} alt="" className={isCutout ? 'img-contain' : 'img-cover'} draggable={false} loading="lazy" decoding="async" />;
  }
  return <Silhouette kind={cat.silhouette} color={item.colors[0]} className="h-[72%] w-[72%]" />;
}
