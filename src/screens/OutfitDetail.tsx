import { useEffect, useMemo, useState } from 'react';
import { useApp, useTitle } from '../app/state';
import { Collage } from '../components/Collage';
import { IconCheck, IconEdit, IconHeart, IconTrash } from '../components/Icons';
import { ItemImage } from '../components/ItemImage';
import { ConfirmSheet, EmptyState, ScreenHeader, Sheet } from '../components/ui';
import { useItems, useOutfit, useToday, useWear } from '../lib/hooks';
import { addDays, localDate, parseLocalDate } from '../lib/ids';
import { deleteOutfit, logWear, saveOutfit, updateOutfit } from '../lib/repo';
import { navigate } from '../lib/router';
import { OCCASIONS, SLOT_BY_ID } from '../lib/taxonomy';

export function OutfitDetail({ id }: { id: string }) {
  const outfit = useOutfit(id);
  const items = useItems();
  const wear = useWear();
  const { people, toast } = useApp();
  useTitle(outfit?.name ?? 'Outfit');
  const [confirm, setConfirm] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const today = useToday();
  const [planDate, setPlanDate] = useState(() => addDays(localDate(), 1));
  // A plan date that slipped into the past (app left open overnight) moves to tomorrow.
  useEffect(() => setPlanDate((d) => (d < today ? addDays(today, 1) : d)), [today]);
  const itemMap = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);

  if (outfit === undefined || !items || !people) return null;
  if (outfit === null) {
    return (
      <div className="screen">
        <ScreenHeader title="Outfit not found" back="/outfits" />
        <EmptyState title="This outfit was removed" body="It may have been deleted on this or another device." />
      </div>
    );
  }
  const owner = people.find((p) => p.id === outfit.personId);
  const history = (wear ?? []).filter((w) => w.outfitId === outfit.id).sort((a, b) => b.date.localeCompare(a.date));
  const fmt = (d: string) => parseLocalDate(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const occasionLabels = outfit.occasions.map((o) => OCCASIONS.find((x) => x.id === o)?.label).filter(Boolean);

  return (
    <div className="screen">
      <ScreenHeader
        title={outfit.name}
        back="/outfits"
        subtitle={[owner?.name, occasionLabels.join(', '), outfit.wearCount ? `worn ${outfit.wearCount}×` : 'not worn yet'].filter(Boolean).join(', ')}
        actions={
          <>
            <button
              type="button"
              className="icon-btn"
              aria-pressed={outfit.favorite}
              aria-label={outfit.favorite ? 'Remove from favorites' : 'Add to favorites'}
              onClick={() => void updateOutfit(outfit.id, { favorite: !outfit.favorite })}
            >
              <IconHeart filled={outfit.favorite} />
            </button>
            <button type="button" className="icon-btn" aria-label="Delete outfit" onClick={() => setConfirm(true)}>
              <IconTrash />
            </button>
          </>
        }
      />
      <div className="grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-start">
        <Collage pieces={outfit.pieces} items={itemMap} className="mx-auto max-w-[460px]" />
        <div className="grid gap-6">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                await logWear({ personId: outfit.personId, date: localDate(), kind: 'worn', outfitId: outfit.id, itemIds: outfit.pieces.map((p) => p.itemId) });
                toast('Logged for today.');
              }}
            >
              <IconCheck size={18} /> Wear today
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setPlanOpen(true)}>
              Plan for a day
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate(`/dress?outfit=${outfit.id}`)}>
              <IconEdit size={18} /> Edit
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => {
                const copy = await saveOutfit({
                  personId: outfit.personId,
                  name: `${outfit.name} (copy)`,
                  pieces: outfit.pieces,
                  occasions: outfit.occasions,
                  seasons: outfit.seasons
                });
                toast('Duplicated.');
                navigate(`/outfit/${copy.id}`);
              }}
            >
              Duplicate
            </button>
          </div>

          <section>
            <h2 className="section-title mb-2">Pieces</h2>
            <ul className="grid">
              {outfit.pieces.map((p) => {
                const item = itemMap.get(p.itemId);
                if (!item) return null;
                return (
                  <li key={`${p.slot}-${p.itemId}`}>
                    <button type="button" className="list-row" onClick={() => navigate(`/item/${item.id}`)}>
                      <span className="tile-img w-14 flex-none !rounded-xl">
                        <ItemImage item={item} />
                      </span>
                      <span className="grid">
                        <span className="font-semibold">{item.name}</span>
                        <span className="meta text-[13px]">{SLOT_BY_ID[p.slot].label}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {history.length > 0 && (
            <section>
              <h2 className="section-title mb-2">History</h2>
              <ul className="meta grid gap-1 text-[14.5px]">
                {history.slice(0, 12).map((w) => (
                  <li key={w.id}>
                    {fmt(w.date)}: {w.kind === 'worn' ? 'worn' : 'planned'}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <Sheet open={planOpen} onClose={() => setPlanOpen(false)} title="Plan for a day">
        <div className="grid gap-5">
          <label className="field">
            <span>Day</span>
            <input className="input" type="date" value={planDate} min={today} onChange={(e) => setPlanDate(e.target.value)} />
          </label>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              await logWear({ personId: outfit.personId, date: planDate, kind: 'planned', outfitId: outfit.id, itemIds: outfit.pieces.map((p) => p.itemId) });
              setPlanOpen(false);
              toast(`Planned for ${fmt(planDate)}.`);
            }}
          >
            Plan it
          </button>
        </div>
      </Sheet>
      <ConfirmSheet
        open={confirm}
        title="Delete this outfit?"
        body="The pieces stay in your closet. Days you already wore it stay in your history."
        confirmLabel="Delete outfit"
        danger
        onClose={() => setConfirm(false)}
        onConfirm={async () => {
          await deleteOutfit(outfit.id);
          toast('Outfit deleted.');
          navigate('/outfits', { replace: true });
        }}
      />
    </div>
  );
}
