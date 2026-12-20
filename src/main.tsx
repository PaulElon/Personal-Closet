import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AppStateProvider, useApp } from './app/state';
import './styles.css';

// Service worker: precaches the app so it opens offline from the Home Screen. Updates are applied
// only when the user taps "Reload", never in the middle of adding items.
let applyUpdate: ((reload?: boolean) => Promise<void>) | null = null;

function UpdatePrompt() {
  const { toast } = useApp();
  useEffect(() => {
    if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
    void import('virtual:pwa-register').then(({ registerSW }) => {
      applyUpdate = registerSW({
        immediate: true,
        onNeedRefresh() {
          toast('A new version of Personal Closet is ready.', { label: 'Reload', run: () => void applyUpdate?.(true) });
        },
        onRegisterError(err: unknown) {
          console.warn('Service worker registration failed', err);
        }
      });
    });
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
