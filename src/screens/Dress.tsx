import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useTitle } from '../app/state';
import { Collage } from '../components/Collage';
import { IconCheck, IconHeart, IconShuffle } from '../components/Icons';
import { ModelStage } from '../components/ModelStage';
import { PersonPills } from '../components/PersonPills';
import { MultiRail, Rail } from '../components/Rail';
import { ChipToggle, EmptyState, Segmented, Sheet } from '../components/ui';
import { useItems, useMediaQuery, useOutfit } from '../lib/hooks';
import { localDate } from '../lib/ids';
import { suggestOutfitName } from '../lib/naming';
import {
  BUILDER_SLOTS,
  currentSeason,
  describeMissing,
  groupBySlot,
  itemsForPerson,
  piecesToSelection,
  selectedIds,
  selectionToPieces,
  setSlot,
  shuffle,
  toggleInSlot
} from '../lib/outfit';
import { logWear, saveOutfit } from '../lib/repo';
import { navigate, useRoute } from '../lib/router';
import { OCCASIONS, SLOT_BY_ID } from '../lib/taxonomy';
import type { Item, Occasion, Selection, SlotId } from '../lib/types';

const draftKey = (personId: string) => `pc-draft-${personId}`;

/** Rails show the pieces that define an outfit first (most swiping happens there), accessories after. */
const RAIL_ORDER: SlotId[] = ['top', 'midlayer', 'outerwear', 'onepiece', 'bottom', 'footwear', 'headwear', 'eyewear', 'neckwear', 'legwear', 'belt', 'bag', 'jewelry', 'handwear', 'extras'];

function loadDraft(personId: string): Selection {
  try {
    return JSON.parse(sessionStorage.getItem(draftKey(personId)) ?? '{}') as Selection;
  } catch {
    return {};
  }
}

export function Dress() {
  useTitle('Dress');
  const { people, activePerson, setActivePersonId, toast } = useApp();
  const route = useRoute();
  const editingId = route.query.get('outfit') ?? undefined;
  const editing = useOutfit(editingId);
  const allItems = useItems();
  // Side-by-side on iPad/desktop and on phones held sideways (a stacked layout leaves no room for rails there).
  const wide = useMediaQuery('(min-width: 900px), (orientation: landscape) and (min-width: 640px)');

  const person = editing ? (people?.find((p) => p.id === editing.personId) ?? activePerson) : activePerson;
  const personId = person?.id;

  const [sel, setSel] = useState<Selection>({});
  const [locked, setLocked] = useState<Partial<Record<SlotId, boolean>>>({});
  const [view, setView] = useState<'3d' | 'flat'>('3d');
  const [seasonal, setSeasonal] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const loadedFor = useRef<string>('');

  // Load the outfit being edited, or this person's in-progress draft.
  useEffect(() => {
    if (!personId) return;
    const key = `${personId}:${editingId ?? ''}:${editing ? 'loaded' : ''}`;
    if (loadedFor.current === key) return;
    if (editingId && editing === undefined) return; // still loading
    loadedFor.current = key;
    setSel(editing ? piecesToSelection(editing.pieces) : loadDraft(personId));
    setLocked({});
  }, [personId, editingId, editing]);

  useEffect(() => {
    if (personId && !editingId) sessionStorage.setItem(draftKey(personId), JSON.stringify(sel));
  }, [sel, personId, editingId]);

  const mine = useMemo(() => (allItems && personId ? itemsForPerson(allItems, personId) : []), [allItems, personId]);
  const bySlot = useMemo(() => groupBySlot(mine), [mine]);
  const itemMap = useMemo(() => new Map((allItems ?? []).map((i) => [i.id, i])), [allItems]);
  const pieces = useMemo(() => selectionToPieces(sel).filter((p) => itemMap.has(p.itemId)), [sel, itemMap]);
  const missing = describeMissing(sel, bySlot);

  if (!people || !person || !allItems) return null;

  const railSlots = RAIL_ORDER.filter((s) => BUILDER_SLOTS.includes(s) && bySlot[s].length > 0);

  const doShuffle = () => {
    const next = shuffle(sel, bySlot, { locked, season: seasonal ? currentSeason() : null });
    setSel(next);
  };

  const wearToday = async () => {
    if (pieces.length === 0) {
      toast('Pick at least one piece first.');
      return;
    }
    await logWear({
      personId: person.id,
      date: localDate(),
      kind: 'worn',
      outfitId: editing && sameOutfit(editing.pieces, pieces) ? editing.id : undefined,
      itemIds: pieces.map((p) => p.itemId)
    });
    toast(`Logged as ${person.name}’s outfit for today.`, { label: 'See Today', run: () => navigate('/') });
  };

  const previewHeight = wide ? 'clamp(190px, calc(100dvh - 200px), 720px)' : 'min(28dvh, 300px)';
  const controls = (
    <div className="flex items-center justify-between gap-2">
      <Segmented
        label="Preview"
        value={view}
        onChange={setView}
        options={[
          { value: '3d', label: '3D' },
          { value: 'flat', label: 'Flat lay' }
        ]}
      />
      <button type="button" className="btn btn-secondary btn-sm" onClick={doShuffle} disabled={railSlots.length === 0}>
        <IconShuffle size={18} /> Shuffle
      </button>
    </div>
  );
  const preview = (
    <div className="grid gap-2">
      {view === '3d' ? (
        <ModelStage person={person} className="mx-auto aspect-[3/4.2] max-w-full" style={{ height: previewHeight }}>
          {pieces.length > 0 && (
            <button
              type="button"
              className="absolute bottom-4 right-4 z-[4] w-[34%] max-w-[150px] rounded-2xl shadow-lg"
              onClick={() => setView('flat')}
              aria-label="Show flat lay"
            >
              <Collage pieces={pieces} items={itemMap} />
            </button>
          )}
        </ModelStage>
      ) : (
        <div className="mx-auto aspect-[3/4] max-w-full" style={{ height: previewHeight }}>
          <Collage pieces={pieces} items={itemMap} empty={<p className="meta absolute inset-0 grid place-items-center p-6 text-center">Pick pieces below to see the outfit laid out.</p>} />
        </div>
      )}
      {missing && <p className="meta m-0 text-center text-sm md:text-left">{missing}</p>}
    </div>
  );

  const rails = (
    <div className="grid gap-4">
      {railSlots.map((slot) => {
        const def = SLOT_BY_ID[slot];
        const list: Item[] = bySlot[slot];
        const toggleLock = () => setLocked((l) => ({ ...l, [slot]: !l[slot] }));
        return def.multi ? (
          <MultiRail
            key={`${person.id}-${slot}`}
            slot={def}
            items={list}
            selectedIds={sel[slot] ?? []}
            onToggle={(id) => setSel((s) => toggleInSlot(s, slot, id))}
            locked={!!locked[slot]}
            onToggleLock={toggleLock}
          />
        ) : (
          <Rail
            key={`${person.id}-${slot}`}
            slot={def}
            items={list}
            selectedId={sel[slot]?.[0] ?? null}
            onSelect={(id) => setSel((s) => setSlot(s, slot, id))}
            locked={!!locked[slot]}
            onToggleLock={toggleLock}
          />
        );
      })}
    </div>
  );

  return (
    <div className="screen">
      <header className="mb-4">
        <h1 className="screen-title">{editing ? editing.name : 'Dress'}</h1>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          {people.length > 1 && !editing ? (
            <PersonPills people={people} value={person.id} onChange={(v) => v !== 'all' && v !== 'shared' && setActivePersonId(v)} label="Who’s getting dressed" />
          ) : (
            <span className="meta">{editing ? `Editing ${person.name}’s outfit` : ''}</span>
          )}
          <ChipToggle pressed={seasonal} onClick={() => setSeasonal(!seasonal)}>
            Shuffle in-season only
          </ChipToggle>
        </div>
      </header>

      {mine.length === 0 ? (
        <EmptyState
          title={`${person.name}’s rails are empty`}
          body="Add a few pieces to the closet (or shared items) and they’ll hang here, ready to swipe."
          action={
            <button type="button" className="btn btn-primary" onClick={() => navigate('/closet')}>
              Go to closet
            </button>
          }
        />
      ) : wide ? (
        <div className="grid grid-cols-[minmax(240px,5fr)_minmax(0,7fr)] items-start gap-6 lg:gap-10">
          <div className="sticky top-6 grid gap-3">
            {controls}
            {preview}
          </div>
          <div>{rails}</div>
        </div>
      ) : (
        <div className="grid gap-3">
          {controls}
          {/* On phones the outfit stays in view while the rails scroll underneath (review M11). */}
          <div className="dress-preview-sticky">{preview}</div>
          {rails}
        </div>
      )}

      {mine.length > 0 && (
        <div className="action-bar">
          <button type="button" className="btn btn-secondary flex-1 md:flex-none" onClick={() => void wearToday()}>
            <IconCheck size={18} /> Wear today
          </button>
          <button type="button" className="btn btn-primary flex-1 md:flex-none md:px-8" onClick={() => setSaveOpen(true)} disabled={pieces.length === 0}>
            {editing ? 'Save changes' : 'Save outfit'}
          </button>
        </div>
      )}

      <SaveOutfitSheet
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        defaultName={editing?.name ?? suggestOutfitName(pieces.map((p) => itemMap.get(p.itemId)?.name ?? '').filter(Boolean).slice(0, 2))}
        defaultFavorite={editing?.favorite ?? false}
        defaultOccasions={editing?.occasions ?? []}
        isEdit={!!editing}
        onSave={async ({ name, favorite, occasions, asNew }) => {
          const saved = await saveOutfit({
            id: editing && !asNew ? editing.id : undefined,
            personId: person.id,
            name,
            favorite,
            occasions,
            pieces: selectionToPieces(sel).filter((p) => itemMap.has(p.itemId))
          });
          setSaveOpen(false);
          if (!editing) sessionStorage.removeItem(draftKey(person.id));
          toast(editing && !asNew ? 'Outfit updated.' : 'Outfit saved.', { label: 'View', run: () => navigate(`/outfit/${saved.id}`) });
          if (editing) navigate(`/outfit/${saved.id}`, { replace: true });
        }}
      />
      <span hidden data-testid="selected-count">
        {selectedIds(sel).length}
      </span>
    </div>
  );
}

function sameOutfit(a: { itemId: string }[], b: { itemId: string }[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a.map((p) => p.itemId));
  return b.every((p) => s.has(p.itemId));
}

function SaveOutfitSheet({
  open,
  onClose,
  defaultName,
  defaultFavorite,
  defaultOccasions,
  isEdit,
  onSave
}: {
  open: boolean;
  onClose: () => void;
  defaultName: string;
  defaultFavorite: boolean;
  defaultOccasions: Occasion[];
  isEdit: boolean;
  onSave: (v: { name: string; favorite: boolean; occasions: Occasion[]; asNew: boolean }) => Promise<void>;
}) {
  const [name, setName] = useState(defaultName);
  const [favorite, setFavorite] = useState(defaultFavorite);
  const [occasions, setOccasions] = useState<Occasion[]>(defaultOccasions);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(defaultName);
      setFavorite(defaultFavorite);
      setOccasions(defaultOccasions);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset when the sheet opens
  }, [open]);

  const submit = async (asNew: boolean) => {
    setBusy(true);
    try {
      await onSave({ name: name.trim() || defaultName, favorite, occasions, asNew });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={isEdit ? 'Save changes' : 'Save outfit'}>
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(false);
        }}
      >
        <label className="field">
          <span>Name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </label>
        <div className="field">
          <span>Good for</span>
          <div className="flex flex-wrap gap-2">
            {OCCASIONS.map((o) => (
              <ChipToggle
                key={o.id}
                pressed={occasions.includes(o.id)}
                onClick={() => setOccasions((cur) => (cur.includes(o.id) ? cur.filter((x) => x !== o.id) : [...cur, o.id]))}
              >
                {o.label}
              </ChipToggle>
            ))}
          </div>
        </div>
        <button type="button" className="chip w-fit" aria-pressed={favorite} onClick={() => setFavorite(!favorite)}>
          <IconHeart size={16} filled={favorite} /> Favorite
        </button>
        <div className="grid gap-3 sm:grid-cols-2">
          {isEdit && (
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void submit(true)}>
              Save as a new outfit
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {isEdit ? 'Save changes' : 'Save outfit'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
