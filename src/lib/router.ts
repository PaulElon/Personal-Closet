import { useSyncExternalStore } from 'react';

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

function sync() {
  const next = parseHash(window.location.hash);
  if (next.path === current.path && next.query.toString() === current.query.toString()) return;
  current = next;
  changes++;
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', sync);
  window.addEventListener('popstate', sync);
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
