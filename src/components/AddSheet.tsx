import { useRef, useState } from 'react';
import { setAddQueue } from '../lib/addQueue';
import { navigate } from '../lib/router';
import { IconCamera, IconPaste, IconPhotos, IconText } from './Icons';
import { Sheet } from './ui';

/**
 * Ways to add items: camera, photo library (many at once), paste a subject lifted in the iOS Photos app
 * (long-press a photo → Copy Subject), or no photo at all.
 */
export function AddSheet({ open, onClose, ownerId }: { open: boolean; onClose: () => void; ownerId?: string | 'shared' }) {
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const [pasteError, setPasteError] = useState<string>();
  const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard && 'read' in navigator.clipboard;

  function go(files: File[]) {
    if (!files.length) return;
    setAddQueue(files, ownerId);
    onClose();
    navigate('/add');
  }

  async function paste() {
    setPasteError(undefined);
    try {
      const items = await navigator.clipboard.read();
      const files: File[] = [];
      for (const it of items) {
        const type = it.types.find((t) => t.startsWith('image/'));
        if (type) {
          const blob = await it.getType(type);
          files.push(new File([blob], `pasted.${type.split('/')[1] ?? 'png'}`, { type }));
        }
      }
      if (files.length) go(files);
      else setPasteError('There’s no image on the clipboard. In Photos, touch and hold the item, then tap Copy Subject.');
    } catch {
      setPasteError('Pasting was blocked. Allow paste when asked, or choose the photo from your library instead.');
    }
  }

  const Row = ({ icon, title, body, onClick }: { icon: React.ReactNode; title: string; body: string; onClick: () => void }) => (
    <button type="button" className="list-row" onClick={onClick}>
      <span className="icon-btn">{icon}</span>
      <span className="grid">
        <span className="font-semibold">{title}</span>
        <span className="meta text-[13.5px]">{body}</span>
      </span>
    </button>
  );

  return (
    <Sheet open={open} onClose={onClose} title="Add to closet">
      <div className="grid">
        <Row icon={<IconCamera />} title="Take a photo" body="Lay it flat or hang it on a plain wall." onClick={() => camera.current?.click()} />
        <hr className="divider" />
        <Row icon={<IconPhotos />} title="Choose photos" body="Pick as many as you like and sort them one by one." onClick={() => library.current?.click()} />
        {canPaste && (
          <>
            <hr className="divider" />
            <Row icon={<IconPaste />} title="Paste a cut-out" body="In Photos, touch and hold the item, tap Copy Subject, then paste here." onClick={() => void paste()} />
          </>
        )}
        <hr className="divider" />
        <Row
          icon={<IconText />}
          title="Add without a photo"
          body="Just a name and color. You can add a photo later."
          onClick={() => {
            onClose();
            navigate(`/item/new${ownerId ? `?owner=${encodeURIComponent(ownerId)}` : ''}`);
          }}
        />
      </div>
      {pasteError && (
        <p className="mt-3 text-sm text-[var(--color-danger)]" role="alert">
          {pasteError}
        </p>
      )}
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          go(files);
        }}
      />
      <input
        ref={library}
        type="file"
        accept="image/*"
        multiple
        hidden
        data-testid="add-photos-input"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          go(files);
        }}
      />
    </Sheet>
  );
}
