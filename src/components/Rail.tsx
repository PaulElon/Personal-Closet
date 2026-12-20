import { useEffect, useLayoutEffect, useRef } from 'react';
import type { SlotDef } from '../lib/taxonomy';
import type { Item } from '../lib/types';
import { IconCheck, IconClose, IconLaundry, IconLock } from './Icons';
import { ItemImage } from './ItemImage';

// A brass clothes rail: swipe sideways and whatever stops in the middle is what you're wearing.
// Scroll-snap does the physics natively (smooth on iPhone); we only read where it settled.

function centeredIndex(el: HTMLElement): number {
  const mid = el.scrollLeft + el.clientWidth / 2;
  let best = 0;
  let bestD = Infinity;
  Array.from(el.children).forEach((c, i) => {
    const card = c as HTMLElement;
    const d = Math.abs(card.offsetLeft + card.offsetWidth / 2 - mid);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

export function Rail({
  slot,
  items,
  selectedId,
  onSelect,
  locked,
  onToggleLock
}: {
  slot: SlotDef;
  items: Item[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  locked: boolean;
  onToggleLock: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Where our own (programmatic) scroll is heading. Only scrolls the user makes may change the selection. */
  const expected = useRef<number | null>(null);
  const latest = useRef({ items, selectedId, onSelect });
  latest.current = { items, selectedId, onSelect };

  // Bring the selected card to the middle when selection changes from outside (shuffle, loading an outfit).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const idx = selectedId ? items.findIndex((i) => i.id === selectedId) + 1 : 0;
    const card = el.children[Math.max(0, idx)] as HTMLElement | undefined;
    if (!card) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const target = Math.min(max, Math.max(0, card.offsetLeft + card.offsetWidth / 2 - el.clientWidth / 2));
    if (Math.abs(el.scrollLeft - target) > 1) {
      expected.current = target;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollTo({ left: target, behavior: first.current || reduce ? 'auto' : 'smooth' });
    }
    first.current = false;
  }, [selectedId, items]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const settle = () => {
      if (expected.current !== null) {
        // Our own animation: wait until it lands, never select along the way.
        if (Math.abs(el.scrollLeft - expected.current) <= 2) expected.current = null;
        return;
      }
      const { items: list, selectedId: sel, onSelect: pick } = latest.current;
      const idx = centeredIndex(el);
      const id = idx === 0 ? null : (list[idx - 1]?.id ?? null);
      if (id !== sel) pick(id);
    };
    const onScroll = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(settle, 130);
    };
    const userTookOver = () => {
      expected.current = null;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('pointerdown', userTookOver, { passive: true });
    el.addEventListener('touchstart', userTookOver, { passive: true });
    el.addEventListener('wheel', userTookOver, { passive: true });
    el.addEventListener('keydown', userTookOver);
    return () => {
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('pointerdown', userTookOver);
      el.removeEventListener('touchstart', userTookOver);
      el.removeEventListener('wheel', userTookOver);
      el.removeEventListener('keydown', userTookOver);
      clearTimeout(timer.current);
    };
  }, []);

  const selectedName = items.find((i) => i.id === selectedId)?.name;

  return (
    <section aria-label={slot.rail} data-rail={slot.id}>
      <div className="mb-0.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <h3 className="m-0 flex-none text-[14px] font-semibold">{slot.rail}</h3>
          <span className="meta truncate text-[13px]">{selectedName ?? 'None'}</span>
        </div>
        <button
          type="button"
          className="icon-btn icon-btn-plain !h-11 !w-11 -my-1"
          aria-pressed={locked}
          aria-label={locked ? `Unlock ${slot.rail}` : `Lock ${slot.rail} while shuffling`}
          onClick={onToggleLock}
        >
          <IconLock open={!locked} size={18} />
        </button>
      </div>
      <div className="rail-wrap">
        <div
          ref={ref}
          className="rail relative"
          role="listbox"
          aria-label={`${slot.rail} choices`}
          aria-orientation="horizontal"
          onKeyDown={(e) => {
            const ids: (string | null)[] = [null, ...items.map((i) => i.id)];
            const at = ids.indexOf(selectedId);
            const to = moveIndex(e.key, at, ids.length);
            if (to === null) return;
            e.preventDefault();
            onSelect(ids[to] ?? null);
            (ref.current?.children[to] as HTMLElement | undefined)?.focus({ preventScroll: true });
          }}
        >
          <button
            type="button"
            role="option"
            aria-selected={selectedId === null}
            tabIndex={selectedId === null ? 0 : -1}
            className="rail-card"
            onClick={() => onSelect(null)}
          >
            <span className="rail-img text-[var(--color-muted)]">
              <IconClose size={26} />
            </span>
            <span className="rail-label">None</span>
          </button>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={selectedId === item.id}
              tabIndex={selectedId === item.id ? 0 : -1}
              className="rail-card"
              onClick={() => onSelect(item.id)}
              aria-label={item.name}
            >
              <span className="rail-img relative">
                <ItemImage item={item} />
                {item.inLaundry && (
                  <span className="badge !h-6 !w-6 !text-[var(--color-muted)]" title="In the laundry">
                    <IconLaundry size={14} />
                  </span>
                )}
              </span>
              <span className="rail-label">{item.name}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/** For slots where several pieces can be worn together (jewelry, ties & scarves, extras). */
export function MultiRail({
  slot,
  items,
  selectedIds,
  onToggle,
  locked,
  onToggleLock
}: {
  slot: SlotDef;
  items: Item[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  locked: boolean;
  onToggleLock: () => void;
}) {
  return (
    <section aria-label={slot.rail} data-rail={slot.id}>
      <div className="mb-0.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <h3 className="m-0 flex-none text-[14px] font-semibold">{slot.rail}</h3>
          <span className="meta truncate text-[13px]">{selectedIds.length ? `${selectedIds.length} on` : 'Tap to add'}</span>
        </div>
        <button
          type="button"
          className="icon-btn icon-btn-plain !h-11 !w-11 -my-1"
          aria-pressed={locked}
          aria-label={locked ? `Unlock ${slot.rail}` : `Lock ${slot.rail} while shuffling`}
          onClick={onToggleLock}
        >
          <IconLock open={!locked} size={18} />
        </button>
      </div>
      <div className="rail-wrap">
        <div
          className="rail relative !snap-none !px-[18px] md:!px-0"
          role="group"
          aria-label={`${slot.rail} choices`}
          onKeyDown={(e) => {
            const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
            const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
            const to = moveIndex(e.key, at, buttons.length);
            if (to === null) return;
            e.preventDefault();
            buttons.forEach((b, i) => (b.tabIndex = i === to ? 0 : -1));
            buttons[to]?.focus();
          }}
        >
          {items.map((item, idx) => {
            const on = selectedIds.includes(item.id);
            return (
              <button key={item.id} type="button" className="rail-card" aria-pressed={on} tabIndex={idx === 0 ? 0 : -1} onClick={() => onToggle(item.id)}>
                <span className="rail-img relative">
                  <ItemImage item={item} />
                  {on && (
                    <span className="badge !bg-[var(--color-ink)] !text-[var(--color-plaster)]">
                      <IconCheck size={15} />
                    </span>
                  )}
                </span>
                <span className="rail-label">{item.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** Arrow-key navigation for a horizontal rail: returns the index to move to, or null for other keys. */
function moveIndex(key: string, at: number, count: number): number | null {
  if (count === 0) return null;
  const from = Math.max(0, at);
  switch (key) {
    case 'ArrowRight':
      return Math.min(count - 1, from + 1);
    case 'ArrowLeft':
      return Math.max(0, from - 1);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
