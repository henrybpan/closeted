import { useMemo } from 'react';
import { Garment } from '../components/Garment';
import { colorInfo } from '../domain/color';
import { analyseGaps, type Usage } from '../domain/gaps';
import { count } from '../domain/text';
import { useApp } from '../state/app';
import { degrees } from '../state/builder';
import { useWardrobe } from '../state/wardrobe';

const STATUS_LABEL = { covered: 'Covered', thin: 'Thin', missing: 'Missing' } as const;

function UsageList({ title, note, rows }: { title: string; note: string; rows: Usage[] }) {
  const { openPanel } = useApp();
  return (
    <section>
      <h2>{title}</h2>
      <p className="hint">{note}</p>
      <ul className="usage">
        {rows.map(({ item, count: n }) => (
          <li key={item.id}>
            <button type="button" aria-label={item.name} onClick={() => openPanel({ kind: 'view', id: item.id })}>
              <Garment item={item} alt="" /><span>{item.name}</span><span className="meta">{count(n, 'outfit')}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GapsView() {
  const { items, prefs } = useWardrobe();
  const { builder, go } = useApp();
  const { situations, additions, workhorses, idle } = useMemo(() => analyseGaps(items), [items]);
  const inUnit = (brief: string) => brief.replace(/(\d+) degrees/, (_, n: string) => degrees(Number(n), prefs.unit));
  const covered = situations.filter((s) => s.status === 'covered').length;

  return (
    <>
      <h1 className="page-title" tabIndex={-1}>Gaps</h1>
      <p className="lede">Your {count(items.length, 'piece')} {items.length === 1 ? 'covers' : 'cover'} {covered} of {situations.length} situations well.</p>
      <div className="gaps">
        <section className="gaps-situations">
          <table>
            <caption className="visually-hidden">How your closet covers each situation</caption>
            <thead className="visually-hidden"><tr><th>Situation</th><th>Status</th><th>Outfits</th><th>Why</th><th>Try it</th></tr></thead>
            <tbody>
              {situations.map((s) => (
                <tr key={s.id} className={`is-${s.status}`}>
                  <th scope="row">{s.label}</th>
                  <td className="status"><span className="peg" aria-hidden="true" />{STATUS_LABEL[s.status]}</td>
                  <td className="figure">{s.outfits > 0 ? count(s.outfits, 'outfit') : ''}</td>
                  <td>{s.detail}</td>
                  <td>{items.length > 1 && <button type="button" className="text-button" aria-label={`See outfits for ${s.label}`} onClick={() => { builder.find(inUnit(s.brief), prefs.unit); go('outfits'); }}>See outfits</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h2>What would help most</h2>
          <p className="hint">Worked out by adding each basic to your closet and counting the new outfits it makes.</p>
          {additions.length === 0 && <p>Nothing stands out. Your basics are covered.</p>}
          <ol className="additions">
            {additions.map((a) => (
              <li key={a.name}>
                <span className="swatch" style={{ backgroundColor: colorInfo(a.color).hex }} />
                <div><h3>{a.name}</h3><p>{a.why}</p></div>
                {a.unlocks > 0 && <p className="figure">+{count(a.unlocks, 'outfit')}</p>}
              </li>
            ))}
          </ol>
        </section>
        {workhorses.length > 0 && (
          <div className="gaps-usage">
            <UsageList title="Working hardest" note="The top, trousers and shoes that appear in the most of these outfits." rows={workhorses} />
            <UsageList title="Hardest to place" note="In the fewest. Try styling one before buying anything." rows={idle} />
          </div>
        )}
      </div>
    </>
  );
}
