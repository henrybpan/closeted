import { useEffect, useState, type FormEvent } from 'react';
import { Garment } from '../components/Garment';
import { LookBoard } from '../components/LookBoard';
import { SLOTS } from '../domain/catalog';
import { resolvePieces, type Suggestion } from '../domain/stylist';
import type { Look, Pieces } from '../domain/types';
import { newId } from '../lib/id';
import { useApp } from '../state/app';
import { examplesFor } from '../state/builder';
import { useWardrobe } from '../state/wardrobe';

const signature = (pieces: Pieces) => SLOTS.map((s) => pieces[s] ?? '').join('|');

function LookColumn({ look, index }: { look: Suggestion; index: number }) {
  const { items, looks, saveLook, deleteLook } = useWardrobe();
  const { builder } = useApp();
  const saved = looks.find((l) => signature(l.pieces) === signature(look.pieces));
  const toggleSaved = () => {
    if (saved) return void deleteLook(saved.id);
    const record: Look = {
      id: newId(), title: look.title, brief: builder.text, unit: builder.unit, pieces: look.pieces, reasons: look.reasons, createdAt: Date.now(),
    };
    void saveLook(record);
  };
  return (
    <article className="look" aria-label={look.title}>
      <LookBoard
        pieces={look.pieces} items={items} brief={builder.brief} held={builder.held}
        onToggleHold={builder.toggleHold} onChange={(pieces) => builder.changeLook(index, pieces)}
      />
      <div className="look-text">
        <h2>{look.title}</h2>
        {look.reasons.map((reason) => <p key={reason}>{reason}</p>)}
        <button type="button" className={saved ? 'button' : 'button button-quiet'} aria-pressed={saved !== undefined} onClick={toggleSaved}>{saved ? 'Saved' : 'Save look'}</button>
      </div>
    </article>
  );
}

export function OutfitsView() {
  const { items, prefs } = useWardrobe();
  const { builder, openPanel } = useApp();
  const examples = examplesFor(prefs.unit);
  const [text, setText] = useState(builder.started ? builder.text : examples[0]!);
  const { find, started } = builder;

  useEffect(() => {
    if (!started) find(examples[0]!, prefs.unit);
    // Only the first visit starts from the example.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (event: FormEvent) => { event.preventDefault(); builder.find(text, prefs.unit); };
  const tryExample = (example: string) => { setText(example); builder.find(example, prefs.unit); };
  const held = Object.values(resolvePieces(builder.held, items));
  const looks = builder.looks.map((look, index) => ({ look, index })).filter(({ look }) => Object.keys(resolvePieces(look.pieces, items)).length > 0);

  return (
    <>
      <h1 className="page-title" tabIndex={-1}>Outfits</h1>
      <form className="ask" onSubmit={submit}>
        <label htmlFor="ask-text">What are you dressing for?</label>
        <textarea
          id="ask-text" rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
        />
        <button type="submit" className="button">Find outfits</button>
      </form>
      <div className="ask-notes">
        <p className="examples">Try {examples.slice(1).map((example) => (
          <button key={example} type="button" className="text-button" onClick={() => tryExample(example)}>{example}</button>
        ))}</p>
        {builder.brief.understood.length > 0 && (
          <ul className="chips" aria-label="Understood as">{builder.brief.understood.map((chip) => <li key={chip}>{chip}</li>)}</ul>
        )}
        {started && !builder.brief.tempGiven && <p className="hint">No weather mentioned, so this assumes a mild day. Add a temperature for a better answer.</p>}
      </div>

      {looks.length > 0 && (
        <div className="look-bar">
          {held.length > 0 ? (
            <ul className="held" aria-label="Held pieces">
              {held.map((item) => (
                <li key={item.id}>
                  <Garment item={item} alt="" eager /><span>{item.name}</span>
                  <button type="button" aria-label={`Let go of ${item.name}`} onClick={() => builder.toggleHold(SLOTS.find((s) => builder.held[s] === item.id)!, item.id)}>×</button>
                </li>
              ))}
            </ul>
          ) : <p className="hint"><span className="peg" aria-hidden="true" /> Press a peg to hold a piece. Press the piece to swap it.</p>}
          <button type="button" className="button" onClick={builder.again}>New ideas</button>
        </div>
      )}
      {builder.caveats.map((caveat) => <p className="caveat" key={caveat}>{caveat}</p>)}
      {looks.length > 0
        ? <div className={`looks looks-${looks.length}`}>{looks.map(({ look, index }) => <LookColumn key={index} look={look} index={index} />)}</div>
        : started && <div className="empty"><button type="button" className="button" onClick={() => openPanel({ kind: 'new' })}>Add to your closet</button></div>}
    </>
  );
}
