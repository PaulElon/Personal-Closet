import { useEffect, useRef, useState } from 'react';
import { useApp, useTitle } from '../app/state';
import { ItemForm, emptyDraft, type ItemDraft } from '../components/ItemForm';
import { Progress, ScreenHeader } from '../components/ui';
import { takeAddQueue } from '../lib/addQueue';
import { processPhoto, type ProcessedPhoto } from '../lib/images';
import { saveItemDraft } from '../lib/itemSave';
import { suggestItemName } from '../lib/naming';
import { getSetting } from '../lib/repo';
import { navigate } from '../lib/router';
import type { OwnerId } from '../lib/types';

// Batch review: every picked photo becomes a card you confirm (category, name, owner) in a few taps.
// The next photo is processed while you review the current one.

export function AddItems() {
  useTitle('Add items');
  const { people, activePerson, toast } = useApp();
  const [files] = useState(() => takeAddQueue());
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<ItemDraft | null>(null);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [bgBusy, setBgBusy] = useState(false);
  const [autoBg, setAutoBg] = useState(false);
  const saved = useRef(0);
  const lastCategory = useRef('t-shirt');
  const processed = useRef(new Map<number, Promise<ProcessedPhoto>>());
  const total = files.files.length;
  const defaultOwner: OwnerId = files.ownerId ?? activePerson?.id ?? 'shared';

  useEffect(() => {
    if (total === 0) navigate('/closet', { replace: true });
    void getSetting('autoRemoveBg', false).then(setAutoBg);
  }, [total]);

  const processAt = (i: number): Promise<ProcessedPhoto> | undefined => {
    const f = files.files[i];
    if (!f) return undefined;
    let p = processed.current.get(i);
    if (!p) {
      p = processPhoto(f);
      processed.current.set(i, p);
    }
    return p;
  };

  useEffect(() => {
    let cancelled = false;
    setDraft(null);
    setError(undefined);
    const p = processAt(index);
    if (!p) return;
    p.then((res) => {
      if (cancelled) return;
      const base = emptyDraft(defaultOwner);
      const category = lastCategory.current;
      setDraft({
        ...base,
        category,
        colors: res.colors,
        name: suggestItemName(category, res.colors),
        images: res.isCutout
          ? { photo: res.photo, photoThumb: res.thumb, cutout: res.photo, cutoutThumb: res.thumb, useCutout: true }
          : { photo: res.photo, photoThumb: res.thumb, useCutout: false },
        imagesDirty: true
      });
      // Warm up the next photo, except while an automatic background removal is about to run on this one:
      // two large decodes plus the cut-out model at once can exhaust an iPhone's memory (review M13).
      if (!autoBg) void processAt(index + 1)?.catch(() => undefined);
    }).catch((e: unknown) => {
      if (!cancelled) setError(e instanceof Error ? e.message : 'This photo couldn’t be read.');
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run per photo index
  }, [index]);

  function next() {
    processed.current.delete(index);
    if (index + 1 >= total) {
      const n = saved.current;
      toast(n === 0 ? 'Nothing added.' : n === 1 ? 'Added 1 item to the closet.' : `Added ${n} items to the closet.`);
      navigate('/closet', { replace: true });
    } else {
      setIndex(index + 1);
    }
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      await saveItemDraft(draft);
      saved.current++;
      lastCategory.current = draft.category;
      next();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Saving failed. Your device may be out of storage.');
    } finally {
      setSaving(false);
    }
  }

  if (!people || total === 0) return null;

  return (
    <div className="screen">
      <ScreenHeader title={total === 1 ? 'New item' : `Item ${index + 1} of ${total}`} back="/closet" />
      {total > 1 && (
        <div className="mb-5 -mt-2">
          <Progress value={index / total} label="Items reviewed" />
        </div>
      )}
      {error && (
        <div className="mb-5 grid gap-3">
          <p className="text-[var(--color-danger)]" role="alert">
            {error}
          </p>
          <button type="button" className="btn btn-secondary w-fit" onClick={next}>
            Skip this photo
          </button>
        </div>
      )}
      {!draft && !error && <p className="meta">Preparing photo…</p>}
      {draft && (
        <>
          <ItemForm key={index} draft={draft} onChange={setDraft} people={people} autoRemoveBg={autoBg} onBusyChange={setBgBusy} />
          <div className="action-bar">
            {total > 1 && (
              <button type="button" className="btn btn-secondary flex-1 md:flex-none" onClick={next} disabled={saving}>
                Skip
              </button>
            )}
            <button type="button" className="btn btn-primary flex-[2] md:flex-none md:px-10" onClick={() => void save()} disabled={saving || bgBusy}>
              {bgBusy ? 'Removing background…' : index + 1 < total ? 'Save and next' : 'Save'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
