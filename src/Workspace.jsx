// The workspace: the zoomed-out view of everything kept in the account, or, without one, in this browser.
// Plans you pinned, realities you saved and your environments (saved scenarios),
// with a way back into the modeling session at every level.
// Data lives in each environment's row; App.jsx owns the environment on the map.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ARCHETYPES, NODE_CLASSES, DEFAULT_NAMES } from './engine.js'
import { listWorkspace, updateEnvironment } from './cloud.js'
import { progress, shortDate, PLAN_TYPES, plansOf, attention, health, HEALTH, dueState, daysAgo, toCalendar } from './checklist.js'
import { HERE } from './native.js'
import { withKeys } from './saved.js'

const PAGES = [
  ['overview', 'Overview'],
  ['plans', 'Plans'],
  ['saved', 'Saved realities'],
  ['environments', 'Environments'],
]
const when = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const plural = (n, w, many = `${w}s`) => `${n} ${n === 1 ? w : many}`

export default function Workspace({ phone, env, liveSaved, user, start, onClose, onOpenEnv, onOpenEnvPage, onOpenItem, onUpdateItem, onSetSaved, onRenameEnv, onDuplicateEnv, onDeleteEnv, onNewEnv, onSignOut, onSignIn }) {
  const local = !user
  // An environment opens on its own page; without an account, the one environment is the map.
  const openEnvCard = (e) => (local ? onClose() : onOpenEnvPage(e.id))
  const [rows, setRows] = useState(null)
  const [failed, setFailed] = useState(false)
  const [page, setPage] = useState(start?.page ?? 'overview')
  const [planRef, setPlanRef] = useState(start?.plan ?? null) // { envId, itemId, type } of the plan open in the workspace
  const load = () =>
    listWorkspace()
      .then((rs) => setRows(rs.map((r) => ({ ...r, saved: withKeys(r.saved) }))))
      .catch(() => setFailed(true))
  useEffect(() => {
    if (!local) load()
  }, [])
  // The last thing deleted, which can be put back for a few seconds. Environments are only
  // deleted from the account once that time is up (or the workspace closes).
  const [undo, setUndo] = useState(null) // { text, restore, commit }
  const undoRef = useRef(null)
  const finish = () => {
    undoRef.current?.commit?.()
    undoRef.current = null
  }
  const offerUndo = (u) => {
    finish()
    undoRef.current = u
    setUndo(u)
  }
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => {
      finish()
      setUndo(null)
    }, 8000)
    return () => clearTimeout(t)
  }, [undo])
  useEffect(() => () => finish(), [])
  const doUndo = () => {
    undoRef.current?.restore()
    undoRef.current = null
    setUndo(null)
  }
  // The environment on the map is fresher than the account copy, so its items come from the map.
  const envs = useMemo(
    () => (local ? [{ ...env, saved: liveSaved, updated_at: Date.now() }] : (rows ?? []).map((r) => (r.id === env?.id ? { ...r, saved: liveSaved } : r))),
    [local, rows, env?.id, env?.name, liveSaved]
  )
  const all = envs.flatMap((e) => (Array.isArray(e.saved) ? e.saved : []).map((it) => ({ it, env: e, live: env?.id })))
  // One entry per plan: an item can hold a Pursuit plan and a Defense plan.
  const plans = all.flatMap((x) => plansOf(x.it).map((pl) => ({ ...x, ...pl }))).sort((a, b) => b.it.updated - a.it.updated)
  const saved = all.filter((x) => !plansOf(x.it).length).sort((a, b) => b.it.updated - a.it.updated)
  const open = planRef && plans.find((x) => x.env.id === planRef.envId && x.it.id === planRef.itemId && x.type === planRef.type)
  const openPlan = (x) => setPlanRef({ envId: x.env.id, itemId: x.it.id, type: x.type })
  // Everything that needs you now, across every plan.
  const alerts = plans.flatMap((x) => attention(x.plan).map((a) => ({ ...a, x })))

  // Change what an environment keeps. The one on the map saves itself; others are saved straight to the account.
  const setSaved = (envId, fn) => {
    if (envId === env?.id) return onSetSaved(fn)
    const row = rows.find((r) => r.id === envId)
    const next = fn(row.saved)
    setRows((rs) => rs.map((r) => (r.id === envId ? { ...r, saved: next } : r)))
    updateEnvironment(envId, { saved: next }).catch(() => setFailed(true))
  }
  const update = (envId, itemId, patch) => {
    if (envId === env?.id) return onUpdateItem(itemId, patch)
    setSaved(envId, (list) => list.map((x) => (x.id === itemId ? { ...x, ...patch, updated: Date.now() } : x)))
  }
  const removeItem = (x) => {
    const i = (envs.find((e) => e.id === x.env.id)?.saved ?? []).findIndex((y) => y.id === x.it.id)
    setSaved(x.env.id, (list) => list.filter((y) => y.id !== x.it.id))
    offerUndo({ text: `Deleted “${x.it.title}”`, restore: () => setSaved(x.env.id, (list) => [...list.slice(0, i), x.it, ...list.slice(i)]) })
  }
  const moveItem = (x, toId) => {
    setSaved(x.env.id, (list) => list.filter((y) => y.id !== x.it.id))
    setSaved(toId, (list) => [{ ...x.it, updated: Date.now() }, ...list])
  }
  // A plan comes off its reality; the reality stays saved.
  const removePlan = (x) => {
    const before = x.plan
    update(x.env.id, x.it.id, { [x.field]: null, pinned: plansOf(x.it).length > 1 })
    setPlanRef(null)
    offerUndo({ text: `Deleted the ${PLAN_TYPES[x.type].name.toLowerCase()} for “${x.it.title}”`, restore: () => update(x.env.id, x.it.id, { [x.field]: before, pinned: true }) })
  }
  const renameEnv = (e, name) => {
    if (!name.trim() || name.trim() === e.name) return
    setRows((rs) => rs && rs.map((r) => (r.id === e.id ? { ...r, name: name.trim().slice(0, 120) } : r)))
    onRenameEnv(e.id, name).catch(() => setFailed(true))
  }
  const [busy, setBusy] = useState(null) // the environment being copied
  const duplicateEnv = (e) => {
    setBusy(e.id)
    onDuplicateEnv(e.id)
      .then(load)
      .catch(() => setFailed(true))
      .finally(() => setBusy(null))
  }
  const deleteEnv = (e) => {
    const i = rows.findIndex((r) => r.id === e.id)
    const row = rows[i]
    setRows((rs) => rs.filter((r) => r.id !== e.id))
    offerUndo({
      text: `Deleted “${e.name}”`,
      restore: () => setRows((rs) => [...rs.slice(0, i), row, ...rs.slice(i)]),
      commit: () => onDeleteEnv(e.id).catch(() => setFailed(true)),
    })
  }
  // Without an account there is one environment, the map itself: it can be renamed, not copied or deleted.
  const envActions = (e) => local ? { onRename: (n) => renameEnv(e, n) } : ({ onRename: (n) => renameEnv(e, n), onDuplicate: () => duplicateEnv(e), onDelete: () => deleteEnv(e), copying: busy === e.id })
  const savedActions = (x) => ({ others: envs.filter((e) => e.id !== x.env.id), onRename: (title) => title.trim() && update(x.env.id, x.it.id, { title: title.trim() }), onNote: (note) => update(x.env.id, x.it.id, { note }), onMove: (id) => moveItem(x, id), onDelete: () => removeItem(x) })
  const planActions = (x) => ({ onRename: (title) => title.trim() && update(x.env.id, x.it.id, { title: title.trim() }), onDelete: () => removePlan(x) })
  const setPlan = (x, fn) => update(x.env.id, x.it.id, { [x.field]: fn(x.plan) })
  const toggleStep = (x, stepId) =>
    setPlan(x, (pl) => ({ ...pl, steps: pl.steps.map((s) => (s.id === stepId ? { ...s, done: !s.done, doneAt: s.done ? null : Date.now() } : s)) }))
  const go = (p) => {
    setPage(p)
    setPlanRef(null)
  }

  const crumbs = [['My workspace', () => go('overview')]]
  if (page !== 'overview') crumbs.push([PAGES.find((p) => p[0] === page)[1], () => go(page)])
  if (open) crumbs.push([open.it.title, null])

  const body = failed ? (
    <p className="ws-note">Couldn't load your workspace. Check your connection and try again.</p>
  ) : !rows && !local ? (
    <p className="ws-note">Loading your workspace…</p>
  ) : open ? (
    <PlanPage
      x={open}
      phone={phone}
      onToggle={(id) => toggleStep(open, id)}
      onPlan={(fn) => setPlan(open, fn)}
      onMap={() => onOpenItem(open.env.id, open.it)}
      onDelete={() => removePlan(open)}
      onRename={(title) => update(open.env.id, open.it.id, { title })}
    />
  ) : (
    <>
      {page === 'overview' && (
        <>
          <Head eyebrow="My workspace" title="Overview" text={`Everything you keep ${local ? HERE : 'in your account'}. Act on a plan, revisit a reality you saved, or go back to modeling.`} />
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
          {alerts.length > 0 && (
            <Section title="Needs your attention" count={alerts.length}>
              <ul className="ws-alerts">
                {alerts.slice(0, 8).map((a, i) => (
                  <li key={i} className={`ws-alert ${a.kind}`}>
                    <span className="ws-alert-kind">{a.kind === 'overdue' ? 'Overdue' : a.kind === 'sign' ? 'Warning sign seen' : 'Check-in due'}</span>
                    <span className="ws-alert-text">{a.kind === 'sign' ? `Do now: ${a.text}` : a.kind === 'overdue' ? `${a.text} (was due ${shortDate(a.step.by)})` : a.text}</span>
                    <span className="muted small">
                      {PLAN_TYPES[a.x.type].icon} {a.x.it.title}
                    </span>
                    <button onClick={() => openPlan(a.x)}>Open plan</button>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section title="Plans in progress" count={plans.length} more={plans.length > 3 && (() => go('plans'))}>
            {plans.length ? <div className="ws-grid">{plans.slice(0, 3).map((x) => <PlanCard key={x.it.id + x.type} x={x} onOpen={() => openPlan(x)} {...planActions(x)} />)}</div> : <Empty text='No plans yet. Open a reality on the map, pick a Pursuit or Defense plan under its timeline, then pin it here.' />}
          </Section>
          <Section title="Saved realities" count={saved.length} more={saved.length > 3 && (() => go('saved'))}>
            {saved.length ? <div className="ws-grid">{saved.slice(0, 3).map((x) => <SavedCard key={x.it.id} x={x} onOpen={() => onOpenItem(x.env.id, x.it)} {...savedActions(x)} />)}</div> : <Empty text="Nothing saved yet. Star a reality in its details to keep it here." />}
          </Section>
          <Section title="Environments" count={envs.length} more={envs.length > 3 && (() => go('environments'))}>
            <div className="ws-grid">{envs.slice(0, 3).map((e) => <EnvCard key={e.id} e={e} current={e.id === env?.id} onOpen={() => openEnvCard(e)} {...envActions(e)} />)}</div>
          </Section>
        </>
      )}
      {page === 'plans' && (
        <>
          <Head eyebrow="My workspace" title="Plans" text="Pursuit plans make a reality happen; Defense plans keep one from happening. Track each one with its steps, check-ins and warning signs." />
          {Object.entries(PLAN_TYPES).map(([t, pt]) => {
            const list = plans.filter((x) => x.type === t)
            return (
              <Section key={t} title={`${pt.icon} ${pt.name}s`} count={list.length}>
                {list.length ? <div className="ws-grid">{list.map((x) => <PlanCard key={x.it.id + x.type} x={x} onOpen={() => openPlan(x)} {...planActions(x)} />)}</div> : <Empty text={t === 'pursue' ? 'No Pursuit plans yet. Open a reality you want, and pick "Pursuit plan" under its timeline.' : 'No Defense plans yet. Open a reality you want to avoid, and pick "Defense plan" under its timeline.'} />}
              </Section>
            )
          })}
        </>
      )}
      {page === 'saved' && (
        <>
          <Head eyebrow="My workspace" title="Saved realities" text="Realities and sets you starred. Open one to see it on the map with the settings it was saved with." />
          {saved.length ? <div className="ws-grid">{saved.map((x) => <SavedCard key={x.it.id} x={x} onOpen={() => onOpenItem(x.env.id, x.it)} {...savedActions(x)} />)}</div> : <Empty text="Nothing saved yet. Star a reality in its details to keep it here." />}
        </>
      )}
      {page === 'environments' && (
        <>
          <Head eyebrow="My workspace" title="Environments" text="Your saved scenarios. Each one keeps its decision, inputs, what-ifs and everything saved inside it." action={!local ? <button className="primary" onClick={onNewEnv}>+ New environment</button> : onSignIn && <button className="primary" onClick={onSignIn}>Sign up to keep more than one</button>} />
          <div className="ws-grid">{envs.map((e) => <EnvCard key={e.id} e={e} current={e.id === env?.id} onOpen={() => openEnvCard(e)} {...envActions(e)} />)}</div>
        </>
      )}
    </>
  )

  return (
    <div className={phone ? 'workspace phone' : 'workspace'} role="dialog" aria-label="My workspace">
      {!phone && (
        <nav className="ws-side" aria-label="Workspace">
          <div className="ws-brand"><span className="brand">1000 Realities</span></div>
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
            <button key={e.id} className={e.id === env?.id ? 'ws-item env on-map' : 'ws-item env'} onClick={() => openEnvCard(e)} title="Open this environment">
              <i />
              {e.name}
            </button>
          ))}
          <div className="ws-foot muted">
            {local ? <LocalNote onSignIn={onSignIn} /> : user.email}
            {!local && onSignOut && <SignOut onSignOut={onSignOut} />}
          </div>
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
        {undo && (
          <div className="ws-undo" role="status">
            <span>{undo.text}</span>
            <button onClick={doUndo}>Undo</button>
          </div>
        )}
        {phone && local && (
          <div className="ws-foot phone muted">
            <LocalNote onSignIn={onSignIn} />
          </div>
        )}
        {phone && !local && onSignOut && (
          <div className="ws-foot phone muted">
            Signed in as {user?.email}
            <SignOut onSignOut={onSignOut} />
          </div>
        )}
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

// An ending, named the way its own environment names it.
const Ending = ({ ending, name }) => {
  const a = ARCHETYPES[ending]
  return a ? (
    <span className="ws-ending" style={{ '--c': a.color }}>
      <i /> {name ?? a.name}
    </span>
  ) : null
}
const endingName = (x) => x.it.summary?.endingName ?? x.env.outcomes?.[x.it.summary?.ending]?.name ?? (x.env.id === x.live ? undefined : DEFAULT_NAMES[x.it.summary?.ending])

function PlanCard({ x, onOpen, onRename, onDelete }) {
  const [mode, setMode] = useState(null) // 'rename' | 'delete'
  const p = progress(x.plan)
  const h = health(x.plan)
  const late = x.plan.steps.filter((st) => dueState(st) === 'overdue').length
  const seen = (x.plan.signs ?? []).filter((g) => g.seen && !g.handled).length
  return (
    <article className={`ws-card plan ${x.type}`}>
      <div className="ws-card-top">
        <span className={`ws-type ${x.type}`}>
          {PLAN_TYPES[x.type].icon} {PLAN_TYPES[x.type].short}
        </span>
        {h ? <Health mood={h} /> : <span className="muted small">{x.env.name}</span>}
        <CardMenu label={`Actions for ${x.it.title}`} items={[['Rename', () => setMode('rename')], ['Delete plan', () => setMode('delete'), true]]} />
      </div>
      {mode === 'rename' ? <InlineName value={x.it.title} label="Plan name" onDone={(v) => { onRename(v); setMode(null) }} /> : <h3>{x.it.title}</h3>}
      {mode === 'delete' && <ConfirmDelete text="Delete this plan? The reality stays saved." onYes={onDelete} onNo={() => setMode(null)} />}
      <Ending ending={x.it.summary?.ending} name={endingName(x)} />
      <div className="ws-progress" aria-label={`${p.done} of ${p.total} steps done`}>
        <i style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} />
      </div>
      <p className="small">
        <b>{p.done === p.total ? 'All steps done' : `${p.done} of ${p.total} done`}</b>
        {late > 0 && <span className="ws-late"> · {late} overdue</span>}
        {seen > 0 && <span className="ws-late"> · {seen} warning sign{seen === 1 ? '' : 's'} seen</span>}
        {p.next && <span className="muted"> · next: {p.next.text.split(',')[0]} · due {shortDate(p.next.by)}</span>}
      </p>
      <button className="primary" onClick={onOpen}>
        Open plan
      </button>
    </article>
  )
}

const Health = ({ mood }) => (
  <span className="ws-health" style={{ '--c': HEALTH[mood].color }}>
    <i /> {HEALTH[mood].name}
  </span>
)

function SavedCard({ x, onOpen, others, onRename, onNote, onMove, onDelete }) {
  const s = x.it.summary ?? {}
  const [mode, setMode] = useState(null) // 'rename' | 'note' | 'move' | 'delete'
  return (
    <article className="ws-card">
      <div className="ws-card-top">
        <Ending ending={s.ending} name={endingName(x)} />
        <span className="muted small">{x.env.name}</span>
        <CardMenu
          label={`Actions for ${x.it.title}`}
          items={[
            ['Rename', () => setMode('rename')],
            [x.it.note ? 'Edit note' : 'Add a note', () => setMode('note')],
            ...(others.length ? [['Move to another environment', () => setMode('move')]] : []),
            ['Delete', () => setMode('delete'), true],
          ]}
        />
      </div>
      {mode === 'rename' ? <InlineName value={x.it.title} label="Name of this saved reality" onDone={(v) => { onRename(v); setMode(null) }} /> : <h3>{x.it.title}</h3>}
      {mode === 'note' ? (
        <div className="ws-note-edit">
          <AutoText className="step-text" value={x.it.note ?? ''} label="Note" placeholder="Why you saved it, what to watch, what to try next" onChange={onNote} />
          <button className="link small" onClick={() => setMode(null)}>Done</button>
        </div>
      ) : (
        x.it.note && <p className="small ws-note-text">{x.it.note}</p>
      )}
      {mode === 'move' && (
        <div className="ws-move">
          <select className="text" autoFocus aria-label="Move to" defaultValue="" onChange={(e) => e.target.value && onMove(e.target.value)}>
            <option value="">Move to…</option>
            {others.map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
          <button className="link small" onClick={() => setMode(null)}>Cancel</button>
        </div>
      )}
      {mode === 'delete' && <ConfirmDelete text="Delete this saved reality?" onYes={onDelete} onNo={() => setMode(null)} />}
      {s.path?.length > 0 && <p className="small muted ws-path">{s.path.join(' › ')}</p>}
      <p className="small muted">
        {s.score != null ? `${Math.round(s.score)} / 100 for you · ` : ''}saved {when(x.it.created)}
      </p>
      <button onClick={onOpen}>Open on the map</button>
    </article>
  )
}

function EnvCard({ e, current, onOpen, onRename, onDuplicate, onDelete, copying }) {
  const items = Array.isArray(e.saved) ? e.saved : []
  const nPlans = items.reduce((a, x) => a + plansOf(x).length, 0)
  const [mode, setMode] = useState(null) // 'rename' | 'delete'
  return (
    <article className={current ? 'ws-card env current' : 'ws-card env'}>
      <div className="ws-card-top">
        {current ? <span className="ws-tag live">On the map</span> : <span className="ws-tag">Environment</span>}
        <span className="muted small">{e.type ? e.type.replace(/^\w/, (c) => c.toUpperCase()) : ''}</span>
        <CardMenu label={`Actions for ${e.name}`} items={[['Rename', () => setMode('rename')], ...(onDuplicate ? [[copying ? 'Copying…' : 'Duplicate', onDuplicate], ['Delete', () => setMode('delete'), true]] : [])]} />
      </div>
      <button className="ws-thumb" onClick={onOpen} aria-label={`Open ${e.name}`}>
        {e.thumb ? <img src={e.thumb} alt="" /> : <span className="muted small">Open it once to see its map here</span>}
      </button>
      {mode === 'rename' ? <InlineName value={e.name} label="Environment name" onDone={(v) => { onRename(v); setMode(null) }} /> : <h3 className="ws-open-title" onClick={onOpen}>{e.name}</h3>}
      {mode === 'delete' && (
        <ConfirmDelete
          text={`Delete this environment and the ${plural(items.length, 'thing', 'things')} saved in it?${current ? ' The map stays open, but is no longer saved to your account.' : ''}`}
          onYes={onDelete}
          onNo={() => setMode(null)}
        />
      )}
      <p className="small muted">
        {plural(nPlans, 'plan')} · {plural(items.filter((x) => !plansOf(x).length).length, 'saved reality', 'saved realities')} · updated {when(e.updated_at)}
      </p>
      <button className="primary" onClick={onOpen}>
        Open
      </button>
    </article>
  )
}

// The "⋯" menu on a card.
function CardMenu({ label, items }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const away = (ev) => !ref.current?.contains(ev.target) && setOpen(false)
    const esc = (ev) => ev.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div className="ws-menu" ref={ref}>
      <button className="ws-menu-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>⋯</button>
      {open && (
        <div className="ws-menu-list" role="menu">
          {items.map(([text, fn, danger]) => (
            <button key={text} role="menuitem" className={danger ? 'danger' : ''} onClick={() => { setOpen(false); fn() }}>
              {text}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// Rename in place: Enter or leaving the box keeps it, Escape puts it back.
export function InlineName({ value, label, onDone }) {
  const [v, setV] = useState(value)
  const keep = useRef(true)
  return (
    <textarea
      className="ws-inline-name"
      autoFocus
      rows={2}
      maxLength={120}
      aria-label={label}
      value={v}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setV(e.target.value.replace(/\n/g, ''))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.target.blur() }
        if (e.key === 'Escape') { keep.current = false; e.target.blur() }
      }}
      onBlur={() => onDone(keep.current && v.trim() ? v : value)}
    />
  )
}

export function ConfirmDelete({ text, onYes, onNo }) {
  return (
    <div className="ws-confirm" role="alertdialog" aria-label={text}>
      <p>{text}</p>
      <button className="danger" onClick={onYes}>Delete</button>
      <button onClick={onNo}>Cancel</button>
    </div>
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

function PlanPage({ x, phone, onToggle, onPlan, onMap, onDelete, onRename }) {
  const [deleting, setDeleting] = useState(false)
  const plan = x.plan
  const pt = PLAN_TYPES[x.type]
  const p = progress(plan)
  const h = health(plan)
  const [editing, setEditing] = useState(false)
  const steps = plan.steps
  const onSteps = (next) => onPlan((pl) => ({ ...pl, steps: next, edited: true }))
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
    onSteps([...steps, { id: `u-${Date.now().toString(36)}`, cls: 'action', verb: x.type === 'defend' ? 'Prevent' : 'Do', text: '', event: '', when: '', from, by: addDays(from, 30), done: false, mine: true }])
  }
  const doing = (id) => onSteps(steps.map((s) => (s.id === id ? { ...s, doing: !s.doing } : s)))
  const sign = (id, patch) => onPlan((pl) => ({ ...pl, signs: pl.signs.map((g) => (g.id === id ? { ...g, ...patch } : g)) }))
  const addSign = () => onPlan((pl) => ({ ...pl, signs: [...(pl.signs ?? []), { id: `sg-u${Date.now().toString(36)}`, text: '', response: '', event: '', seen: null, mine: true }] }))
  const removeSign = (id) => onPlan((pl) => ({ ...pl, signs: pl.signs.filter((g) => g.id !== id) }))
  const checkIn = (c) => onPlan((pl) => ({ ...pl, checkins: [...(pl.checkins ?? []), { ...c, at: Date.now() }] }))
  const next = p.next
  // The next action already says when it's overdue.
  const alerts = attention(plan).filter((a) => !(a.kind === 'overdue' && a.step.id === next?.id))
  const calendar = () => {
    const blob = new Blob([toCalendar(x.it.title, plan)], { type: 'text/calendar' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${x.it.title.replace(/[^\w\s-]/g, '').trim().slice(0, 40) || 'plan'}.ics`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <div className="ws-plan">
      <div className="ws-title">
        <div className="ws-title-main">
          <span className={`ws-eyebrow ${x.type}`}>
            {pt.icon} {pt.name} · {x.env.name}
          </span>
          <AutoText className="ws-rename" value={x.it.title} label="Plan name" onChange={onRename} />
          <p className="muted">
            {x.type === 'defend' ? 'Keeping this from happening: ' : 'Making this happen: '}
            <Ending ending={x.it.summary?.ending} name={endingName(x)} /> · made {shortDate(plan.made)} · {p.done} of {p.total} done
            {h && (
              <>
                {' · '}
                <Health mood={h} />
              </>
            )}
          </p>
        </div>
        <div className="ws-actions">
          <button className={editing ? 'primary' : ''} onClick={() => setEditing((e) => !e)}>
            {editing ? 'Done editing' : '✎ Edit plan'}
          </button>
          <button onClick={calendar} title="Download the due dates for Apple Calendar, Google Calendar or Outlook">
            📅 Add to calendar
          </button>
          <button onClick={onMap}>See it on the map</button>
          <button className="link small danger" onClick={() => setDeleting(true)}>
            Delete plan
          </button>
        </div>
      </div>
      {deleting && <ConfirmDelete text="Delete this plan, its steps and check-ins? The reality stays saved." onYes={onDelete} onNo={() => setDeleting(false)} />}
      <div className="ws-progress big">
        <i style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} />
      </div>

      <div className="ws-track">
        <section className="ws-next">
          <span className="ws-eyebrow">Next action</span>
          {next ? (
            <>
              <p className="ws-next-text">{next.text || 'Untitled step'}</p>
              <p className="small muted">
                Due {shortDate(next.by)}
                {dueState(next) === 'overdue' && <span className="ws-late"> · overdue</span>}
                {dueState(next) === 'soon' && <span className="ws-soon"> · due this week</span>}
                {next.doing && ' · in progress'}
              </p>
              <div className="ws-next-actions">
                <button className="primary" onClick={() => onToggle(next.id)}>
                  ✓ Mark done
                </button>
                {!next.doing && <button onClick={() => doing(next.id)}>Start it</button>}
              </div>
            </>
          ) : (
            <p className="ws-next-text">Every step is done. Check in to record how it turned out.</p>
          )}
          {alerts.length > 0 && (
            <ul className="ws-alerts compact">
              {alerts.map((a, i) => (
                <li key={i} className={`ws-alert ${a.kind}`}>
                  <span className="ws-alert-kind">{a.kind === 'overdue' ? 'Overdue' : a.kind === 'sign' ? 'Warning sign seen' : 'Check-in due'}</span>
                  <span className="ws-alert-text">{a.kind === 'sign' ? `Do now: ${a.text}` : a.text}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <CheckIn plan={plan} onCheckIn={checkIn} />
      </div>

      <h2 className="ws-h2">Steps</h2>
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
        <Checklist steps={steps} onToggle={onToggle} onDoing={doing} />
      )}

      {(x.type === 'defend' || plan.signs?.length > 0) && (
        <section className="ws-signs">
          <h2 className="ws-h2">Warning signs</h2>
          <p className="muted small">Watch for these. When one shows up, mark it seen: its response goes to the top of this plan until you've handled it.</p>
          <ul>
            {(plan.signs ?? []).map((g) => (
              <li key={g.id} className={g.seen && !g.handled ? 'seen' : g.handled ? 'handled' : ''}>
                {editing ? (
                  <div className="sign-edit">
                    <label>
                      If
                      <AutoText className="step-text" value={g.text} label="Warning sign" placeholder="What would you notice?" onChange={(text) => sign(g.id, { text })} />
                    </label>
                    <label>
                      Then
                      <AutoText className="step-text" value={g.response} label="Response" placeholder="What will you do?" onChange={(response) => sign(g.id, { response })} />
                    </label>
                    <button className="link small danger" onClick={() => removeSign(g.id)}>
                      Remove
                    </button>
                  </div>
                ) : (
                  <>
                    <p>
                      <b>If:</b> {g.text || 'Untitled sign'}
                    </p>
                    <p>
                      <b>Then:</b> {g.response}
                    </p>
                    <div className="sign-actions">
                      {!g.seen && <button onClick={() => sign(g.id, { seen: Date.now(), handled: null })}>👁 I've seen this</button>}
                      {g.seen && !g.handled && (
                        <>
                          <span className="ws-late small">Seen {shortDate(new Date(g.seen).toISOString().slice(0, 10))}</span>
                          <button className="primary" onClick={() => sign(g.id, { handled: Date.now() })}>
                            ✓ Handled
                          </button>
                        </>
                      )}
                      {g.handled && (
                        <>
                          <span className="small muted">Handled {shortDate(new Date(g.handled).toISOString().slice(0, 10))}</span>
                          <button className="link small" onClick={() => sign(g.id, { seen: null, handled: null })}>
                            Watch again
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
          {editing && (
            <button className="add-step" onClick={addSign}>
              + Add a warning sign
            </button>
          )}
        </section>
      )}

      {plan.checkins?.length > 0 && (
        <section className="ws-log">
          <h2 className="ws-h2">Check-ins</h2>
          <ol>
            {[...plan.checkins].reverse().map((c) => (
              <li key={c.at}>
                <Health mood={c.mood} />
                <span className="muted small">{new Date(c.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                {c.note && <p>{c.note}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="ws-notes">
        <h2>Notes</h2>
        <AutoText className="ws-notes-box" value={plan.notes ?? ''} label="Notes" placeholder="Anything to remember: who to call, what you learned, what changed." onChange={(notes) => onPlan((pl) => ({ ...pl, notes }))} />
      </section>
    </div>
  )
}

// A quick check-in: how it's going and one line on why. The latest one sets the plan's health.
function CheckIn({ plan, onCheckIn }) {
  const [mood, setMood] = useState(null)
  const [note, setNote] = useState('')
  const last = plan.checkins?.at(-1)
  return (
    <section className="ws-checkin">
      <span className="ws-eyebrow">Check in</span>
      <p className="small muted">{last ? `Last check-in ${daysAgo(last.at) === 0 ? 'today' : `${daysAgo(last.at)} days ago`}.` : 'No check-ins yet.'} How is it going?</p>
      <div className="ws-moods" role="group" aria-label="How it's going">
        {Object.entries(HEALTH).map(([k, v]) => (
          <button key={k} className={mood === k ? 'on' : ''} style={{ '--c': v.color }} onClick={() => setMood(k)} aria-pressed={mood === k}>
            {v.name}
          </button>
        ))}
      </div>
      {mood && (
        <>
          <AutoText className="step-text" value={note} label="Check-in note" placeholder="One line: what happened, what changes" onChange={setNote} />
          <button
            className="primary"
            onClick={() => {
              onCheckIn({ mood, note: note.trim() })
              setMood(null)
              setNote('')
            }}
          >
            Save check-in
          </button>
        </>
      )}
    </section>
  )
}

// The numbered checklist, shared by the reality panel and the workspace.
export function Checklist({ steps, onToggle, onDoing }) {
  return (
    <ol className="checklist">
      {steps.map((s, i) => (
        <li key={s.id} className={s.done ? 'done' : s.doing ? 'doing' : ''}>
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
                {dueState(s) === 'overdue' && <span className="ws-late">overdue</span>}
                {dueState(s) === 'soon' && <span className="ws-soon">due this week</span>}
                {s.doing && !s.done && <span className="ws-doing">in progress</span>}
              </span>
              {s.event && <span className="if muted">On the timeline at {s.when}: {s.event}</span>}
            </span>
          </label>
          {onDoing && !s.done && (
            <button className="step-doing" onClick={() => onDoing(s.id)} aria-pressed={Boolean(s.doing)}>
              {s.doing ? 'Pause' : 'Start'}
            </button>
          )}
        </li>
      ))}
    </ol>
  )
}

// Without an account: where the work is, and the way to keep it.
function LocalNote({ onSignIn }) {
  return (
    <>
      Saved {HERE} only
      {onSignIn && (
        <div className="ws-signout">
          <button onClick={onSignIn}>Sign up or log in</button>
        </div>
      )}
    </>
  )
}

// Signing out clears this device. If the map on it isn't safely in the account, say so first.
function SignOut({ onSignOut }) {
  const [ask, setAsk] = useState(false)
  if (ask)
    return (
      <div className="ws-signout ask">
        <p>The map you have open isn't saved to your account. Signing out removes it from this device.</p>
        <button className="danger" onClick={() => onSignOut(true)}>Sign out anyway</button>
        <button onClick={() => setAsk(false)}>Stay signed in</button>
      </div>
    )
  return (
    <div className="ws-signout">
      <button onClick={async () => { if ((await onSignOut()) === 'unsaved') setAsk(true) }}>Sign out</button>
    </div>
  )
}
