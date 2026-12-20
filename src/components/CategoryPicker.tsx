import { useMemo, useState } from 'react';
import { SLOTS, searchCategories, categoryOf } from '../lib/taxonomy';
import { Silhouette } from './Silhouette';
import { Sheet } from './ui';
import { IconSearch } from './Icons';

export function CategoryPicker({
  open,
  value,
  onPick,
  onClose
}: {
  open: boolean;
  value?: string;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const results = useMemo(() => searchCategories(q), [q]);
  return (
    <Sheet open={open} onClose={onClose} title="What is it?">
      <label className="relative mb-4 block">
        <span className="sr-only">Search categories</span>
        <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" size={18} />
        <input className="input pl-10" placeholder="Search: hoodie, loafers, scarf…" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="grid gap-5">
        {SLOTS.map((slot) => {
          const cats = results.filter((c) => c.slot === slot.id);
          if (!cats.length) return null;
          return (
            <section key={slot.id}>
              <h3 className="section-title mb-2 text-[15px]">{slot.rail}</h3>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {cats.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onPick(c.id);
                      setQ('');
                      onClose();
                    }}
                    aria-pressed={value === c.id}
                    className={`flex flex-col items-center gap-1 rounded-2xl border p-2.5 text-center text-[13px] font-semibold leading-tight ${
                      value === c.id ? 'border-[var(--color-ink)] bg-[var(--color-surface)]' : 'border-transparent bg-[var(--color-surface)]'
                    }`}
                  >
                    <Silhouette kind={c.silhouette} color="#c9cfd8" className="h-11 w-11" />
                    {c.label}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
        {results.length === 0 && <p className="meta">Nothing matches “{q}”. Try another word, or pick Other.</p>}
      </div>
    </Sheet>
  );
}

export function CategoryButton({ value, onClick }: { value: string; onClick: () => void }) {
  const c = categoryOf(value);
  return (
    <button type="button" className="btn btn-secondary w-full justify-between" onClick={onClick} aria-label={`Category: ${c.label}. Change`}>
      <span className="flex items-center gap-2">
        <Silhouette kind={c.silhouette} color="#c9cfd8" className="h-7 w-7" />
        {c.label}
      </span>
      <span className="meta text-sm">Change</span>
    </button>
  );
}
