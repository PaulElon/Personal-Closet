import { useEffect, useMemo, useRef, useState } from 'react';
import { removeBackground } from '../lib/bgremove';
import { nearestColorName } from '../lib/colors';
import { processCutout, processPhoto } from '../lib/images';
import { suggestItemName } from '../lib/naming';
import { OCCASIONS, SEASONS, categoryOf } from '../lib/taxonomy';
import type { Occasion, OwnerId, Person, Season } from '../lib/types';
import { CategoryButton, CategoryPicker } from './CategoryPicker';
import { IconCamera, IconClose, IconHeart, IconLaundry, IconPlus, IconWand } from './Icons';
import { PersonPills } from './PersonPills';
import { Silhouette } from './Silhouette';
import { ChipToggle, Progress } from './ui';

export interface ItemImages {
  photo?: Blob;
  photoThumb?: Blob;
  cutout?: Blob;
  cutoutThumb?: Blob;
  /** Show the background-removed version when both exist. */
  useCutout: boolean;
}

export interface ItemDraft {
  name: string;
  nameEdited: boolean;
  category: string;
  ownerId: OwnerId;
  colors: string[];
  colorsEdited: boolean;
  seasons: Season[];
  occasions: Occasion[];
  brand: string;
  size: string;
  material: string;
  notes: string;
  favorite: boolean;
  inLaundry: boolean;
  images: ItemImages;
  imagesDirty: boolean;
}

export function emptyDraft(ownerId: OwnerId): ItemDraft {
  return {
    name: '',
    nameEdited: false,
    category: 't-shirt',
    ownerId,
    colors: [],
    colorsEdited: false,
    seasons: [],
    occasions: [],
    brand: '',
    size: '',
    material: '',
    notes: '',
    favorite: false,
    inLaundry: false,
    images: { useCutout: false },
    imagesDirty: false
  };
}

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

/**
 * Object URL for a blob. Created during render so the <img> gets the new URL in the same commit; the old
 * URL is revoked only after that commit. Revoking first (and setting the new URL a render later) left the
 * DOM briefly pointing at a revoked URL, which fails if the image hadn't finished loading.
 */
function useObjectUrl(blob: Blob | undefined): string | undefined {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : undefined), [blob]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return url;
}

export function ItemForm({
  draft,
  onChange,
  people,
  autoRemoveBg = false,
  onBusyChange
}: {
  draft: ItemDraft;
  onChange: (next: ItemDraft) => void;
  people: Person[];
  autoRemoveBg?: boolean;
  /** True while a background removal is running; the parent should hold Save until it finishes. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [more, setMore] = useState(!!(draft.brand || draft.size || draft.material || draft.notes));
  const [bg, setBg] = useState<{ phase: 'idle' | 'download' | 'process' | 'error'; value: number; message?: string }>({ phase: 'idle', value: 0 });
  const replaceInput = useRef<HTMLInputElement>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  // Results of async work that finishes after this form is gone (e.g. "Save and next" mounted the next
  // photo's form) must be dropped, or they would overwrite the next item's draft.
  const mounted = useRef(true);
  const busyRef = useRef(onBusyChange);
  busyRef.current = onBusyChange;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      busyRef.current?.(false);
    };
  }, []);

  // The iOS color picker fires an input event continuously while the user drags; one open-and-pick must add
  // one color, updated live, not one per event (review M4). A pick "session" ends on the native change
  // event (picker closed) or blur.
  // Colors as they were when the current pick started (null = no pick in progress). Each input event writes
  // base + the live color, so rapid events can't stack up or overwrite colors that were already there.
  const picking = useRef<string[] | null>(null);
  const colorInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = colorInput.current;
    if (!el) return;
    const end = () => {
      picking.current = null;
    };
    el.addEventListener('change', end);
    el.addEventListener('blur', end);
    return () => {
      el.removeEventListener('change', end);
      el.removeEventListener('blur', end);
    };
  }, []);
  const pickColor = (c: string) => {
    const base = (picking.current ??= draftRef.current.colors);
    set({ colors: base.length < 4 ? [...base, c] : [...base.slice(0, 3), c], colorsEdited: true });
  };

  const { images } = draft;
  const showCutout = images.useCutout && !!images.cutout;
  const previewBlob = showCutout ? (images.cutoutThumb ?? images.cutout) : (images.photoThumb ?? images.photo);
  const previewUrl = useObjectUrl(previewBlob);
  const cat = categoryOf(draft.category);
  const suggested = useMemo(() => suggestItemName(draft.category, draft.colors), [draft.category, draft.colors]);

  const set = (patch: Partial<ItemDraft>) => {
    const next = { ...draftRef.current, ...patch };
    if (!next.nameEdited) next.name = suggestItemName(next.category, next.colors);
    onChange(next);
  };

  async function runRemoveBackground() {
    const source = draftRef.current.images.photo;
    if (!source) return;
    const current = () => mounted.current && draftRef.current.images.photo === source;
    setBg({ phase: 'download', value: 0 });
    busyRef.current?.(true);
    try {
      const raw = await removeBackground(source, {
        onProgress: (phase, value) => {
          if (current()) setBg({ phase, value });
        }
      });
      const { cutout, thumb, colors } = await processCutout(raw);
      if (!current()) return;
      const cur = draftRef.current;
      set({
        images: { ...cur.images, cutout, cutoutThumb: thumb, useCutout: true },
        imagesDirty: true,
        ...(cur.colorsEdited ? {} : { colors })
      });
      setBg({ phase: 'idle', value: 1 });
    } catch (e) {
      console.error(e);
      if (!current()) return;
      setBg({
        phase: 'error',
        value: 0,
        message: navigator.onLine
          ? 'Background removal didn’t work for this photo. You can keep the original.'
          : 'Background removal needs an internet connection the first time (to download the model).'
      });
    } finally {
      if (mounted.current) busyRef.current?.(false);
    }
  }

  // Auto-remove for newly added photos when the setting is on.
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRemoveBg && !autoRan.current && images.photo && !images.cutout) {
      autoRan.current = true;
      void runRemoveBackground();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per photo
  }, [autoRemoveBg, images.photo]);

  async function replacePhoto(file: File) {
    try {
      const p = await processPhoto(file);
      const cur = draftRef.current;
      set({
        images: p.isCutout
          ? { photo: p.photo, photoThumb: p.thumb, cutout: p.photo, cutoutThumb: p.thumb, useCutout: true }
          : { photo: p.photo, photoThumb: p.thumb, useCutout: false },
        imagesDirty: true,
        ...(cur.colorsEdited ? {} : { colors: p.colors })
      });
      autoRan.current = false;
    } catch (e) {
      setBg({ phase: 'error', value: 0, message: e instanceof Error ? e.message : 'That photo couldn’t be read.' });
    }
  }

  const busy = bg.phase === 'download' || bg.phase === 'process';

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-start md:gap-8">
      {/* Image */}
      <div className="grid gap-3 md:sticky md:top-6">
        <div className="tile-img mx-auto h-[min(38dvh,420px)] max-w-full md:h-auto md:w-full" style={{ aspectRatio: '4 / 5' }}>
          {previewUrl ? (
            <img src={previewUrl} alt="" className={showCutout ? 'img-contain' : 'img-cover'} />
          ) : (
            <Silhouette kind={cat.silhouette} color={draft.colors[0]} className="h-[70%] w-[70%]" />
          )}
          {busy && (
            <div className="absolute inset-x-4 bottom-4 grid gap-2 rounded-xl bg-[var(--color-surface)] p-3">
              <span className="text-sm font-semibold">
                {bg.phase === 'download' ? 'Downloading the cut-out model (first time only)…' : 'Removing background…'}
              </span>
              <Progress value={bg.phase === 'download' ? bg.value : 0.6} label="Background removal progress" />
            </div>
          )}
        </div>
        <div className="flex flex-wrap justify-center gap-2 md:justify-start">
          {images.photo && !images.cutout && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runRemoveBackground()} disabled={busy}>
              <IconWand size={18} /> Remove background
            </button>
          )}
          {images.photo && images.cutout && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => set({ images: { ...images, useCutout: !images.useCutout }, imagesDirty: true })}
            >
              {images.useCutout ? 'Use original photo' : 'Use cut-out'}
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => replaceInput.current?.click()} disabled={busy}>
            <IconCamera size={18} /> {images.photo ? 'Replace photo' : 'Add photo'}
          </button>
          <input
            ref={replaceInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void replacePhoto(f);
            }}
          />
        </div>
        {bg.phase === 'error' && (
          <p className="text-sm text-[var(--color-danger)]" role="alert">
            {bg.message}
          </p>
        )}
      </div>

      {/* Details */}
      <div className="grid gap-5">
        <div className="field">
          <span>Category</span>
          <CategoryButton value={draft.category} onClick={() => setPickerOpen(true)} />
        </div>

        <label className="field">
          <span>Name</span>
          <input
            className="input"
            value={draft.name}
            placeholder={suggested}
            // Typing (even clearing the field) stops automatic names; an empty field saves the placeholder (review L1).
            onChange={(e) => set({ name: e.target.value, nameEdited: true })}
            autoComplete="off"
          />
        </label>

        {people.length > 0 && (
          <div className="field">
            <span>Whose is it?</span>
            <PersonPills
              people={people}
              value={draft.ownerId}
              onChange={(v) => set({ ownerId: v === 'all' ? 'shared' : v })}
              includeShared
              label="Owner"
            />
          </div>
        )}

        <div className="field">
          <span>Colors</span>
          <div className="flex flex-wrap items-center gap-2">
            {draft.colors.map((c, i) => (
              <span key={`${c}-${i}`} className="chip pr-1.5">
                <span className="inline-block h-4 w-4 rounded-full border border-[var(--color-line)]" style={{ background: c }} />
                {nearestColorName(c)}
                <button
                  type="button"
                  className="grid h-6 w-6 place-items-center rounded-full"
                  aria-label={`Remove ${nearestColorName(c)}`}
                  onClick={() => set({ colors: draft.colors.filter((_, j) => j !== i), colorsEdited: true })}
                >
                  <IconClose size={14} />
                </button>
              </span>
            ))}
            <label className="chip cursor-pointer">
              <IconPlus size={16} /> Color
              <input
                ref={colorInput}
                type="color"
                className="sr-only"
                aria-label="Add a color"
                onFocus={() => {
                  picking.current = null;
                }}
                onChange={(e) => pickColor(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="field">
          <span>Seasons</span>
          <div className="flex flex-wrap gap-2">
            {SEASONS.map((s) => (
              <ChipToggle key={s.id} pressed={draft.seasons.includes(s.id)} onClick={() => set({ seasons: toggle(draft.seasons, s.id) })}>
                {s.label}
              </ChipToggle>
            ))}
          </div>
        </div>

        <div className="field">
          <span>Occasions</span>
          <div className="flex flex-wrap gap-2">
            {OCCASIONS.map((o) => (
              <ChipToggle key={o.id} pressed={draft.occasions.includes(o.id)} onClick={() => set({ occasions: toggle(draft.occasions, o.id) })}>
                {o.label}
              </ChipToggle>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="chip" aria-pressed={draft.favorite} onClick={() => set({ favorite: !draft.favorite })}>
            <IconHeart size={16} filled={draft.favorite} /> Favorite
          </button>
          <button type="button" className="chip" aria-pressed={draft.inLaundry} onClick={() => set({ inLaundry: !draft.inLaundry })}>
            <IconLaundry size={16} /> In the laundry
          </button>
        </div>

        {more ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="field">
              <span>Brand</span>
              <input className="input" value={draft.brand} onChange={(e) => set({ brand: e.target.value })} autoComplete="off" />
            </label>
            <label className="field">
              <span>Size</span>
              <input className="input" value={draft.size} onChange={(e) => set({ size: e.target.value })} autoComplete="off" />
            </label>
            <label className="field">
              <span>Material</span>
              <input className="input" value={draft.material} onChange={(e) => set({ material: e.target.value })} autoComplete="off" />
            </label>
            <label className="field sm:col-span-3">
              <span>Notes</span>
              <textarea className="input" value={draft.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Fit, care, where it’s from…" />
            </label>
          </div>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm -ml-3 justify-start" onClick={() => setMore(true)}>
            Add brand, size, material or notes
          </button>
        )}
      </div>

      <CategoryPicker open={pickerOpen} value={draft.category} onPick={(id) => set({ category: id })} onClose={() => setPickerOpen(false)} />
    </div>
  );
}
