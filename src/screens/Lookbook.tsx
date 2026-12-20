import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useTitle } from '../app/state';
import { Collage } from '../components/Collage';
import { IconCheck, IconClose, IconEdit, IconHeart } from '../components/Icons';
import { PersonPills } from '../components/PersonPills';
import { useBlobUrl, useItems, useOutfits } from '../lib/hooks';
import { localDate, parseLocalDate } from '../lib/ids';
import { logWear, updateOutfit } from '../lib/repo';
import { goBack, navigate, useRoute } from '../lib/router';
import type { Outfit, Person } from '../lib/types';

// Full-screen swipe deck of saved outfits: favorites first, then the ones worn least recently,
// so the morning decision is "swipe until something feels right, tap Wear today".

function Poster({ person }: { person: Person }) {
  const url = useBlobUrl(person.model?.posterBlobId);
  if (!url) return null;
  return <img src={url} alt={`${person.name} in 3D`} className="h-full w-full object-contain" draggable={false} />;
}

export function Lookbook() {
  useTitle('Swipe outfits');
  const { people, activePerson, setActivePersonId, toast } = useApp();
  const route = useRoute();
  const outfits = useOutfits();
  const items = useItems();
  const personId = route.query.get('person') ?? activePerson?.id;
  const person = people?.find((p) => p.id === personId) ?? activePerson;
  const [favOnly, setFavOnly] = useState(route.query.get('fav') === '1');
  const [index, setIndex] = useState(0);
  const deck = useRef<HTMLDivElement>(null);
  const itemMap = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);

  // Order is frozen when the deck opens so toggling a heart doesn't reshuffle cards under your thumb.
  const [order, setOrder] = useState<string[]>([]);
  useEffect(() => {
    if (!outfits || !person) return;
    const mine = outfits.filter((o) => o.personId === person.id && o.pieces.length > 0 && (!favOnly || o.favorite));
    mine.sort((a, b) => Number(b.favorite) - Number(a.favorite) || (a.lastWornOn ?? '').localeCompare(b.lastWornOn ?? '') || b.updatedAt - a.updatedAt);
    setOrder(mine.map((o) => o.id));
    setIndex(0);
    deck.current?.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-order only when the deck's scope changes
  }, [person?.id, favOnly, outfits === undefined]);

  const byId = useMemo(() => new Map((outfits ?? []).map((o) => [o.id, o])), [outfits]);
  const cards = order.map((id) => byId.get(id)).filter((o): o is Outfit => !!o);

  useEffect(() => {
    const el = deck.current;
    if (!el) return;
    const onScroll = () => setIndex(Math.round(el.scrollTop / Math.max(1, el.clientHeight)));
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [cards.length]);

  if (!people || !person || !outfits) return null;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[var(--color-plaster)] pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <div className="flex items-center justify-between gap-3 px-4 py-2">
        <button type="button" className="icon-btn icon-btn-plain" aria-label="Close" onClick={() => goBack('/outfits')}>
          <IconClose />
        </button>
        <div className="min-w-0 flex-1 overflow-hidden">
          {people.length > 1 ? (
            <PersonPills
              people={people}
              value={person.id}
              onChange={(v) => {
                if (v === 'all' || v === 'shared') return;
                setActivePersonId(v);
                navigate(`/lookbook?person=${v}${favOnly ? '&fav=1' : ''}`, { replace: true });
              }}
              label="Whose outfits"
            />
          ) : (
            <span className="font-semibold">{person.name}</span>
          )}
        </div>
        <button type="button" className="chip" aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)}>
          <IconHeart size={16} filled={favOnly} />
          <span className="sr-only sm:not-sr-only">Favorites</span>
        </button>
      </div>

      {cards.length === 0 ? (
        <div className="grid flex-1 place-items-center px-8 text-center">
          <div>
            <h2 className="display m-0 text-[30px]">Nothing to swipe yet</h2>
            <p className="meta mt-2">{favOnly ? `No favorite outfits for ${person.name}.` : `Save a few outfits for ${person.name} first.`}</p>
            <button type="button" className="btn btn-primary mt-5" onClick={() => navigate('/dress')}>
              Build an outfit
            </button>
          </div>
        </div>
      ) : (
        <>
          <div ref={deck} className="flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain" aria-label="Outfits deck" data-testid="lookbook-deck">
            {cards.map((o, i) => (
              <article key={o.id} className="flex h-full snap-start snap-always flex-col px-5 pb-3" aria-label={`${o.name}, ${i + 1} of ${cards.length}`}>
                <div className="grid min-h-0 flex-1 grid-cols-1 items-center gap-4 sm:grid-cols-[1fr_auto]">
                  <div className="mx-auto h-full max-h-[min(100%,720px)] min-h-0 w-full max-w-[540px]">
                    <div className="mx-auto h-full" style={{ aspectRatio: '3 / 4', maxWidth: '100%' }}>
                      <Collage pieces={o.pieces} items={itemMap} label={o.name} />
                    </div>
                  </div>
                  {person.model?.posterBlobId && (
                    <div className="mirror hidden h-[70%] max-h-[560px] sm:block" style={{ aspectRatio: '3 / 4.3' }}>
                      <div className="mirror-floor" />
                      <div className="absolute inset-0 z-[1] p-[8%]">
                        <Poster person={person} />
                      </div>
                    </div>
                  )}
                </div>
                <div className="mx-auto mt-3 grid w-full max-w-[540px] gap-2">
                  <div className="min-w-0">
                    <h2 className="display m-0 truncate text-[26px]">{o.name}</h2>
                    <p className="meta text-[13.5px]">
                      {o.lastWornOn ? `Last worn ${parseLocalDate(o.lastWornOn).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'Not worn yet'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-pressed={o.favorite}
                      aria-label={o.favorite ? 'Remove from favorites' : 'Add to favorites'}
                      onClick={() => void updateOutfit(o.id, { favorite: !o.favorite })}
                    >
                      <IconHeart filled={o.favorite} />
                    </button>
                    <button type="button" className="icon-btn" aria-label="Edit outfit" onClick={() => navigate(`/dress?outfit=${o.id}`)}>
                      <IconEdit />
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary flex-1"
                      onClick={async () => {
                        await logWear({ personId: o.personId, date: localDate(), kind: 'worn', outfitId: o.id, itemIds: o.pieces.map((p) => p.itemId) });
                        toast(`${o.name}: logged for today.`, { label: 'See Today', run: () => navigate('/') });
                      }}
                    >
                      <IconCheck size={18} /> Wear today
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <p className="meta pb-[calc(10px+env(safe-area-inset-bottom))] text-center text-[13px]" aria-live="polite">
            {Math.min(index + 1, cards.length)} of {cards.length}. Swipe up for the next.
          </p>
        </>
      )}
    </div>
  );
}
