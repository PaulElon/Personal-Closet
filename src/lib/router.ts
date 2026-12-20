import { useEffect, useSyncExternalStore } from 'react';

// Tiny hash router: works from any sub-path (GitHub Pages) and inside an installed Home Screen app
// without server rewrites. Routes look like #/closet, #/item/<id>, #/dress?outfit=<id>.
// history.state carries an in-app depth so "Back" never leaves the app or lands on a blank page.

export interface Route {
  path: string;
  segments: string[];
  query: URLSearchParams;
}

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/';
  const [pathPart = '/', queryPart = ''] = raw.split('?');
  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
  // A malformed link (e.g. #/item/%E0) must not crash the app (review L4).
  const decode = (seg: string) => {
    try {
      return decodeURIComponent(seg);
    } catch {
      return seg;
    }
  };
  return { path, segments: path.split('/').filter(Boolean).map(decode), query: new URLSearchParams(queryPart) };
}

let current = typeof window !== 'undefined' ? parseHash(window.location.hash) : parseHash('');
const listeners = new Set<() => void>();
let changes = 0;

/** How many times the route has changed since launch (0 = still on the screen the app opened on). */
export function routeChanges(): number {
  return changes;
}

// Scroll positions per screen, restored when coming Back to it (review M3). The browser's own restoration
// can't work here: screens render their lists only after IndexedDB answers.
const routeKey = (r: Route) => `${r.path}?${r.query.toString()}`;
const scrollPositions = new Map<string, number>();
let cameBack = false;

function sync() {
  const next = parseHash(window.location.hash);
  if (next.path === current.path && next.query.toString() === current.query.toString()) return;
  scrollPositions.set(routeKey(current), window.scrollY);
  current = next;
  changes++;
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined') {
  if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
  // Back between hash URLs fires popstate and then hashchange; only a hashchange that actually changes the
  // route (a typed or linked URL) counts as fresh navigation.
  window.addEventListener('hashchange', () => {
    const before = current;
    sync();
    if (current !== before) cameBack = false;
  });
  window.addEventListener('popstate', () => {
    cameBack = true;
    sync();
    window.scrollTo({ top: 0 });
  });
}

/**
 * Restores this screen's scroll position after Back, once its content is on screen (`ready`).
 * Screens that open fresh (not via Back) start at the top.
 */
export function useScrollRestore(ready: boolean): void {
  useEffect(() => {
    if (!ready || !cameBack) return;
    cameBack = false;
    const y = scrollPositions.get(routeKey(current));
    if (y) requestAnimationFrame(() => window.scrollTo({ top: y }));
  }, [ready]);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

function depth(): number {
  const s = window.history.state as { depth?: number } | null;
  return typeof s?.depth === 'number' ? s.depth : 0;
}

export function navigate(to: string, opts: { replace?: boolean } = {}): void {
  cameBack = false;
  const hash = to.startsWith('#') ? to : `#${to}`;
  if (opts.replace) window.history.replaceState({ depth: depth() }, '', hash);
  else if (window.location.hash !== hash) window.history.pushState({ depth: depth() + 1 }, '', hash);
  sync();
  window.scrollTo({ top: 0 });
}

/** Back within the app when possible, otherwise replace with a sensible parent screen. */
export function goBack(fallback: string): void {
  if (depth() > 0) window.history.back();
  else navigate(fallback, { replace: true });
}
