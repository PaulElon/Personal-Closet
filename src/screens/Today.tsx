import { useMemo, useState } from 'react';
import { useApp, useTitle } from '../app/state';
import { Collage } from '../components/Collage';
import { IconLooks, IconMirror } from '../components/Icons';
import { PersonPills } from '../components/PersonPills';
import { Sheet } from '../components/ui';
import { useItems, useOutfits, useToday, useWear } from '../lib/hooks';
import { addDays, parseLocalDate } from '../lib/ids';
import { clearDay, logWear } from '../lib/repo';
import { navigate } from '../lib/router';
import type { Item, Outfit, OutfitPiece, WearEntry } from '../lib/types';
import { slotOfCategory } from '../lib/taxonomy';

export function Today() {
  useTitle('Today');
  const { people, activePerson, setActivePersonId, toast } = useApp();
  const items = useItems();
  const outfits = useOutfits();
  const wear = useWear();
  const [planDay, setPlanDay] = useState<string | null>(null);
  const today = useToday();
  const itemMap = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const outfitMap = useMemo(() => new Map((outfits ?? []).map((o) => [o.id, o])), [outfits]);

  if (!people || !activePerson || !items || !outfits || !wear) return null;
  const person = activePerson;
  const mine = wear.filter((w) => w.personId === person.id);
  const entryFor = (date: string): WearEntry | undefined =>
    mine.find((w) => w.date === date && w.kind === 'worn') ?? mine.find((w) => w.date === date && w.kind === 'planned');
  const todayEntry = entryFor(today);
  const piecesOf = (w: WearEntry): OutfitPiece[] => {
    const o = w.outfitId ? outfitMap.get(w.outfitId) : undefined;
    if (o) return o.pieces;
    return w.itemIds.map((id) => ({ slot: slotOfCategory(itemMap.get(id)?.category ?? 'other'), itemId: id }));
  };
  const nameOf = (w: WearEntry) => (w.outfitId ? outfitMap.get(w.outfitId)?.name : undefined) ?? 'Outfit';
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const myOutfits = outfits.filter((o) => o.personId === person.id);
  const dateLabel = parseLocalDate(today).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className="screen">
      <header className="mb-5">
        <p className="meta m-0 text-[15px]">{dateLabel}</p>
        <h1 className="screen-title">Today</h1>
        {people.length > 1 && (
          <div className="mt-3">
            <PersonPills
              people={people}
              value={person.id}
              onChange={(v) => v !== 'all' && v !== 'shared' && setActivePersonId(v)}
              label="Who’s getting dressed"
            />
          </div>
        )}
      </header>

      <div className="grid gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-start">
        <section aria-label="Today’s outfit">
          {todayEntry ? (
            <div className="grid gap-3">
              <Collage pieces={piecesOf(todayEntry)} items={itemMap} className="max-w-[440px]" />
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="display m-0 text-[26px]">{nameOf(todayEntry)}</h2>
                  <p className="meta text-[14px]">{todayEntry.kind === 'worn' ? `${person.name} is wearing this today.` : 'Planned for today.'}</p>
                </div>
                <div className="flex gap-2">
                  {todayEntry.kind === 'planned' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        await logWear({ personId: person.id, date: today, kind: 'worn', outfitId: todayEntry.outfitId, itemIds: todayEntry.itemIds });
                        toast('Logged as worn.');
                      }}
                    >
                      Wearing it
                    </button>
                  )}
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/lookbook?person=${person.id}`)}>
                    Change
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="mirror grid aspect-[3/3.6] max-w-[440px] place-items-center p-10 text-center">
              <div className="mirror-floor" />
              <div className="relative z-[3] grid justify-items-center gap-3">
                <h2 className="display m-0 text-[30px] leading-tight">What are you wearing, {person.name}?</h2>
                <p className="meta max-w-[28ch] text-[15px]">
                  {myOutfits.length ? 'Swipe through your saved outfits, or build something new.' : 'Build your first outfit from the closet.'}
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {myOutfits.length > 0 && (
                    <button type="button" className="btn btn-primary" onClick={() => navigate(`/lookbook?person=${person.id}`)}>
                      <IconLooks size={18} /> Swipe outfits
                    </button>
                  )}
                  <button type="button" className={myOutfits.length ? 'btn btn-secondary' : 'btn btn-primary'} onClick={() => navigate('/dress')}>
                    <IconMirror size={18} /> Build one
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        <section aria-label="This week">
          <h2 className="section-title mb-3">This week</h2>
          <ol className="grid gap-1">
            {week.map((day) => {
              const e = entryFor(day);
              const d = parseLocalDate(day);
              return (
                <li key={day}>
                  <button type="button" className="list-row" onClick={() => setPlanDay(day)}>
                    <span className="w-12 flex-none">
                      <span className="block text-[12px] font-semibold text-[var(--color-muted)]">{d.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                      <span className="display block text-[24px]">{d.getDate()}</span>
                    </span>
                    {e ? (
                      <>
                        <span className="w-12 flex-none">
                          <Collage pieces={piecesOf(e)} items={itemMap} className="!rounded-lg" />
                        </span>
                        <span className="grid min-w-0">
                          <span className="truncate font-semibold">{nameOf(e)}</span>
                          <span className="meta text-[13px]">{e.kind === 'worn' ? 'Worn' : 'Planned'}</span>
                        </span>
                      </>
                    ) : (
                      <span className="meta text-[14.5px]">{day === today ? 'Nothing picked yet' : 'Plan an outfit'}</span>
                    )}
                  </button>
                  <hr className="divider" />
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <PlanSheet
        day={planDay}
        outfits={myOutfits}
        itemMap={itemMap}
        current={planDay ? entryFor(planDay) : undefined}
        onClose={() => setPlanDay(null)}
        onPick={async (o) => {
          if (!planDay) return;
          await logWear({ personId: person.id, date: planDay, kind: planDay === today ? 'worn' : 'planned', outfitId: o.id, itemIds: o.pieces.map((p) => p.itemId) });
          setPlanDay(null);
          toast(planDay === today ? 'Logged for today.' : 'Planned.');
        }}
        onClear={async (entry) => {
          await clearDay(entry.personId, entry.date);
          setPlanDay(null);
        }}
      />
    </div>
  );
}

function PlanSheet({
  day,
  outfits,
  itemMap,
  current,
  onClose,
  onPick,
  onClear
}: {
  day: string | null;
  outfits: Outfit[];
  itemMap: Map<string, Item>;
  current: WearEntry | undefined;
  onClose: () => void;
  onPick: (o: Outfit) => void;
  onClear: (e: WearEntry) => void;
}) {
  const title = day ? parseLocalDate(day).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }) : '';
  const sorted = [...outfits].sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name));
  return (
    <Sheet open={!!day} onClose={onClose} title={title}>
      {sorted.length === 0 ? (
        <div className="grid gap-4">
          <p className="meta">Save an outfit first, then plan it for any day.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/dress')}>
            Build an outfit
          </button>
        </div>
      ) : (
        <>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {sorted.map((o) => (
              <li key={o.id}>
                <button type="button" className="tile" onClick={() => onPick(o)} aria-pressed={current?.outfitId === o.id}>
                  <Collage pieces={o.pieces} items={itemMap} className={current?.outfitId === o.id ? 'ring-2 ring-[var(--color-ink)]' : ''} />
                  <span className="tile-name text-[13px]">{o.name}</span>
                </button>
              </li>
            ))}
          </ul>
          {current && (
            <button type="button" className="btn btn-ghost mt-4" onClick={() => onClear(current)}>
              Clear this day
            </button>
          )}
        </>
      )}
    </Sheet>
  );
}
