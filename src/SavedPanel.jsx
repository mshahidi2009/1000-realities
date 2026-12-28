import { HERE } from './native.js'
import { ARCHETYPES, ARCHETYPE_ORDER } from './engine.js'

const pct = (p) => (p >= 0.1 ? `${(p * 100).toFixed(0)}%` : p >= 0.001 ? `${(p * 100).toFixed(1)}%` : `${(p * 100).toFixed(2)}%`)
const KIND = { reality: 'One reality', ending: 'Every ending of this kind', set: 'A set of realities' }

// The parking lot: what you starred, grouped by how it ends.
export default function SavedPanel({ items, currentKey, phone, onOpen, onPlan, onRemove, onUpdate, onClose }) {
  const groups = ARCHETYPE_ORDER.map((a) => [a, items.filter((it) => it.summary.ending === a)]).filter(([, list]) => list.length)
  return (
    <aside className="saved-panel" aria-label="Saved realities">
      <div className="panel-head">
        <h2>Saved</h2>
        <button className="icon" onClick={onClose} title="Close">
          ✕
        </button>
      </div>
      {!items.length ? (
        <div className="saved-empty">
          <p>Nothing saved yet.</p>
          <p className="muted">
            Star a reality in its details panel, or star a set you isolated (a storyline, a cliff, a kind of ending) from the bar at the top of the map. Saved items stay here to come back to, and each one can become a plan.
          </p>
        </div>
      ) : (
        groups.map(([a, list]) => (
          <section key={a} className="saved-group">
            <h3 style={{ '--c': ARCHETYPES[a].color }}>
              <i /> {ARCHETYPES[a].name}
            </h3>
            {list.map((it) => (
              <article key={it.id} className="saved-item">
                <input className="saved-title" value={it.title} aria-label="Name" onChange={(e) => onUpdate(it.id, { title: e.target.value })} />
                <p className="muted small">
                  {KIND[it.goal.kind]}
                  {it.summary.count > 1 ? ` · ${it.summary.count.toLocaleString()} realities` : ''}
                  {it.summary.score != null ? ` · ${Math.round(it.summary.score)} / 100 for you` : ''}
                  {it.summary.share ? (it.goal.kind === 'reality' ? ` · about 1 in ${Math.round(1 / it.summary.share).toLocaleString()}` : ` · ${pct(it.summary.share)} of futures`) : ''}
                  {it.key !== currentKey ? ' · from other settings' : ''}
                </p>
                {it.summary.path?.length > 0 && <p className="saved-path">{it.summary.path.join(' › ')}</p>}
                {it.plan && <p className="saved-plan">Plan in progress{planCount(it.plan) ? `: ${planCount(it.plan)} action${planCount(it.plan) === 1 ? '' : 's'}` : ''}</p>}
                <textarea className="saved-note" placeholder="Why it's worth coming back to" value={it.note} rows={it.note ? 2 : 1} onChange={(e) => onUpdate(it.id, { note: e.target.value })} />
                <div className="saved-actions">
                  <button className="chip" onClick={() => onOpen(it)} title={it.key !== currentKey ? 'Puts the map back to the settings this was saved with' : 'Show it on the map'}>
                    Show on map
                  </button>
                  {!phone && (
                    <button className="chip go" onClick={() => onPlan(it)}>
                      {it.plan ? 'Open plan' : 'Plan a path here'} →
                    </button>
                  )}
                  <button className="chip danger" onClick={() => onRemove(it.id)} title="Remove from saved">
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </section>
        ))
      )}
      {phone && items.length > 0 && <p className="muted small">Plans open on a computer, where there's room for the whole path.</p>}
      <p className="muted small saved-foot">Saved {HERE} only.</p>
    </aside>
  )
}

const planCount = (plan) => Object.values(plan.steps ?? {}).filter((s) => s.action?.trim()).length
