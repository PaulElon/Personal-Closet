export interface StorageInfo {
  usage: number;
  quota: number;
  persisted: boolean;
}

export async function storageInfo(): Promise<StorageInfo> {
  const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  const est = s?.estimate ? await s.estimate().catch(() => ({ usage: 0, quota: 0 })) : { usage: 0, quota: 0 };
  const persisted = s?.persisted ? await s.persisted().catch(() => false) : false;
  return { usage: est.usage ?? 0, quota: est.quota ?? 0, persisted };
}

/**
 * Asks the browser not to evict our data under storage pressure. Safari grants this to
 * Home Screen web apps; it's harmless to call repeatedly.
 */
export async function requestPersistence(): Promise<boolean> {
  const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!s?.persist) return false;
  try {
    if (await s.persisted()) return true;
    return await s.persist();
  } catch {
    return false;
  }
}
