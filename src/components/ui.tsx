import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconBack, IconClose } from './Icons';
import { goBack, routeChanges } from '../lib/router';

// The screen the app opens on keeps the browser's default focus; after any navigation, the new screen's
// title takes focus so screen-reader and keyboard users land on it instead of a removed node (review H6).
function useFocusOnMount() {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (routeChanges() === 0) return;
    if (document.querySelector('[role="dialog"]')) return;
    ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
}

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
  const titleRef = useFocusOnMount();
  if (!back) {
    return (
      <header className="mb-5">
        <div className="flex items-end justify-between gap-3">
          <h1 ref={titleRef} tabIndex={-1} className="screen-title min-w-0">
            {title}
          </h1>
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
      <h1 ref={titleRef} tabIndex={-1} className="screen-title">
        {title}
      </h1>
      {subtitle && <div className="meta mt-1.5">{subtitle}</div>}
    </header>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
let openSheets = 0;

/** Bottom sheet on phones, centered dialog on iPad/desktop. Escape and backdrop tap close it. Focus stays inside. */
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
  // Parents usually pass an inline onClose; keeping it in a ref means a parent re-render (e.g. typing in a
  // field inside the sheet) doesn't re-run the open/close effect and yank focus away (review C3).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !ref.current) return;
      // Keep keyboard focus inside the dialog (aria-modal).
      const focusables = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusables.length === 0) {
        e.preventDefault();
        ref.current.focus();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;
      if (!ref.current.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && (active === first || active === ref.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => ref.current?.focus(), 30);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Hide the app behind the sheet from screen readers and taps (the sheet is portalled outside #root).
    const appRoot = document.getElementById('root');
    openSheets++;
    if (appRoot) appRoot.inert = true;
    return () => {
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(t);
      document.body.style.overflow = prevOverflow;
      openSheets--;
      if (appRoot && openSheets === 0) appRoot.inert = false;
      prev?.focus?.();
    };
  }, [open]);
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
          className={danger ? 'btn btn-primary !bg-[var(--color-danger)] !text-[var(--color-on-danger)]' : 'btn btn-primary'}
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
