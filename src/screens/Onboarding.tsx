import { useRef, useState, type FormEvent } from 'react';
import { importBackup } from '../lib/backup';
import { useMediaQuery } from '../lib/hooks';
import { isIOS, isStandalone } from '../lib/platform';
import { createPerson } from '../lib/repo';
import { requestPersistence } from '../lib/storage';
import { IconShare } from '../components/Icons';
import { ModelStage } from '../components/ModelStage';

export function Onboarding() {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const showInstall = isIOS() && !isStandalone();

  async function start(e: FormEvent) {
    e.preventDefault();
    if (!first.trim()) {
      setError('Add at least one name to start.');
      return;
    }
    setBusy(true);
    await createPerson(first, 0);
    if (second.trim()) await createPerson(second, 1);
    void requestPersistence();
  }

  async function restore(file: File) {
    setBusy(true);
    setError(undefined);
    try {
      await importBackup(file, { mode: 'replace' });
      void requestPersistence();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That backup couldn’t be restored.');
      setBusy(false);
    }
  }

  return (
    <main className="app-shell">
      <div className="mx-auto grid min-h-[100dvh] max-w-5xl content-center gap-8 px-6 py-8 md:grid-cols-[1fr_1fr] md:items-center">
        <ModelStage person={undefined} demo autoRotate={!reduceMotion} className="mx-auto aspect-[3/4.2] h-[34dvh] max-h-[560px] md:h-auto md:w-[78%]" />
        <div>
          <h1 className="display m-0 text-[44px] md:text-[56px]">Personal Closet</h1>
          <p className="meta mt-3 max-w-[34ch] text-[17px]">
            Every piece you own, both of you in 3D, and a quick swipe to decide what to wear.
          </p>
          <form onSubmit={start} className="mt-8 grid max-w-sm gap-4">
            <label className="field">
              <span>Your name</span>
              <input className="input" value={first} onChange={(e) => setFirst(e.target.value)} autoComplete="given-name" autoFocus />
            </label>
            <label className="field">
              <span>Partner’s name (optional)</span>
              <input className="input" value={second} onChange={(e) => setSecond(e.target.value)} autoComplete="off" />
            </label>
            {error && (
              <p className="text-sm text-[var(--color-danger)]" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn-primary mt-1" disabled={busy}>
              Start our closet
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => fileInput.current?.click()} disabled={busy}>
              Restore from a backup
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".zip,application/zip"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void restore(f);
              }}
            />
          </form>
          {showInstall && (
            <p className="meta mt-8 flex max-w-sm items-start gap-2 text-[14px]">
              <IconShare size={18} className="mt-0.5 flex-none" />
              <span>
                To install, tap Share in Safari, then <strong>Add to Home Screen</strong>. The installed app keeps your closet safe from
                Safari’s data clean-up.
              </span>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
