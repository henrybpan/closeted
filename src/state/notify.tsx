import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

interface Notice { id: number; text: string; action?: { label: string; run: () => void } }
type Notify = (text: string, action?: Notice['action']) => void;

const NotifyContext = createContext<Notify>(() => undefined);
export const useNotify = (): Notify => use(NotifyContext);

const SHOWN_MS = 7000;
const CAN_POPOVER = typeof HTMLElement.prototype.showPopover === 'function';

export function NotifyProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const next = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const notify = useCallback<Notify>((text, action) => {
    next.current += 1;
    setNotice({ id: next.current, text, action });
  }, []);

  useEffect(() => {
    if (!notice) return;
    // A popover sits above any open dialog, so messages are never hidden behind one.
    const element = box.current;
    if (CAN_POPOVER && element && !element.matches(':popover-open')) element.showPopover();
    const timer = setTimeout(() => setNotice(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <NotifyContext value={notify}>
      {children}
      <div aria-live="polite" className="notice-region">
        {notice && (
          <div className="notice" ref={box} popover={CAN_POPOVER ? 'manual' : undefined} key={notice.id}>
            <span>{notice.text}</span>
            {notice.action && (
              <button type="button" onClick={() => { notice.action?.run(); setNotice(null); }}>{notice.action.label}</button>
            )}
            <button type="button" aria-label="Dismiss message" onClick={() => setNotice(null)}>×</button>
          </div>
        )}
      </div>
    </NotifyContext>
  );
}
