import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: 'small' | 'large';
  /** Clicking outside closes it. Off for forms, where a stray click could lose work. */
  dismissable?: boolean;
}

/** Measured, because a press on the dialog's own scrollbar also reports the dialog as its target. */
function isOutside(event: MouseEvent<HTMLDialogElement>): boolean {
  if (event.target !== event.currentTarget) return false;
  const box = event.currentTarget.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}

export function Dialog({ title, onClose, children, size = 'large', dismissable = true }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = ref.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`dialog dialog-${size}`}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onMouseDown={(event) => { if (dismissable && isOutside(event)) onClose(); }}
    >
      <div className="dialog-body">
        <header className="dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16" /></svg>
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

interface ConfirmProps { title: string; children: ReactNode; confirm: string; cancel?: string; onConfirm: () => void; onCancel: () => void }

export function ConfirmDialog({ title, children, confirm, cancel = 'Cancel', onConfirm, onCancel }: ConfirmProps) {
  return (
    <Dialog title={title} onClose={onCancel} size="small">
      <p>{children}</p>
      <div className="actions">
        <button type="button" className="button" onClick={onConfirm}>{confirm}</button>
        <button type="button" className="text-button" onClick={onCancel}>{cancel}</button>
      </div>
    </Dialog>
  );
}
