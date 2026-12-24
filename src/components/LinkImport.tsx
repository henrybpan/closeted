import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { readLink, siteOf } from '../../shared/productLink.js';
import { ImportProblem, importProduct, type Imported } from '../lib/importProduct';

interface LinkImportProps {
  /** Fills in the form, and resolves to a sentence about what happened. */
  onImported: (imported: Imported) => Promise<string>;
  onFailed: (link: string) => void;
  onBusy: (busy: boolean) => void;
}
interface Status { kind: 'note' | 'done' | 'problem'; text: string; isLinkWrong?: boolean }

const LINK_PROBLEMS = {
  empty: 'Paste a product link first.',
  'not-a-link': 'That is not a web link. Copy the address of the product page and paste it here.',
  'too-long': 'That link is too long. Copy the plain address of the product page.',
  'not-public': 'That link is not a public shop page. Links with a login, or to a private network, cannot be used.',
} as const;

export function LinkImport({ onImported, onFailed, onBusy }: LinkImportProps) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef<AbortController | null>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  const statusId = useId();
  const hintId = useId();

  useEffect(() => () => running.current?.abort(), []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (running.current) return;
    const link = readLink(text);
    if ('problem' in link) {
      setStatus({ kind: 'problem', text: LINK_PROBLEMS[link.problem], isLinkWrong: true });
      return;
    }
    const job = new AbortController();
    const settle = (next: Status) => {
      running.current = null;
      setBusy(false);
      onBusy(false);
      setStatus(next);
    };
    running.current = job;
    setBusy(true);
    onBusy(true);
    setStatus({ kind: 'note', text: `Reading ${siteOf(link.url)}. This can take a few seconds.` });
    try {
      const imported = await importProduct(link.url, job.signal);
      settle({ kind: 'done', text: await onImported(imported) });
    } catch (error) {
      if (job.signal.aborted) return settle({ kind: 'note', text: 'Import cancelled.' });
      if (!(error instanceof ImportProblem)) console.error('Import failed', error);
      onFailed(link.url);
      settle({ kind: 'problem', text: error instanceof ImportProblem ? error.message : 'The import did not work. You can fill in the piece yourself.' });
    }
  };

  return (
    <form className="link-import" onSubmit={submit} noValidate>
      <label className="field">
        <span>Import from a link</span>
        <input
          type="url" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="https://" value={text}
          aria-invalid={status?.isLinkWrong ?? false} aria-describedby={`${hintId} ${statusId}`} onChange={(e) => { setText(e.target.value); if (status?.isLinkWrong) setStatus(null); }}
        />
      </label>
      {/* Not `disabled`, which would drop keyboard focus while the page is being read. */}
      <button ref={importButton} type="submit" className="button button-quiet" aria-disabled={busy}>Import</button>
      <p className="hint" id={hintId}>Paste a shop&rsquo;s product page to fill in the form. Only the link is sent, never your photos or closet.</p>
      <div className="link-status">
        <p role="status" id={statusId} className={status?.kind === 'problem' ? 'field-error' : status ? `link-${status.kind}` : undefined}>{status?.text}</p>
        {busy && <button type="button" className="text-button" aria-label="Cancel import" onClick={() => { running.current?.abort(); importButton.current?.focus(); }}>Cancel</button>}
      </div>
    </form>
  );
}
