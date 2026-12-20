import { useEffect, useRef, useState } from 'react';
import { useApp, useTitle } from '../app/state';
import { IconCube, IconRotate, IconTrash, IconUpload } from '../components/Icons';
import { ModelStage, type StageHandle } from '../components/ModelStage';
import { ConfirmSheet, EmptyState, ScreenHeader, Segmented } from '../components/ui';
import { useBlobUrl } from '../lib/hooks';
import { LARGE_MODEL_BYTES, ModelFileError, detectModelFormat, formatLabel, gltfExternalRefs, isSplat, readHead } from '../lib/modelFiles';
import { formatBytes, isIOS } from '../lib/platform';
import { compressPoster, POSTER_H, POSTER_W } from '../lib/images';
import { collectGarbage, deletePerson, getDatabase, putBlob, updatePerson } from '../lib/repo';
import { navigate } from '../lib/router';
import { requestPersistence } from '../lib/storage';
import type { Person } from '../lib/types';
import type { LoadInfo } from '../three/engine';

const PITCHES: Person['viewer']['pitchFix'][] = [0, 90, 180, 270];

export function PersonDetail({ id }: { id: string }) {
  const { people, toast } = useApp();
  const person = people?.find((p) => p.id === id);
  useTitle(person?.name ?? 'Person');
  const stage = useRef<StageHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [info, setInfo] = useState<LoadInfo>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [autoRotate, setAutoRotate] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRemoveModel, setConfirmRemoveModel] = useState(false);
  const [name, setName] = useState('');
  const pendingPoster = useRef(false);
  const posterTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(posterTimer.current), []);
  // The brightness slider owns its value while in use (the 3D view follows it live) and saves on release.
  // It only takes the stored value when it isn't focused, so a slow save can never move it backwards.
  const slider = useRef<HTMLInputElement>(null);
  const savedExposure = person?.viewer.exposure ?? 1;
  const [exposure, setExposure] = useState(savedExposure);
  const latestExposure = useRef(exposure);
  latestExposure.current = exposure;
  const latestPerson = useRef(person);
  latestPerson.current = person;
  const exposureTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(exposureTimer.current), []);
  useEffect(() => {
    if (document.activeElement !== slider.current && exposureTimer.current === undefined) setExposure(savedExposure);
  }, [savedExposure]);
  const previousModel = useRef<Person['model'] | undefined>(undefined);
  const modelUrl = useBlobUrl(person?.model && person.model.format === 'usdz' ? person.model.blobId : undefined);

  useEffect(() => {
    if (person) setName(person.name);
  }, [person?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!people) return null;
  if (!person) {
    return (
      <div className="screen">
        <ScreenHeader title="Person not found" back="/people" />
        <EmptyState title="This person was removed" body="They may have been deleted on this or another device." />
      </div>
    );
  }

  async function upload(file: File) {
    if (!person) return;
    setError(undefined);
    try {
      const head = await readHead(file);
      const format = detectModelFormat(file.name, head);
      if (format === 'gltf') {
        const refs = gltfExternalRefs(JSON.parse(await file.text()));
        if (refs.length) {
          throw new ModelFileError(
            `This .gltf points to ${refs.length} separate file${refs.length > 1 ? 's' : ''} (${refs.slice(0, 2).join(', ')}). Export it as a single .glb instead.`
          );
        }
      }
      if (file.size > LARGE_MODEL_BYTES) {
        toast(`Large file (${formatBytes(file.size)}). It may load slowly on iPhone; see the 3D guide for shrinking it.`);
      }
      setBusy('Saving model…');
      const blobId = await putBlob(file);
      previousModel.current = person.model;
      pendingPoster.current = true;
      await updatePerson(person.id, {
        model: { blobId, format, fileName: file.name, bytes: file.size, addedAt: Date.now() },
        useMannequin: false,
        viewer: { pitchFix: 0, yaw: 0, exposure: 1, lighting: undefined }
      });
      setBusy('Loading model…');
      void requestPersistence();
    } catch (e) {
      setBusy(undefined);
      setError(e instanceof Error ? e.message : 'That file couldn’t be used.');
    }
  }

  async function onLoaded(loaded: LoadInfo) {
    setInfo(loaded);
    if (!person) return;
    if (pendingPoster.current) {
      pendingPoster.current = false;
      setBusy('Making a thumbnail…');
      try {
        const poster = await stage.current?.snapshot(POSTER_W, POSTER_H);
        if (poster && person.model) {
          const posterBlobId = await putBlob(await compressPoster(poster));
          await updatePerson(person.id, { model: { ...person.model, posterBlobId } });
        }
        await collectGarbage();
      } catch (e) {
        console.warn('Poster capture failed', e);
      }
      toast(`${person.name}’s 3D model is ready.`);
      previousModel.current = undefined;
      setBusy(undefined);
    }
  }

  async function onLoadError(message: string) {
    if (!person) return;
    setBusy(undefined);
    if (pendingPoster.current) {
      // A fresh upload failed to render: go back to what was there before.
      pendingPoster.current = false;
      await updatePerson(person.id, { model: previousModel.current, useMannequin: !previousModel.current });
      await collectGarbage();
      setError(`${message} Your previous model was kept.`);
    }
  }

  /** Re-renders the person's thumbnail after a view change. Best effort: failures only keep the old poster. */
  async function refreshPoster() {
    const modelBlobId = person?.model?.blobId;
    if (!person || !modelBlobId) return;
    try {
      const png = await stage.current?.snapshot(POSTER_W, POSTER_H);
      if (!png) return;
      const poster = await compressPoster(png);
      // The model may have been replaced or removed while rendering: don't attach a poster to the wrong one.
      const latest = await getDatabase().people.get(person.id);
      if (!latest?.model || latest.model.blobId !== modelBlobId) return;
      const posterBlobId = await putBlob(poster);
      await updatePerson(person.id, { model: { ...latest.model, posterBlobId } });
      await collectGarbage();
    } catch (e) {
      console.warn('Poster refresh failed', e);
    }
  }

  // One poster refresh after a burst of view changes, not one per tap.
  const schedulePoster = () => {
    window.clearTimeout(posterTimer.current);
    posterTimer.current = window.setTimeout(() => void refreshPoster(), 500);
  };

  // Saves the slider's value once the user pauses (or on release / blur), not on every step.
  const commitExposure = () => {
    window.clearTimeout(exposureTimer.current);
    exposureTimer.current = undefined;
    const p = latestPerson.current;
    const value = latestExposure.current;
    if (!p || value === p.viewer.exposure) return;
    void updatePerson(p.id, { viewer: { ...p.viewer, exposure: value } }).then(() => {
      if (p.model) schedulePoster();
    });
  };
  const changeExposure = (value: number) => {
    setExposure(value);
    latestExposure.current = value;
    window.clearTimeout(exposureTimer.current);
    exposureTimer.current = window.setTimeout(commitExposure, 400);
  };

  const setViewer = (patch: Partial<Person['viewer']>) => {
    void updatePerson(person.id, { viewer: { ...person.viewer, ...patch } }).then(() => {
      if (person.model) schedulePoster();
    });
  };

  const hasModel = !!person.model && !person.useMannequin;

  return (
    <div className="screen">
      <ScreenHeader
        title={person.name}
        back="/people"
        subtitle={hasModel && person.model ? `${formatLabel(person.model.format)}, ${formatBytes(person.model.bytes)}` : 'Showing the mannequin until you add a 3D scan.'}
        actions={
          <button type="button" className="icon-btn" aria-label={`Remove ${person.name}`} onClick={() => setConfirmDelete(true)}>
            <IconTrash />
          </button>
        }
      />
      <div className="grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-start">
        <div className="grid gap-3">
          <ModelStage
            ref={stage}
            person={exposure === person.viewer.exposure ? person : { ...person, viewer: { ...person.viewer, exposure } }}
            className="mx-auto w-full max-w-[460px]"
            // Fit between the title and the tab bar so the floor and feet are visible without scrolling.
            style={{ height: 'clamp(300px, calc(100dvh - 250px), 644px)' }}
            autoRotate={autoRotate}
            onLoaded={(i) => void onLoaded(i)}
            onError={(m) => void onLoadError(m)}
          />
          <p className="meta text-center text-[13px]">Drag to turn, pinch to zoom</p>
        </div>

        <div className="grid gap-6">
          <section className="grid gap-3">
            <h2 className="section-title">3D model</h2>
            <p className="meta text-[14.5px]">
              GLB works best. USDZ, glTF, OBJ and Gaussian splats (PLY, SPZ, SPLAT, KSPLAT, SOG) also open. The file stays on this device.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={() => fileInput.current?.click()} disabled={!!busy}>
                <IconUpload size={18} /> {hasModel ? 'Replace 3D model' : 'Upload 3D model'}
              </button>
              {hasModel && (
                <button type="button" className="btn btn-secondary" onClick={() => setConfirmRemoveModel(true)} disabled={!!busy}>
                  Use mannequin
                </button>
              )}
              {hasModel && person.model?.format === 'usdz' && isIOS() && modelUrl && (
                <a rel="ar" href={modelUrl} className="btn btn-secondary">
                  {/* AR Quick Look requires an <img> child */}
                  <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" width={1} height={1} />
                  <IconCube size={18} /> View in AR
                </a>
              )}
            </div>
            {/* No accept filter on purpose: iOS greys out .glb/.ply files it doesn't recognise. */}
            <input
              ref={fileInput}
              type="file"
              hidden
              data-testid="model-input"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void upload(f);
              }}
            />
            {busy && <p className="meta animate-pulse text-sm">{busy}</p>}
            {error && (
              <p className="text-sm text-[var(--color-danger)]" role="alert">
                {error}
              </p>
            )}
            {info && hasModel && (
              <p className="meta text-[13px]">
                {info.kind === 'splat' ? `${info.splats.toLocaleString()} splats` : `${info.triangles.toLocaleString()} triangles`}
                {info.heightMeters > 0.3 && info.heightMeters < 3 ? `, ${info.heightMeters.toFixed(2)} m tall` : ''}
                {info.maxTexture > 0 ? `, textures up to ${info.maxTexture.toLocaleString()} px` : ''}
              </p>
            )}
            <button type="button" className="btn btn-ghost btn-sm -ml-3 w-fit" onClick={() => navigate('/guide')}>
              How to get a realistic 3D scan
            </button>
          </section>

          <section className="grid gap-3">
            <h2 className="section-title">View</h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => stage.current?.resetView()}>
                Reset view
              </button>
              <button type="button" className="btn btn-secondary btn-sm" aria-pressed={autoRotate} onClick={() => setAutoRotate(!autoRotate)}>
                <IconRotate size={18} /> {autoRotate ? 'Stop turning' : 'Turn slowly'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setViewer({ pitchFix: PITCHES[(PITCHES.indexOf(person.viewer.pitchFix) + 1) % PITCHES.length] ?? 0 })}
              >
                Stand upright
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setViewer({ yaw: (person.viewer.yaw + 90) % 360 })}>
                Face forward
              </button>
            </div>
            {hasModel && info?.kind === 'mesh' && info.maxTexture > 0 && (
              <div className="field">
                <span aria-hidden="true">Lighting</span>
                <Segmented
                  label="Lighting"
                  value={person.viewer.lighting ?? info.suggestedLighting}
                  onChange={(lighting) => setViewer({ lighting })}
                  options={[
                    { value: 'scan', label: 'As scanned' },
                    { value: 'studio', label: 'Studio light' }
                  ]}
                />
                <p className="meta text-[13px]">
                  {(person.viewer.lighting ?? info.suggestedLighting) === 'scan'
                    ? 'Shows the colors and light exactly as your scan captured them. Most lifelike for phone scans.'
                    : 'Relights the model with soft studio light. Best for models with full material maps.'}
                </p>
              </div>
            )}
            <label className="field max-w-sm">
              <span>Brightness</span>
              <input
                type="range"
                min={0.4}
                max={2}
                step={0.05}
                ref={slider}
                value={exposure}
                // While dragging only the 3D view updates (local state); the value is saved once, on release.
                onChange={(e) => changeExposure(Number(e.target.value))}
                onPointerUp={commitExposure}
                onBlur={commitExposure}
                className="accent-[var(--color-brass)]"
              />
            </label>
            {hasModel && isSplat(person.model!.format) && (
              <p className="meta text-[13px]">Gaussian splats keep the scan’s own lighting, so brightness has less effect.</p>
            )}
          </section>

          <section className="grid gap-3">
            <h2 className="section-title">Name</h2>
            <form
              className="flex max-w-sm gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim() && name.trim() !== person.name) {
                  void updatePerson(person.id, { name: name.trim() }).then(() => toast('Name updated.'));
                }
              }}
            >
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
              <button type="submit" className="btn btn-secondary" disabled={!name.trim() || name.trim() === person.name}>
                Save
              </button>
            </form>
          </section>
        </div>
      </div>

      <ConfirmSheet
        open={confirmRemoveModel}
        title="Switch back to the mannequin?"
        body="The 3D file is removed from this device. You can upload it again any time."
        confirmLabel="Remove 3D model"
        danger
        onClose={() => setConfirmRemoveModel(false)}
        onConfirm={async () => {
          await updatePerson(person.id, { model: undefined, useMannequin: true });
          await collectGarbage();
          setInfo(undefined);
        }}
      />
      <ConfirmSheet
        open={confirmDelete}
        title={`Remove ${person.name}?`}
        body={`This deletes ${person.name}’s 3D model, outfits and personal items. Shared items stay.`}
        confirmLabel={`Remove ${person.name}`}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deletePerson(person.id);
          toast(`${person.name} removed.`);
          navigate('/people', { replace: true });
        }}
      />
    </div>
  );
}
