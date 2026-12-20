import { useSyncExternalStore } from 'react';

// App updates (service worker). Updates are applied only when the user taps Reload, never in the middle of
// adding items. iOS Home Screen apps resumed from the background don't reload the page, so the app also
// checks for a new version whenever it becomes visible and every hour (review M10).

let apply: (() => void) | null = null;
let check: (() => Promise<boolean>) | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setUpdateReady(run: () => void): void {
  apply = run;
  emit();
}

export function setUpdateChecker(run: () => Promise<boolean>): void {
  check = run;
  emit();
}

/** Asks the server for a new version now. True if one was found (it then downloads; Reload appears when ready). */
export async function checkForUpdate(): Promise<boolean> {
  return (await check?.()) ?? false;
}

export function useUpdate(): { ready: boolean; reload: () => void; canCheck: boolean } {
  const ready = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => apply,
    () => apply
  );
  const canCheck = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => check !== null,
    () => false
  );
  return { ready: !!ready, reload: () => apply?.(), canCheck };
}
