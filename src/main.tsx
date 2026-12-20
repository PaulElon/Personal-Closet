import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AppStateProvider, useApp } from './app/state';
import { setUpdateChecker, setUpdateReady } from './lib/updates';
import './styles.css';

// Service worker: precaches the app so it opens offline from the Home Screen. See src/lib/updates.ts.
function UpdatePrompt() {
  const { toast } = useApp();
  useEffect(() => {
    if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
    let timer = 0;
    let onVisible: (() => void) | null = null;
    void import('virtual:pwa-register').then(({ registerSW }) => {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setUpdateReady(() => void updateSW(true));
          // Stays until tapped or dismissed: updating can't be done anywhere else (WCAG 2.2.1).
          toast('A new version of Personal Closet is ready.', { label: 'Reload', run: () => void updateSW(true) }, { sticky: true });
        },
        onRegisteredSW(_url: string, registration: ServiceWorkerRegistration | undefined) {
          if (!registration) return;
          const check = async () => {
            if (!navigator.onLine) return false;
            try {
              await registration.update();
            } catch {
              // Offline or the server is unreachable: try again later.
            }
            return !!(registration.installing || registration.waiting);
          };
          setUpdateChecker(check);
          timer = window.setInterval(() => void check(), 60 * 60_000);
          onVisible = () => {
            if (document.visibilityState === 'visible') void check();
          };
          document.addEventListener('visibilitychange', onVisible);
        },
        onRegisterError(err: unknown) {
          console.warn('Service worker registration failed', err);
        }
      });
    });
    return () => {
      window.clearInterval(timer);
      if (onVisible) document.removeEventListener('visibilitychange', onVisible);
    };
  }, [toast]);
  return null;
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');
createRoot(root).render(
  <StrictMode>
    <AppStateProvider>
      <App />
      <UpdatePrompt />
    </AppStateProvider>
  </StrictMode>
);
