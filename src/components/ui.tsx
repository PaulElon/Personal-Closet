import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconBack, IconClose } from './Icons';
import { goBack } from '../lib/router';

export function ScreenHeader({
  title,
  subtitle,
  back,
  actions
}: {
  title: string;
  subtitle?: ReactNode;
  back?: string;
  actions?: ReactNode;
}) {
  if (!back) {
    return (
      <header className="mb-5">
        <div className="flex items-end justify-between gap-3">
          <h1 className="screen-title min-w-0">{title}</h1>
          {actions && <div className="flex flex-none items-center gap-2 pb-1">{actions}</div>}
        </div>
        {subtitle && <div className="meta mt-1.5">{subtitle}</div>}
      </header>
    );
  }
  return (
    <header className="mb-5">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <button type="button" className="icon-btn icon-btn-plain -ml-2" onClick={() => goBack(back)} aria-label="Back">
          <IconBack />
        </button>
        <div className="flex items-center gap-2">{actions}</div>
      </div>
      <h1 className="screen-title">{title}</h1>
      {subtitle && <div className="meta mt-1.5">{subtitle}</div>}
    </header>
  );
}

/** Bottom sheet on phones, centered dialog on iPad/desktop. Escape and backdrop tap close it. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  labelledBy
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  labelledBy?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => ref.current?.focus(), 30);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(t);
      document.body.style.overflow = prevOverflow;
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <>
      <div className="backdrop" onClick={onClose} />
      <div
        ref={ref}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy ?? (title ? id : undefined)}
        tabIndex={-1}
      >
        <div className="sheet-grip" />
        {title && (
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id={id} className="display m-0 text-[26px]">
              {title}
            </h2>
            <button type="button" className="icon-btn icon-btn-plain -mr-2" onClick={onClose} aria-label="Close">
              <IconClose />
            </button>
          </div>
        )}
        {children}
      </div>
    </>,
    document.body
  );
}

export function ConfirmSheet({
  open,
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  onClose
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="meta mb-6 text-[15px]">{body}</div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={danger ? 'btn btn-primary !bg-[var(--color-danger)] !text-white' : 'btn btn-primary'}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: ReactNode; action?: ReactNode }) {
  return (
    <div className="max-w-md py-10">
      <h2 className="display m-0 text-[28px]">{title}</h2>
      <p className="meta mt-2 text-[15.5px]">{body}</p>
      {action && <div className="mt-5 flex flex-wrap gap-3">{action}</div>}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ChipToggle({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}
