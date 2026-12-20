import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePeople } from '../lib/hooks';
import type { Id, Person } from '../lib/types';

// App-wide UI state: who is getting dressed right now (per device) and transient toasts.

interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
  /** Stays until the user acts or dismisses it. */
  sticky?: boolean;
}

interface AppState {
  people: Person[] | undefined;
  activePerson: Person | undefined;
  setActivePersonId: (id: Id) => void;
  toast: (text: string, action?: Toast['action'], opts?: { sticky?: boolean }) => void;
}

const Ctx = createContext<AppState | null>(null);
const ACTIVE_KEY = 'pc-active-person';

export function AppStateProvider({ children }: { children: ReactNode }) {
  const people = usePeople();
  const [activeId, setActiveId] = useState<string | null>(() => localStorage.getItem(ACTIVE_KEY));
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const activePerson = useMemo(() => {
    if (!people?.length) return undefined;
    return people.find((p) => p.id === activeId) ?? people[0];
  }, [people, activeId]);

  const setActivePersonId = useCallback((id: Id) => {
    localStorage.setItem(ACTIVE_KEY, id);
    setActiveId(id);
  }, []);

  const toast = useCallback((text: string, action?: Toast['action'], opts: { sticky?: boolean } = {}) => {
    const id = ++seq.current;
    setToasts((t) => [...t.filter((x) => x.text !== text).slice(-2), { id, text, action, sticky: opts.sticky }]);
    if (!opts.sticky) window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 8000 : 3200);
  }, []);
  const dismiss = (id: number) => setToasts((all) => all.filter((x) => x.id !== id));

  const value = useMemo(() => ({ people, activePerson, setActivePersonId, toast }), [people, activePerson, setActivePersonId, toast]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            <span>{t.text}</span>
            {t.action && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  t.action?.run();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
            {t.sticky && (
              <button type="button" className="toast-close" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
                ×
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppStateProvider');
  return v;
}

/** Keeps the document title in sync with the current screen (shows in the app switcher). */
export function useTitle(title: string): void {
  useEffect(() => {
    document.title = title ? `${title} | Personal Closet` : 'Personal Closet';
  }, [title]);
}
