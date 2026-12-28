// An environment opened from the workspace: its living model on the map, a header with
// what defines it, and on the right what's kept in it (saved realities and plans).
// The map itself is App's, so everything stays live and editable here.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ARCHETYPES } from './engine.js'
import { PLAN_TYPES, plansOf, progress, shortDate, dueState } from './checklist.js'
import { InlineName, ConfirmDelete } from './Workspace.jsx'

const HORIZONS = [[0.5, '6 months'], [1, '1 year'], [2, '2 years'], [3, '3 years'], [5, '5 years'], [10, '10 years'], [20, '20 years']]

export function EnvHeader({ env, scenario, horizon, lenses, inputsOpen, phone, onRename, onHorizon, onScenario, onInputs, onWorkspace, onMap }) {
  const [name, setName] = useState(env.name)
  useEffect(() => setName(env.name), [env.name])
  const dirs = scenario.directions ?? []
  const setDir = (i, label) => onScenario((sc) => ({ ...sc, directions: sc.directions.map((d, j) => (j === i ? { ...d, label } : d)) }))
  const hz = HORIZONS.some(([h]) => h === horizon) ? horizon : null
  // The map's own controls sit just under this header, however tall it is.
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    const app = el?.closest('.app')
    if (!el || !app) return
    const ro = new ResizeObserver(() => app.style.setProperty('--env-head', `${el.offsetHeight + 10}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <header ref={ref} className={phone ? 'env-head phone' : 'env-head'}>
      <nav className="ws-crumbs env-crumbs" aria-label="Where you are">
        <button onClick={() => onWorkspace('overview')}>My workspace</button>
        <span className="sep">›</span>
        <button onClick={() => onWorkspace('environments')}>Environments</button>
        <span className="sep">›</span>
        <b>{env.name}</b>
      </nav>
      <div className="env-head-row">
        <input
          className="env-name"
          value={name}
          maxLength={120}
          aria-label="Environment name"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
          onBlur={() => (name.trim() && name.trim() !== env.name ? onRename(name) : setName(env.name))}
        />
        <div className="env-actions">
          <button className={inputsOpen ? 'chip on' : 'chip'} onClick={onInputs} aria-pressed={inputsOpen}>
            {inputsOpen ? '✓ Done editing' : '✎ Edit inputs'}
          </button>
          <button className="chip go" onClick={onMap} title="Leave the environment page and use the full editor">
            Open on the map →
          </button>
        </div>
      </div>
      {!phone && (
        <div className="env-facts">
          <label className="env-fact">
            <span>Looking ahead</span>
            <select value={hz ?? ''} onChange={(e) => e.target.value && onHorizon(Number(e.target.value))} aria-label="Time horizon">
              {!hz && <option value="">{horizon < 1 ? `${Math.round(horizon * 12)} months` : `${horizon} years`}</option>}
              {HORIZONS.map(([h, label]) => (
                <option key={h} value={h}>{label}</option>
              ))}
            </select>
          </label>
          {dirs.length > 0 && (
            <div className="env-fact">
              <span>Directions</span>
              <div className="env-dirs">
                {dirs.map((d, i) => (
                  <input key={d.id ?? i} className="env-dir" value={d.label} aria-label={`Direction ${i + 1}`} onChange={(e) => setDir(i, e.target.value)} size={Math.max(8, Math.min(28, d.label.length))} />
                ))}
              </div>
            </div>
          )}
          <div className="env-fact env-lenses">{lenses}</div>
        </div>
      )}
    </header>
  )
}

export function EnvTabs({ tab, onTab, counts }) {
  return (
    <div className="reality-tabs env-tabs" role="tablist" aria-label="In this environment">
      {[['saved', `Saved${counts.saved ? ` ${counts.saved}` : ''}`], ['plans', `Plans${counts.plans ? ` ${counts.plans}` : ''}`], ['reality', 'Reality']].map(([id, label]) => (
        <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => onTab(id)}>
          {label}
        </button>
      ))}
    </div>
  )
}

// The saved realities or the plans in this environment. Picking one lights it up on the map.
export function EnvSide({ tab, onTab, items, picked, onPick, onUpdate, onRemove, onRestore, onOpenPlan, onHide }) {
  const plans = items.flatMap((it) => plansOf(it).map((pl) => ({ it, ...pl })))
  const saved = items.filter((it) => !plansOf(it).length)
  const [mode, setMode] = useState(null) // 'rename' | 'note' | 'delete', for the picked one
  const [undo, setUndo] = useState(null)
  useEffect(() => setMode(null), [picked, tab])
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 8000)
    return () => clearTimeout(t)
  }, [undo])
  const del = (it, i) => {
    onRemove(it.id)
    setUndo({ text: `Deleted “${it.title}”`, run: () => onRestore(it, i) })
  }
  const delPlan = (x) => {
    const before = x.plan
    onUpdate(x.it.id, { [x.field]: null, pinned: plansOf(x.it).length > 1 })
    setUndo({ text: `Deleted the ${PLAN_TYPES[x.type].name.toLowerCase()}`, run: () => onUpdate(x.it.id, { [x.field]: before, pinned: true }) })
  }
  const ending = (it) => ARCHETYPES[it.summary?.ending]
  return (
    <aside className="panel right env-side">
      <div className="panel-head">
        <EnvTabs tab={tab} onTab={onTab} counts={{ saved: saved.length, plans: plans.length }} />
        <button className="icon" onClick={onHide} aria-label="Hide this panel" title="Hide">›</button>
      </div>
      {undo && (
        <div className="env-undo" role="status">
          <span>{undo.text}</span>
          <button onClick={() => { undo.run(); setUndo(null) }}>Undo</button>
        </div>
      )}
      {tab === 'saved' && (
        <>
          <p className="muted small">Realities you starred in this environment. Pick one to light it up on the map.</p>
          {!saved.length && <p className="ws-empty muted">Nothing saved here yet. Click a reality on the map, then ☆ Save it.</p>}
          <ul className="env-list">
            {saved.map((it, i) => {
              const a = ending(it)
              const on = picked === it.id
              return (
                <li key={it.id} className={on ? 'on' : ''}>
                  <button className="env-row" onClick={() => onPick(it)} aria-expanded={on}>
                    <i style={{ background: a?.color }} />
                    <span>
                      <b>{it.title}</b>
                      <small className="muted">
                        {a?.name}
                        {it.summary?.score != null ? ` · ${Math.round(it.summary.score)} / 100 for you` : ''}
                      </small>
                    </span>
                  </button>
                  {on && (
                    <div className="env-detail">
                      {mode === 'rename' && <InlineName value={it.title} label="Name of this saved reality" onDone={(v) => { if (v.trim()) onUpdate(it.id, { title: v.trim() }); setMode(null) }} />}
                      {it.summary?.path?.length > 0 && <p className="small muted ws-path">{it.summary.path.join(' › ')}</p>}
                      {mode === 'note' ? (
                        <textarea className="text" autoFocus rows={3} value={it.note ?? ''} placeholder="Why you saved it, what to watch, what to try next" aria-label="Note" onChange={(e) => onUpdate(it.id, { note: e.target.value })} onBlur={() => setMode(null)} />
                      ) : (
                        it.note && <p className="small ws-note-text">{it.note}</p>
                      )}
                      <p className="small muted">Saved {new Date(it.created).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                      {mode === 'delete' ? (
                        <ConfirmDelete text="Delete this saved reality?" onYes={() => del(it, i)} onNo={() => setMode(null)} />
                      ) : (
                        <div className="env-detail-actions">
                          <button className="chip" onClick={() => onTab('reality')}>See its details</button>
                          <button className="chip" onClick={() => setMode('rename')}>Rename</button>
                          <button className="chip" onClick={() => setMode('note')}>{it.note ? 'Edit note' : 'Add a note'}</button>
                          <button className="chip danger" onClick={() => setMode('delete')}>Delete</button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
      {tab === 'plans' && (
        <>
          <p className="muted small">Pursuit plans make a reality happen; Defense plans keep one from happening. Pick one to see its reality on the map.</p>
          {!plans.length && <p className="ws-empty muted">No plans here yet. Open a reality on the map, then build a plan under its Build tab.</p>}
          <ul className="env-list">
            {plans.map((x) => {
              const p = progress(x.plan)
              const on = picked === `${x.it.id}:${x.type}`
              const late = x.plan.steps.filter((st) => dueState(st) === 'overdue').length
              return (
                <li key={x.it.id + x.type} className={on ? 'on' : ''}>
                  <button className="env-row" onClick={() => onPick(x.it, x.type)} aria-expanded={on}>
                    <i style={{ background: ending(x.it)?.color }} />
                    <span>
                      <b>
                        {PLAN_TYPES[x.type].icon} {x.it.title}
                      </b>
                      <small className="muted">
                        {PLAN_TYPES[x.type].short} · {p.done} of {p.total} done
                        {late ? ` · ${late} overdue` : ''}
                      </small>
                      <span className="ws-progress">
                        <i style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} />
                      </span>
                    </span>
                  </button>
                  {on && (
                    <div className="env-detail">
                      {mode === 'rename' && <InlineName value={x.it.title} label="Plan name" onDone={(v) => { if (v.trim()) onUpdate(x.it.id, { title: v.trim() }); setMode(null) }} />}
                      {p.next ? (
                        <p className="small">
                          <b>Next:</b> {p.next.text || 'Untitled step'} <span className="muted">· due {shortDate(p.next.by)}</span>
                        </p>
                      ) : (
                        <p className="small">Every step is done.</p>
                      )}
                      {mode === 'delete' ? (
                        <ConfirmDelete text="Delete this plan? The reality stays saved." onYes={() => delPlan(x)} onNo={() => setMode(null)} />
                      ) : (
                        <div className="env-detail-actions">
                          <button className="chip go" onClick={() => onOpenPlan(x)}>Open the plan</button>
                          <button className="chip" onClick={() => onTab('reality')}>See its reality</button>
                          <button className="chip" onClick={() => setMode('rename')}>Rename</button>
                          <button className="chip danger" onClick={() => setMode('delete')}>Delete plan</button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </aside>
  )
}
