import { useEffect, useState } from 'react';
import { useApp, useTitle } from '../app/state';
import { IconTrash } from '../components/Icons';
import { ItemForm, emptyDraft, type ItemDraft } from '../components/ItemForm';
import { ConfirmSheet, EmptyState, ScreenHeader } from '../components/ui';
import { useItem, useOutfits } from '../lib/hooks';
import { draftFromItem, loadItemImages, saveItemDraft } from '../lib/itemSave';
import { deleteItems } from '../lib/repo';
import { goBack, navigate, useRoute } from '../lib/router';
import { parseLocalDate } from '../lib/ids';

export function ItemEditor({ id }: { id: string }) {
  const isNew = id === 'new';
  useTitle(isNew ? 'New item' : 'Item');
  const { people, activePerson, toast } = useApp();
  const route = useRoute();
  const item = useItem(isNew ? undefined : id);
  const outfits = useOutfits();
  const [draft, setDraft] = useState<ItemDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [bgBusy, setBgBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (isNew) {
      const owner = route.query.get('owner') ?? activePerson?.id ?? 'shared';
      setDraft((d) => d ?? emptyDraft(owner));
      return;
    }
    if (!item) return;
    let cancelled = false;
    void loadItemImages(item).then((imgs) => {
      if (!cancelled) setDraft((d) => d ?? draftFromItem(item, imgs));
    });
    return () => {
      cancelled = true;
    };
  }, [isNew, item, activePerson, route.query]);

  if (!people) return null;
  if (!isNew && item === null) {
    return (
      <div className="screen">
        <ScreenHeader title="Item not found" back="/closet" />
        <EmptyState title="This item was removed" body="It may have been deleted on this or another device." />
      </div>
    );
  }
  if (!draft) return null;

  const usedIn = item && outfits ? outfits.filter((o) => o.pieces.some((p) => p.itemId === item.id)) : [];

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      await saveItemDraft(draft, item ?? undefined);
      toast(isNew ? 'Added to the closet.' : 'Changes saved.');
      setDirty(false);
      if (isNew) navigate('/closet', { replace: true });
      else goBack('/closet');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Saving failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="screen">
      <ScreenHeader
        title={isNew ? 'New item' : draft.name || 'Item'}
        back="/closet"
        subtitle={
          item && item.wearCount > 0
            ? `Worn ${item.wearCount === 1 ? 'once' : `${item.wearCount} times`}${
                item.lastWornOn ? `, last on ${parseLocalDate(item.lastWornOn).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}` : ''
              }`
            : undefined
        }
        actions={
          !isNew && (
            <button type="button" className="icon-btn" onClick={() => setConfirmDelete(true)} aria-label="Delete item">
              <IconTrash />
            </button>
          )
        }
      />
      <ItemForm
        draft={draft}
        onChange={(d) => {
          setDraft(d);
          setDirty(true);
        }}
        people={people}
        onBusyChange={setBgBusy}
      />
      {usedIn.length > 0 && (
        <section className="mt-8">
          <h2 className="section-title mb-2">In {usedIn.length === 1 ? '1 outfit' : `${usedIn.length} outfits`}</h2>
          <div className="flex flex-wrap gap-2">
            {usedIn.map((o) => (
              <button key={o.id} type="button" className="chip" onClick={() => navigate(`/outfit/${o.id}`)}>
                {o.name}
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="action-bar">
        <button type="button" className="btn btn-primary flex-1 md:flex-none md:px-10" onClick={() => void save()} disabled={saving || bgBusy || (!isNew && !dirty)}>
          {bgBusy ? 'Removing background…' : isNew ? 'Add to closet' : 'Save changes'}
        </button>
      </div>
      <ConfirmSheet
        open={confirmDelete}
        title="Delete this item?"
        body={usedIn.length ? `It will also be removed from ${usedIn.length === 1 ? '1 outfit' : `${usedIn.length} outfits`}.` : 'This can’t be undone.'}
        confirmLabel="Delete"
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteItems([id]);
          toast('Item deleted.');
          navigate('/closet', { replace: true });
        }}
      />
    </div>
  );
}
