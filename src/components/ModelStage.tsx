import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DEFAULT_VIEWER, getBlob } from '../lib/repo';
import type { Person } from '../lib/types';
import type { LoadInfo, ModelViewer } from '../three/engine';

// The arched mirror with a live 3D view of a person (their scan, or the built-in mannequin).
// three.js is loaded lazily the first time a stage mounts, keeping the initial app load small.

export interface StageHandle {
  snapshot: (w?: number, h?: number) => Promise<Blob | null>;
  resetView: () => void;
  viewer: () => ModelViewer | null;
}

type Status = { state: 'loading'; progress?: string } | { state: 'ready'; info: LoadInfo } | { state: 'error'; message: string };

export const ModelStage = forwardRef<
  StageHandle,
  {
    person: Person | undefined;
    /** Show the mannequin even without a person (onboarding). */
    demo?: boolean;
    className?: string;
    style?: CSSProperties;
    autoRotate?: boolean;
    onLoaded?: (info: LoadInfo) => void;
    onError?: (message: string) => void;
    children?: ReactNode;
  }
>(function ModelStage({ person, demo = false, className = '', style, autoRotate = false, onLoaded, onError, children }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<ModelViewer | null>(null);
  const [status, setStatus] = useState<Status>({ state: 'loading' });
  const [lost, setLost] = useState(0);
  const [viewerReady, setViewerReady] = useState(0);
  const callbacks = useRef({ onLoaded, onError });
  callbacks.current = { onLoaded, onError };

  const modelKey = person ? `${person.id}:${person.useMannequin ? 'mannequin' : (person.model?.blobId ?? 'mannequin')}` : demo ? 'demo' : 'none';
  const prefs = person?.viewer ?? DEFAULT_VIEWER;
  const prefsKey = `${prefs.pitchFix}:${prefs.yaw}:${prefs.exposure}:${prefs.lighting ?? 'auto'}`;

  useImperativeHandle(ref, () => ({
    snapshot: async (w, h) => (viewerRef.current ? viewerRef.current.snapshot(w, h) : null),
    resetView: () => viewerRef.current?.resetView(),
    viewer: () => viewerRef.current
  }));

  // Create the WebGL viewer once per mount (and again after a lost GPU context).
  useEffect(() => {
    let disposed = false;
    let viewer: ModelViewer | null = null;
    void import('../three/engine').then(({ ModelViewer }) => {
      if (disposed || !host.current) return;
      try {
        viewer = new ModelViewer(host.current);
      } catch {
        setStatus({ state: 'error', message: '3D isn’t available on this device right now.' });
        return;
      }
      viewer.onContextLost = () => setLost((n) => n + 1);
      viewerRef.current = viewer;
      setStatus({ state: 'loading' });
      setViewerReady((n) => n + 1);
    });
    return () => {
      disposed = true;
      viewer?.dispose();
      if (viewerRef.current === viewer) viewerRef.current = null;
    };
  }, [lost]);

  // (Re)load the model when the person or their model changes.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || (!person && !demo)) return;
    let cancelled = false;
    setStatus({ state: 'loading' });
    void (async () => {
      try {
        const model = person?.model;
        let info: LoadInfo;
        if (person && model && !person.useMannequin) {
          const blob = await getBlob(model.blobId);
          if (!blob) throw new Error('The 3D file for this person is missing. Upload it again.');
          info = await viewer.load({ kind: 'file', blob, format: model.format, fileName: model.fileName }, person.viewer);
        } else {
          info = await viewer.load({ kind: 'mannequin' }, person?.viewer ?? DEFAULT_VIEWER);
        }
        if (cancelled) return;
        setStatus({ state: 'ready', info });
        callbacks.current.onLoaded?.(info);
      } catch (e) {
        if (cancelled || (e instanceof DOMException && e.name === 'AbortError')) return;
        const message = e instanceof Error && e.message ? e.message : 'This 3D file couldn’t be opened.';
        setStatus({ state: 'error', message });
        callbacks.current.onError?.(message);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the model identity changes
  }, [modelKey, viewerReady]);

  useEffect(() => {
    if (person && status.state === 'ready') viewerRef.current?.applyPrefs(person.viewer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- prefsKey captures the relevant fields
  }, [prefsKey, status.state]);

  useEffect(() => {
    viewerRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate, viewerReady]);

  return (
    <div className={`mirror ${className}`} style={style} data-stage-state={status.state}>
      <div className="mirror-floor" aria-hidden="true" />
      <div ref={host} className="absolute inset-0 z-[1]" />
      {status.state === 'loading' && (
        <div className="absolute inset-0 z-[3] grid place-items-center">
          <span className="meta animate-pulse text-sm">Loading 3D…</span>
        </div>
      )}
      {status.state === 'error' && (
        <div className="absolute inset-x-6 bottom-8 z-[3] rounded-xl bg-[var(--color-surface)] p-3 text-sm" role="alert">
          {status.message}
        </div>
      )}
      {children}
    </div>
  );
});
