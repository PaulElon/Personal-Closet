import type { Id, Person } from '../lib/types';

/** "Who's getting dressed": one pill per person, optional "Everyone"/"Shared" filters for the closet. */
export function PersonPills({
  people,
  value,
  onChange,
  includeAll,
  includeShared,
  label = 'Person'
}: {
  people: Person[];
  value: Id | 'all' | 'shared';
  onChange: (v: Id | 'all' | 'shared') => void;
  includeAll?: boolean;
  includeShared?: boolean;
  label?: string;
}) {
  return (
    <div className="chip-row" role="radiogroup" aria-label={label}>
      {includeAll && (
        <button type="button" role="radio" className="chip" aria-checked={value === 'all'} onClick={() => onChange('all')}>
          Everyone
        </button>
      )}
      {people.map((p) => (
        <button key={p.id} type="button" role="radio" className="chip" aria-checked={value === p.id} onClick={() => onChange(p.id)}>
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: p.color }} aria-hidden="true" />
          {p.name}
        </button>
      ))}
      {includeShared && (
        <button type="button" role="radio" className="chip" aria-checked={value === 'shared'} onClick={() => onChange('shared')}>
          Shared
        </button>
      )}
    </div>
  );
}
