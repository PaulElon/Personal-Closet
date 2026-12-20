import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { localDate } from './ids';
import { getBlob, getDatabase, live } from './repo';
import type { Id, Item, Outfit, Person, WearEntry } from './types';

// Live queries re-render automatically whenever IndexedDB changes (in this tab or another).
// `undefined` means "still loading" — screens show nothing rather than an empty state flash.

export function usePeople(): Person[] | undefined {
  return useLiveQuery(async () => (await getDatabase().people.orderBy('order').toArray()).filter(live), []);
}

export function useItems(): Item[] | undefined {
  return useLiveQuery(async () => (await getDatabase().items.toArray()).filter(live), []);
}

export function useItem(id: Id | undefined): Item | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    const i = await getDatabase().items.get(id);
    return live(i) ? i : null;
  }, [id]);
}

export function useOutfits(): Outfit[] | undefined {
  return useLiveQuery(async () => (await getDatabase().outfits.toArray()).filter(live), []);
}

export function useOutfit(id: Id | undefined): Outfit | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    const o = await getDatabase().outfits.get(id);
    return live(o) ? o : null;
  }, [id]);
}

export function useWear(): WearEntry[] | undefined {
  return useLiveQuery(async () => (await getDatabase().wear.toArray()).filter(live), []);
}

// ---------- object URLs for stored blobs (ref-counted, revoked shortly after last use) ----------

const urlCache = new Map<string, { url: string; refs: number; timer?: ReturnType<typeof setTimeout> }>();
const pending = new Map<string, Promise<string | null>>();

async function acquire(id: string): Promise<string | null> {
  const hit = urlCache.get(id);
  if (hit) {
    hit.refs++;
    if (hit.timer) clearTimeout(hit.timer);
    hit.timer = undefined;
    return hit.url;
  }
  let p = pending.get(id);
  if (!p) {
    // A failed read must not stay cached, or that image would be broken until the app reloads (review L5).
    p = getBlob(id)
      .then((b) => (b ? URL.createObjectURL(b) : null))
      .catch((e: unknown) => {
        console.warn('Could not read a stored image', e);
        return null;
      });
    pending.set(id, p);
  }
  const url = await p;
  if (pending.get(id) === p) pending.delete(id);
  if (!url) return null;
  const again = urlCache.get(id);
  if (again) {
    if (again.url !== url) URL.revokeObjectURL(url);
    again.refs++;
    if (again.timer) clearTimeout(again.timer);
    again.timer = undefined;
    return again.url;
  }
  urlCache.set(id, { url, refs: 1 });
  return url;
}

function release(id: string): void {
  const hit = urlCache.get(id);
  if (!hit) return;
  hit.refs = Math.max(0, hit.refs - 1);
  if (hit.refs === 0) {
    hit.timer = setTimeout(() => {
      const h = urlCache.get(id);
      if (h && h.refs === 0) {
        URL.revokeObjectURL(h.url);
        urlCache.delete(id);
      }
    }, 30_000);
  }
}

export function useBlobUrl(id: Id | undefined): string | undefined {
  // Seed from the cache so an image already shown elsewhere appears on the first render, without
  // flashing the placeholder drawing first (review M12).
  const [state, setState] = useState<{ id?: Id; url?: string }>(() => (id && urlCache.has(id) ? { id, url: urlCache.get(id)!.url } : {}));
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let acquired = false;
    void acquire(id).then((url) => {
      acquired = url !== null;
      if (cancelled) {
        if (acquired) release(id);
        return;
      }
      setState({ id, url: url ?? undefined });
    });
    return () => {
      cancelled = true;
      if (acquired) release(id);
    };
  }, [id]);
  if (!id) return undefined;
  return state.id === id ? state.url : urlCache.get(id)?.url;
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false));
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/**
 * Today's local date (YYYY-MM-DD) that rolls over at midnight. iOS keeps Home Screen apps in memory
 * overnight, so a date computed once at render would still say yesterday in the morning (review H5).
 * Updates on a timer set for the next midnight and whenever the app becomes visible or focused again.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => localDate());
  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = window.setTimeout(() => {
        setToday(localDate());
        schedule();
      }, next.getTime() - now.getTime());
    };
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      setToday(localDate());
      schedule();
    };
    schedule();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
    };
  }, []);
  return today;
}
