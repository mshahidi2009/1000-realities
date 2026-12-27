// The account workspace: the zoomed-out view of everything kept in the account.
// Plans you pinned, realities you saved and your environments (saved scenarios),
// with a way back into the modeling session at every level.
// Data lives in each environment's row; App.jsx owns the environment on the map.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ARCHETYPES, NODE_CLASSES } from './engine.js'
import { listWorkspace, updateEnvironment } from './cloud.js'
import { progress, shortDate } from './checklist.js'
import { withKeys } from './saved.js'

const PAGES = [
  ['overview', 'Overview'],
  ['plans', 'Plans'],
  ['saved', 'Saved realities'],
  ['environments', 'Environments'],
]
const when = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const plural = (n, w, many = `${w}s`) => `${n} ${n === 1 ? w : many}`

export default function Workspace({ phone, env, liveSaved, user, onClose, onOpenEnv, onOpenItem, onUpdateItem, onNewEnv }) {
  const [rows, setRows] = useState(null)
  const [failed, setFailed] = useState(false)
  const [page, setPage] = useState('overview')
  const [planRef, setPlanRef] = useState(null) // { envId, itemId } of the plan open in the workspace
  useEffect(() => {
    listWorkspace()
      .then((rs) => setRows(rs.map((r) => ({ ...r, saved: withKeys(r.saved) }))))
      .catch(() => setFailed(true))
  }, [])
  // The environment on the map is fresher than the account copy, so its items come from the map.
  const envs = useMemo(() => (rows ?? []).map((r) => (r.id === env?.id ? { ...r, saved: liveSaved } : r)), [rows, env?.id, liveSaved])
  const all = envs.flatMap((e) => (Array.isArray(e.saved) ? e.saved : []).map((it) => ({ it, env: e })))
  const plans = all.filter((x) => x.it.checklist).sort((a, b) => b.it.updated - a.it.updated)
  const saved = all.filter((x) => !x.it.checklist).sort((a, b) => b.it.updated - a.it.updated)
  const open = planRef && plans.find((x) => x.env.id === planRef.envId && x.it.id === planRef.itemId)

  const update = (envId, itemId, patch) => {
    if (envId === env?.id) return onUpdateItem(itemId, patch)
    // Another environment: save its list straight to the account.
    const row = rows.find((r) => r.id === envId)
    const next = row.saved.map((x) => (x.id === itemId ? { ...x, ...patch, updated: Date.now() } : x))
    setRows((rs) => rs.map((r) => (r.id === envId ? { ...r, saved: next } : r)))
    updateEnvironment(envId, { saved: next }).catch(() => setFailed(true))
  }
  const toggleStep = (x, stepId) =>
    update(x.env.id, x.it.id, { checklist: { ...x.it.checklist, steps: x.it.checklist.steps.map((s) => (s.id === stepId ? { ...s, done: !s.done } : s)) } })
  const unpin = (x) => {
    update(x.env.id, x.it.id, { checklist: null, pinned: false })
    setPlanRef(null)
  }
  const go = (p) => {
    setPage(p)
    setPlanRef(null)
  }

  const crumbs = [['My workspace', () => go('overview')]]
  if (page !== 'overview') crumbs.push([PAGES.find((p) => p[0] === page)[1], () => go(page)])
  if (open) crumbs.push([open.it.title, null])

  const body = failed ? (
    <p className="ws-note">Couldn't load your workspace. Check your connection and try again.</p>
  ) : !rows ? (
    <p className="ws-note">Loading your workspace…</p>
  ) : open ? (
    <PlanPage
      x={open}
      onToggle={(id) => toggleStep(open, id)}
      onMap={() => onOpenItem(open.env.id, open.it)}
      onUnpin={() => unpin(open)}
      onRename={(title) => update(open.env.id, open.it.id, { title })}
      onSteps={(steps) => update(open.env.id, open.it.id, { checklist: { ...open.it.checklist, steps, edited: true } })}
      onNotes={(notes) => update(open.env.id, open.it.id, { checklist: { ...open.it.checklist, notes } })}
    />
  ) : (
    <>
      {page === 'overview' && (
        <>
          <Head eyebrow="My workspace" title="Overview" text="Everything you keep in your account. Pick up a plan, revisit a reality you saved, or go back to modeling." />
          <section className="ws-card ws-session">
            <div>
              <span className="ws-eyebrow">Modeling session</span>
              <h3>{env ? env.name : 'Not saved to your account'}</h3>
              <p className="muted">The map you were working on, exactly as you left it.</p>
            </div>
            <button className="primary" onClick={onClose}>
              ← Back to the map
            </button>
          </section>
          <Section title="Plans in progress" count={plans.length} more={plans.length > 3 && (() => go('plans'))}>
            {plans.length ? <div className="ws-grid">{plans.slice(0, 3).map((x) => <PlanCard key={x.it.id} x={x} onOpen={() => setPlanRef({ envId: x.env.id, itemId: x.it.id })} />)}</div> : <Empty text='No plans yet. Open a reality on the map, press "Turn this into a plan" under its timeline, then pin it here.' />}
          </Section>
          <Section title="Saved realities" count={saved.length} more={saved.length > 3 && (() => go('saved'))}>
            {saved.length ? <div className="ws-grid">{saved.slice(0, 3).map((x) => <SavedCard key={x.it.id} x={x} onOpen={() => onOpenItem(x.env.id, x.it)} />)}</div> : <Empty text="Nothing saved yet. Star a reality in its details to keep it here." />}
          </Section>
          <Section title="Environments" count={envs.length} more={envs.length > 3 && (() => go('environments'))}>
            <div className="ws-grid">{envs.slice(0, 3).map((e) => <EnvCard key={e.id} e={e} current={e.id === env?.id} onOpen={() => (e.id === env?.id ? onClose() : onOpenEnv(e.id))} />)}</div>
          </Section>
        </>
      )}
      {page === 'plans' && (
        <>
          <Head eyebrow="My workspace" title="Plans" text="Checklists made from realities. Tick off steps as you go; each one keeps the dates it was planned with." />
          {plans.length ? <div className="ws-grid">{plans.map((x) => <PlanCard key={x.it.id} x={x} onOpen={() => setPlanRef({ envId: x.env.id, itemId: x.it.id })} />)}</div> : <Empty text='No plans yet. Open a reality on the map, press "Turn this into a plan" under its timeline, then pin it here.' />}
        </>
      )}
      {page === 'saved' && (
        <>
          <Head eyebrow="My workspace" title="Saved realities" text="Realities and sets you starred. Open one to see it on the map with the settings it was saved with." />
          {saved.length ? <div className="ws-grid">{saved.map((x) => <SavedCard key={x.it.id} x={x} onOpen={() => onOpenItem(x.env.id, x.it)} />)}</div> : <Empty text="Nothing saved yet. Star a reality in its details to keep it here." />}
        </>
      )}
      {page === 'environments' && (
        <>
          <Head eyebrow="My workspace" title="Environments" text="Your saved scenarios. Each one keeps its decision, inputs, what-ifs and everything saved inside it." action={<button className="primary" onClick={onNewEnv}>+ New environment</button>} />
          <div className="ws-grid">{envs.map((e) => <EnvCard key={e.id} e={e} current={e.id === env?.id} onOpen={() => (e.id === env?.id ? onClose() : onOpenEnv(e.id))} />)}</div>
        </>
      )}
    </>
  )

  return (
    <div className={phone ? 'workspace phone' : 'workspace'} role="dialog" aria-label="My workspace">
      {!phone && (
        <nav className="ws-side" aria-label="Workspace">
          <div className="ws-brand">1000 Realities</div>
          <button className="ws-back" onClick={onClose}>
            ← Back to the map
          </button>
          <div className="ws-head">My workspace</div>
          {PAGES.map(([id, label]) => (
            <button key={id} className={page === id && !open ? 'ws-item on' : 'ws-item'} aria-current={page === id ? 'page' : undefined} onClick={() => go(id)}>
              {label}
              <span>{id === 'plans' ? plans.length || '' : id === 'saved' ? saved.length || '' : id === 'environments' ? envs.length || '' : ''}</span>
            </button>
          ))}
          <div className="ws-head">Environments</div>
          {envs.map((e) => (
            <button key={e.id} className={e.id === env?.id ? 'ws-item env on-map' : 'ws-item env'} onClick={() => (e.id === env?.id ? onClose() : onOpenEnv(e.id))} title={e.id === env?.id ? 'On the map now' : 'Open on the map'}>
              <i />
              {e.name}
            </button>
          ))}
          <div className="ws-foot muted">{user?.email}</div>
        </nav>
      )}
      <main className="ws-main">
        {phone && (
          <header className="ws-phone-top">
            <button className="chip" onClick={onClose}>
              ← Back to the map
            </button>
            <div className="ws-tabs" role="tablist">
              {PAGES.map(([id, label]) => (
                <button key={id} role="tab" aria-selected={page === id && !open} className={page === id && !open ? 'on' : ''} onClick={() => go(id)}>
                  {label}
                </button>
              ))}
            </div>
          </header>
        )}
        <nav className="ws-crumbs" aria-label="Where you are">
          {crumbs.map(([label, fn], i) => (
            <span key={i}>
              {i > 0 && <span className="sep">›</span>}
              {fn && i < crumbs.length - 1 ? <button onClick={fn}>{label}</button> : <b>{label}</b>}
            </span>
          ))}
        </nav>
        {body}
      </main>
    </div>
  )
}

const Head = ({ eyebrow, title, text, action }) => (
  <div className="ws-title">
    <div>
      <span className="ws-eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p className="muted">{text}</p>
    </div>
    {action}
  </div>
)
const Section = ({ title, count, more, children }) => (
  <section className="ws-section">
    <div className="ws-section-head">
      <h2>
        {title} <span className="muted">{count || ''}</span>
      </h2>
      {more && (
        <button className="link" onClick={more}>
          See all
        </button>
      )}
    </div>
    {children}
  </section>
)
const Empty = ({ text }) => <p className="ws-empty muted">{text}</p>

const Ending = ({ ending }) => {
  const a = ARCHETYPES[ending]
  return a ? (
    <span className="ws-ending" style={{ '--c': a.color }}>
      <i /> {a.name}
    </span>
  ) : null
}

function PlanCard({ x, onOpen }) {
  const p = progress(x.it.checklist)
  return (
    <article className="ws-card plan">
      <div className="ws-card-top">
        <Ending ending={x.it.summary?.ending} />
        <span className="muted small">{x.env.name}</span>
      </div>
      <h3>{x.it.title}</h3>
      <div className="ws-progress" aria-label={`${p.done} of ${p.total} steps done`}>
        <i style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} />
      </div>
      <p className="small">
        <b>{p.done === p.total ? 'All steps done' : `${p.done} of ${p.total} done`}</b>
        {p.next && <span className="muted"> · next: {p.next.text.split(',')[0]} · due {shortDate(p.next.by)}</span>}
      </p>
      <button className="primary" onClick={onOpen}>
        Open plan
      </button>
    </article>
  )
}

function SavedCard({ x, onOpen }) {
  const s = x.it.summary ?? {}
  return (
    <article className="ws-card">
      <div className="ws-card-top">
        <Ending ending={s.ending} />
        <span className="muted small">{x.env.name}</span>
      </div>
      <h3>{x.it.title}</h3>
      {s.path?.length > 0 && <p className="small muted ws-path">{s.path.join(' › ')}</p>}
      <p className="small muted">
        {s.score != null ? `${Math.round(s.score)} / 100 for you · ` : ''}saved {when(x.it.created)}
      </p>
      <button onClick={onOpen}>Open on the map</button>
    </article>
  )
}

function EnvCard({ e, current, onOpen }) {
  const items = Array.isArray(e.saved) ? e.saved : []
  const nPlans = items.filter((x) => x.checklist).length
  return (
    <article className={current ? 'ws-card env current' : 'ws-card env'}>
      <div className="ws-card-top">
        {current ? <span className="ws-tag live">On the map</span> : <span className="ws-tag">Environment</span>}
        <span className="muted small">{e.type ? e.type.replace(/^\w/, (c) => c.toUpperCase()) : ''}</span>
      </div>
      <h3>{e.name}</h3>
      <p className="small muted">
        {plural(nPlans, 'plan')} · {plural(items.length - nPlans, 'saved reality', 'saved realities')} · updated {when(e.updated_at)}
      </p>
      <button className={current ? 'primary' : ''} onClick={onOpen}>
        {current ? 'Back to the map' : 'Open on the map'}
      </button>
    </article>
  )
}

// A text box that grows with what's written in it, so long names and steps wrap instead of being cut off.
function AutoText({ value, onChange, className, label, placeholder }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return <textarea ref={ref} rows={1} className={className} value={value} aria-label={label} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
}

const addDays = (iso, days) => {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function PlanPage({ x, onToggle, onMap, onUnpin, onRename, onSteps, onNotes }) {
  const p = progress(x.it.checklist)
  const [editing, setEditing] = useState(false)
  const steps = x.it.checklist.steps
  const edit = (id, patch) => onSteps(steps.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  const move = (i, d) => {
    const next = [...steps]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    onSteps(next)
  }
  const remove = (id) => onSteps(steps.filter((s) => s.id !== id))
  const add = () => {
    const last = steps.at(-1)
    const from = last?.by ?? new Date().toISOString().slice(0, 10)
    onSteps([...steps, { id: `u-${Date.now().toString(36)}`, cls: 'action', verb: 'Do', text: '', event: '', when: '', from, by: addDays(from, 30), done: false, mine: true }])
  }
  return (
    <>
      <div className="ws-title">
        <div className="ws-title-main">
          <span className="ws-eyebrow">Plan · {x.env.name}</span>
          <AutoText className="ws-rename" value={x.it.title} label="Plan name" onChange={onRename} />
          <p className="muted">
            <Ending ending={x.it.summary?.ending} /> · made {shortDate(x.it.checklist.made)} · {p.done} of {p.total} done
          </p>
        </div>
        <div className="ws-actions">
          <button className={editing ? 'primary' : ''} onClick={() => setEditing((e) => !e)}>
            {editing ? 'Done editing' : '✎ Edit plan'}
          </button>
          <button onClick={onMap}>See it on the map</button>
          <button className="link small" onClick={onUnpin}>
            Unpin
          </button>
        </div>
      </div>
      <div className="ws-progress big">
        <i style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} />
      </div>
      {editing ? (
        <ol className="checklist editing">
          {steps.map((s, i) => (
            <li key={s.id} className={s.done ? 'done' : ''}>
              <div className="step-edit">
                <div className="step-edit-top">
                  <input type="checkbox" checked={s.done} onChange={() => onToggle(s.id)} aria-label={`Step ${i + 1} done`} />
                  <span className="num">{i + 1}.</span>
                  <AutoText className="step-text" value={s.text} label={`Step ${i + 1}`} placeholder="What will you do?" onChange={(text) => edit(s.id, { text })} />
                </div>
                <div className="step-edit-row">
                  <label>
                    Start
                    <input type="date" value={s.from} onChange={(e) => e.target.value && edit(s.id, { from: e.target.value })} />
                  </label>
                  <label>
                    Due
                    <input type="date" value={s.by} min={s.from} onChange={(e) => e.target.value && edit(s.id, { by: e.target.value })} />
                  </label>
                  <span className="step-tools">
                    <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" title="Move up">↑</button>
                    <button onClick={() => move(i, 1)} disabled={i === steps.length - 1} aria-label="Move down" title="Move down">↓</button>
                    <button className="danger" onClick={() => remove(s.id)} aria-label="Remove step" title="Remove step">✕</button>
                  </span>
                </div>
                {s.event && <span className="if muted">From the timeline at {s.when}: {s.event}</span>}
              </div>
            </li>
          ))}
          <li>
            <button className="add-step" onClick={add}>
              + Add a step
            </button>
          </li>
        </ol>
      ) : (
        <Checklist steps={steps} onToggle={onToggle} />
      )}
      <section className="ws-notes">
        <h2>Notes</h2>
        <AutoText className="ws-notes-box" value={x.it.checklist.notes ?? ''} label="Notes" placeholder="Anything to remember: who to call, what you learned, what changed." onChange={onNotes} />
      </section>
    </>
  )
}

// The numbered checklist, shared by the reality panel and the workspace.
export function Checklist({ steps, onToggle }) {
  return (
    <ol className="checklist">
      {steps.map((s, i) => (
        <li key={s.id} className={s.done ? 'done' : ''}>
          <label>
            <input type="checkbox" checked={s.done} onChange={() => onToggle(s.id)} />
            <span className="num">{i + 1}.</span>
            <span className="body">
              <span className="do">{s.text || 'Untitled step'}</span>
              <span className="meta">
                <span className="cls" title={NODE_CLASSES[s.cls]?.text}>
                  {NODE_CLASSES[s.cls]?.mark} {s.verb}
                </span>
                <span>
                  {shortDate(s.from)} → <b>due {shortDate(s.by)}</b>
                </span>
                {s.every && <span>check in {s.every}</span>}
              </span>
              {s.event && <span className="if muted">On the timeline at {s.when}: {s.event}</span>}
            </span>
          </label>
        </li>
      ))}
    </ol>
  )
}
