import { useMemo, useState } from 'react';
import { useApp, useTitle } from '../app/state';
import { Collage } from '../components/Collage';
import { IconHeart, IconLooks, IconPlus } from '../components/Icons';
import { PersonPills } from '../components/PersonPills';
import { EmptyState, ScreenHeader } from '../components/ui';
import { useItems, useOutfits } from '../lib/hooks';
import { updateOutfit } from '../lib/repo';
import { navigate, useScrollRestore } from '../lib/router';
import { OCCASIONS } from '../lib/taxonomy';
import type { Occasion } from '../lib/types';

export function Outfits() {
  useTitle('Outfits');
  const { people, activePerson } = useApp();
  const outfits = useOutfits();
  const items = useItems();
  const [who, setWho] = useState<string>(() => sessionStorage.getItem('pc-outfits-who') ?? 'all');
  const [favOnly, setFavOnly] = useState(false);
  const [occasion, setOccasion] = useState<Occasion | null>(null);

  const itemMap = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const list = useMemo(
    () =>
      (outfits ?? [])
        .filter((o) => (who === 'all' || o.personId === who) && (!favOnly || o.favorite) && (!occasion || o.occasions.includes(occasion)))
        .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt),
    [outfits, who, favOnly, occasion]
  );

  useScrollRestore(!!outfits && !!items && !!people);
  if (!outfits || !items || !people) return null;
  const lookbookPerson = who !== 'all' ? who : activePerson?.id;

  return (
    <div className="screen">
      <ScreenHeader
        title="Outfits"
        subtitle={outfits.length === 1 ? '1 saved look' : `${outfits.length} saved looks`}
        actions={
          <>
            {outfits.length > 0 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/lookbook${lookbookPerson ? `?person=${lookbookPerson}` : ''}`)}>
                <IconLooks size={18} /> Swipe
              </button>
            )}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/dress')}>
              <IconPlus size={18} /> New
            </button>
          </>
        }
      />
      {outfits.length === 0 ? (
        <EmptyState
          title="No outfits yet"
          body="Build one by swiping through your rails, then save it. Saved outfits show up here and in the swipe deck."
          action={
            <button type="button" className="btn btn-primary" onClick={() => navigate('/dress')}>
              Build an outfit
            </button>
          }
        />
      ) : (
        <>
          <div className="grid gap-3">
            {people.length > 1 && (
              <PersonPills
                people={people}
                value={who}
                onChange={(v) => {
                  sessionStorage.setItem('pc-outfits-who', v);
                  setWho(v);
                }}
                includeAll
                label="Show outfits for"
              />
            )}
            <div className="chip-row" role="group" aria-label="Filter outfits">
              <button type="button" className="chip" aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)}>
                <IconHeart size={16} filled={favOnly} /> Favorites
              </button>
              {OCCASIONS.map((o) => (
                <button key={o.id} type="button" className="chip" aria-pressed={occasion === o.id} onClick={() => setOccasion(occasion === o.id ? null : o.id)}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          {list.length === 0 ? (
            <p className="meta mt-10">No outfits match those filters.</p>
          ) : (
            <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4" aria-label="Saved outfits">
              {list.map((o) => {
                const owner = people.find((p) => p.id === o.personId);
                return (
                  <li key={o.id} className="relative">
                    <button type="button" className="tile" onClick={() => navigate(`/outfit/${o.id}`)}>
                      <Collage pieces={o.pieces} items={itemMap} label={o.name} />
                      <span className="tile-name pr-9">{o.name}</span>
                      <span className="tile-sub">
                        {people.length > 1 && owner ? `${owner.name}, ` : ''}
                        {o.wearCount ? `worn ${o.wearCount}×` : 'not worn yet'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="absolute bottom-6 right-0 grid h-10 w-10 place-items-center text-[var(--color-brass)]"
                      aria-pressed={o.favorite}
                      aria-label={o.favorite ? `Remove ${o.name} from favorites` : `Add ${o.name} to favorites`}
                      onClick={() => void updateOutfit(o.id, { favorite: !o.favorite })}
                    >
                      <IconHeart size={20} filled={o.favorite} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
