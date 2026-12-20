import { useState } from 'react';
import { useApp, useTitle } from '../app/state';
import { IconChevron, IconCube, IconGear, IconPlus } from '../components/Icons';
import { ScreenHeader, Sheet } from '../components/ui';
import { useBlobUrl } from '../lib/hooks';
import { formatLabel } from '../lib/modelFiles';
import { formatBytes } from '../lib/platform';
import { createPerson } from '../lib/repo';
import { navigate } from '../lib/router';
import type { Person } from '../lib/types';

function Avatar({ person }: { person: Person }) {
  const url = useBlobUrl(person.model?.posterBlobId);
  return (
    <span className="mirror grid h-24 w-[72px] flex-none place-items-center">
      {url ? (
        <img src={url} alt="" className="relative z-[1] h-[88%] w-[88%] object-contain" />
      ) : (
        <IconCube className="relative z-[1] text-[var(--color-muted)]" />
      )}
    </span>
  );
}

export function People() {
  useTitle('People');
  const { people, toast } = useApp();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  if (!people) return null;

  return (
    <div className="screen">
      <ScreenHeader
        title="People"
        subtitle="Each person gets their own 3D model, rails and outfits."
        actions={
          <button type="button" className="icon-btn" aria-label="Settings" onClick={() => navigate('/settings')}>
            <IconGear />
          </button>
        }
      />
      <ul className="grid max-w-2xl gap-1">
        {people.map((p) => (
          <li key={p.id}>
            <button type="button" className="list-row" onClick={() => navigate(`/person/${p.id}`)}>
              <Avatar person={p} />
              <span className="grid flex-1">
                <span className="display text-[24px]">{p.name}</span>
                <span className="meta text-[14px]">
                  {p.model && !p.useMannequin ? `${formatLabel(p.model.format)}, ${formatBytes(p.model.bytes)}` : 'Using the mannequin. Add a 3D scan.'}
                </span>
              </span>
              <IconChevron className="text-[var(--color-muted)]" />
            </button>
            <hr className="divider" />
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="btn btn-secondary" onClick={() => setAdding(true)}>
          <IconPlus size={18} /> Add a person
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/guide')}>
          How to get a realistic 3D scan
        </button>
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a person">
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const p = await createPerson(name);
            setName('');
            setAdding(false);
            toast(`Added ${p.name}.`);
          }}
        >
          <label className="field">
            <span>Name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          </label>
          <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
            Add
          </button>
        </form>
      </Sheet>
    </div>
  );
}
