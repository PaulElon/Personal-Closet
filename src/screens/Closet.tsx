import { useMemo, useState } from 'react';
import { useApp, useTitle } from '../app/state';
import { AddSheet } from '../components/AddSheet';
import { IconHeart, IconLaundry, IconPlus, IconSearch } from '../components/Icons';
import { ItemImage } from '../components/ItemImage';
import { PersonPills } from '../components/PersonPills';
import { EmptyState, ScreenHeader } from '../components/ui';
import { useItems } from '../lib/hooks';
import { navigate, useScrollRestore } from '../lib/router';
import { loadSampleCloset } from '../lib/sample';
import { SLOTS, categoryOf } from '../lib/taxonomy';
import type { Item, SlotId } from '../lib/types';

type Sort = 'recent' | 'name' | 'worn';

export function Closet() {
  useTitle('Closet');
  const { people, toast } = useApp();
  const items = useItems();
  const [owner, setOwner] = useState<string>(() => sessionStorage.getItem('pc-closet-owner') ?? 'all');
  const [slot, setSlot] = useState<SlotId | 'all'>('all');
  const [q, setQ] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [laundryOnly, setLaundryOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('recent');
  const [adding, setAdding] = useState(false);

  const changeOwner = (v: string) => {
    sessionStorage.setItem('pc-closet-owner', v);
    setOwner(v);
  };

  const filtered = useMemo(() => {
    if (!items) return [];
    const needle = q.trim().toLowerCase();
    const list = items.filter((i) => {
      if (owner !== 'all' && i.ownerId !== owner) return false;
      if (slot !== 'all' && categoryOf(i.category).slot !== slot) return false;
      if (favOnly && !i.favorite) return false;
      if (laundryOnly && !i.inLaundry) return false;
      if (needle) {
        const c = categoryOf(i.category);
        const hay = [i.name, c.label, ...(c.keywords ?? []), i.brand ?? '', i.notes ?? '', ...i.tags].join(' ').toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
    const by: Record<Sort, (a: Item, b: Item) => number> = {
      recent: (a, b) => b.createdAt - a.createdAt,
      name: (a, b) => a.name.localeCompare(b.name),
      worn: (a, b) => b.wearCount - a.wearCount || a.name.localeCompare(b.name)
    };
    return list.sort(by[sort]);
  }, [items, owner, slot, q, favOnly, laundryOnly, sort]);

  const slotsPresent = useMemo(() => new Set((items ?? []).map((i) => categoryOf(i.category).slot)), [items]);
  const ownerForAdd = owner === 'all' ? undefined : owner;

  useScrollRestore(!!items && !!people);
  if (!items || !people) return null;

  return (
    <div className="screen">
      <ScreenHeader
        title="Closet"
        subtitle={
          <span className="flex items-center gap-2">
            {items.length === 1 ? '1 piece' : `${items.length} pieces`}
            {items.length > 1 && (
              <label className="ml-auto flex items-center gap-1 text-sm md:ml-4">
                <span className="sr-only">Sort by</span>
                <select className="rounded-lg border-0 bg-transparent py-1 pr-1 font-semibold text-[var(--color-ink)]" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  <option value="recent">Newest first</option>
                  <option value="name">By name</option>
                  <option value="worn">Most worn</option>
                </select>
              </label>
            )}
          </span>
        }
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setAdding(true)}>
            <IconPlus size={18} /> Add
          </button>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          title="Start with what you wear most"
          body="Photograph a few favorites first: a go-to top, jeans, everyday shoes. You can add the rest any time, many photos at once."
          action={
            <>
              <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                <IconPlus size={18} /> Add items
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={async () => {
                  const n = await loadSampleCloset(people);
                  toast(`Added ${n} sample items. Remove them any time in Settings.`);
                }}
              >
                Try with sample items
              </button>
            </>
          }
        />
      ) : (
        <>
          <div className="grid gap-3">
            <label className="relative block">
              <span className="sr-only">Search the closet</span>
              <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" size={18} />
              <input className="input pl-10" type="search" placeholder="Search by name, type or brand" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            {people.length > 1 && <PersonPills people={people} value={owner} onChange={changeOwner} includeAll includeShared label="Show items for" />}
            <div className="chip-row" role="group" aria-label="Filter">
              <button type="button" className="chip" aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)}>
                <IconHeart size={16} filled={favOnly} /> Favorites
              </button>
              <button type="button" className="chip" aria-pressed={laundryOnly} onClick={() => setLaundryOnly(!laundryOnly)}>
                <IconLaundry size={16} /> Laundry
              </button>
              <span className="mx-1 w-px flex-none self-stretch bg-[var(--color-line)]" aria-hidden="true" />
              <button type="button" className="chip" aria-pressed={slot === 'all'} onClick={() => setSlot('all')}>
                All
              </button>
              {SLOTS.filter((s) => slotsPresent.has(s.id)).map((s) => (
                <button key={s.id} type="button" className="chip" aria-pressed={slot === s.id} onClick={() => setSlot(s.id)}>
                  {s.rail}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="meta mt-10">Nothing here matches those filters.</p>
          ) : (
            <ul className="mt-5 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-6" aria-label="Closet items">
              {filtered.map((item) => (
                <li key={item.id}>
                  <button type="button" className="tile" onClick={() => navigate(`/item/${item.id}`)}>
                    <span className="tile-img">
                      <ItemImage item={item} />
                      {item.favorite && (
                        <span className="badge">
                          <IconHeart size={15} filled />
                          <span className="sr-only">Favorite</span>
                        </span>
                      )}
                      {item.inLaundry && (
                        <span className="badge !left-2 !right-auto !text-[var(--color-muted)]">
                          <IconLaundry size={15} />
                          <span className="sr-only">In the laundry</span>
                        </span>
                      )}
                    </span>
                    <span className="tile-name">{item.name}</span>
                    <span className="tile-sub">
                      {item.ownerId === 'shared' ? 'Shared' : people.length > 1 ? (people.find((p) => p.id === item.ownerId)?.name ?? '') : categoryOf(item.category).label}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <AddSheet open={adding} onClose={() => setAdding(false)} ownerId={ownerForAdd} />
    </div>
  );
}
