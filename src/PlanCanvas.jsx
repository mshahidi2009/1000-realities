import { HERE } from './native.js'
import { useEffect, useMemo, useState } from 'react'
import { ARCHETYPES, GOOD_SCORE, horizonLabel } from './engine.js'
import { analyzePath, leverEffects, testLevers } from './plan.js'

const pct = (p) => (p >= 0.995 ? '100%' : p < 0.0005 ? '0%' : p >= 0.1 ? `${(p * 100).toFixed(0)}%` : p >= 0.001 ? `${(p * 100).toFixed(1)}%` : `${(p * 100).toFixed(2)}%`)
const pts = (d) => `${d >= 0 ? '+' : '−'}${Math.abs(Math.round(d * 100))} pts`
const WHO = { choice: 'Your choice', outside: 'Outside shock', luck: 'How it played out' }

// Signed changes a step made, the ones big enough to mention.
function changes(c, metric) {
  const out = []
  if (Math.abs(c.wealth - 1) >= 0.05) out.push([`${metric} ×${c.wealth.toFixed(2)}`, c.wealth >= 1])
  if (Math.abs(c.fulfil) >= 3) out.push([`Fulfilment ${c.fulfil > 0 ? '+' : '−'}${Math.abs(Math.round(c.fulfil))}`, c.fulfil > 0])
  if (Math.abs(c.stress) >= 3) out.push([`Stress ${c.stress > 0 ? '+' : '−'}${Math.abs(Math.round(c.stress))}`, c.stress < 0])
  if (Math.abs(c.energy) >= 3) out.push([`Energy ${c.energy > 0 ? '+' : '−'}${Math.abs(Math.round(c.energy))}`, c.energy > 0])
  if (Math.abs(c.runway) >= 2) out.push([`Runway ${c.runway > 0 ? '+' : '−'}${Math.abs(Math.round(c.runway))} mo`, c.runway > 0])
  return out
}

// The plan canvas: the decision path to an outcome, and the plan you build on it.
export default function PlanCanvas({ tree, seed, goal, goalOptions, onGoal, plan, onPlan, saved, onToggleSave, words, values, levFor, metric, onClose, onShowOnMap, notice, onUndoNotice }) {
  const a = useMemo(() => analyzePath(tree, seed, goal), [tree, seed, goal])
  const arch = a ? ARCHETYPES[a.ending] : null
  const direction = a?.steps[0]?.who === 'choice' ? tree.nodes[a.steps[0].id].direction : undefined
  // Lever effects take a moment: work them out after the path is on screen.
  const [levers, setLevers] = useState(null)
  useEffect(() => {
    setLevers(null)
    if (!a) return
    const id = setTimeout(() => setLevers(leverEffects({ tree, seed, ending: a.ending, words, values, levFor, direction })), 30)
    return () => clearTimeout(id)
  }, [a, tree, seed, words, values, levFor, direction])
  const [test, setTest] = useState(null)
  useEffect(() => setTest(null), [a, plan.levers])

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest('input, textarea, select')) return
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  if (!a) {
    return (
      <div className="plan-canvas">
        <header className="plan-top">
          <button className="chip" onClick={onClose}>← Back to the map</button>
        </header>
        <p className="plan-missing">This reality isn't on the map any more. Its settings may have changed: open it again from Saved to put them back.</p>
      </div>
    )
  }

  const step = (id) => plan.steps[id] ?? {}
  const setStep = (id, patch) => onPlan((p) => ({ ...p, steps: { ...p.steps, [id]: { ...p.steps[id], ...patch } } }))
  const setRisk = (key, text) => onPlan((p) => ({ ...p, risks: { ...p.risks, [key]: text } }))
  const toggleLever = (l) =>
    onPlan((p) => {
      const lv = { ...p.levers }
      if (lv[l.key] != null) delete lv[l.key]
      else lv[l.key] = l.to
      return { ...p, levers: lv }
    })
  const addCheckpoint = () => onPlan((p) => ({ ...p, checkpoints: [...p.checkpoints, { id: `c${Date.now().toString(36)}`, step: a.steps[0]?.id ?? '', check: '', fallback: '' }] }))
  const setCheckpoint = (id, patch) => onPlan((p) => ({ ...p, checkpoints: p.checkpoints.map((c) => (c.id === id ? { ...c, ...patch } : c)) }))
  const dropCheckpoint = (id) => onPlan((p) => ({ ...p, checkpoints: p.checkpoints.filter((c) => c.id !== id) }))
  const chosen = Object.keys(plan.levers ?? {})
  const risks = [
    ...a.exits.map((e) => ({ key: `exit:${e.step}:${e.id}`, when: e.when, title: `${e.label} instead of ${e.instead.charAt(0).toLowerCase()}${e.instead.slice(1)}`, why: `${pct(e.chance)} likely at this turn; it cuts the odds of ${arch.name} to ${pct(e.odds)}.` })),
    ...a.shocks.map((s) => ({ key: `shock:${s.step}`, when: s.when, title: s.label, why: `An outside shock on this path. ${s.text}` })),
    ...a.traps.map((t) => ({ key: `trap:${t.step}:${t.label}`, when: t.when, title: t.label, why: t.text })),
  ]
  const label = (k) => words.vars.find((v) => v.key === k)?.label ?? k

  const copyText = () => {
    const L = [`Plan: ${a.goal.title}`, `Aim: a ${arch.name} ending at ${horizonLabel(a.horizon)}. Odds from now: ${pct(a.start)}.`, '']
    for (const s of a.steps) {
      const p = step(s.id)
      L.push(`${s.when}: ${s.label}${a.hinge?.id === s.id ? ' (where it gets decided)' : ''}`)
      if (p.action) L.push(`  Action: ${p.action}${p.by ? ` (by ${p.by})` : ''}`)
    }
    if (plan.checkpoints.length) {
      L.push('', 'Checkpoints:')
      for (const c of plan.checkpoints) L.push(`  At ${a.steps.find((s) => s.id === c.step)?.when ?? '?'}: ${c.check}${c.fallback ? `. If not: ${c.fallback}` : ''}`)
    }
    const handled = risks.filter((r) => plan.risks[r.key])
    if (handled.length) {
      L.push('', 'Risks:')
      for (const r of handled) L.push(`  ${r.when}, ${r.title}: ${plan.risks[r.key]}`)
    }
    if (chosen.length) L.push('', `Changes to make: ${chosen.map((k) => `${label(k)} → ${plan.levers[k]}`).join(', ')}`)
    if (plan.notes) L.push('', plan.notes)
    navigator.clipboard?.writeText(L.join('\n')).catch(() => {})
  }

  return (
    <div className="plan-canvas" style={{ '--c': arch.color }}>
      <header className="plan-top">
        <button className="chip" onClick={onClose} title="Esc">
          ← Back to the map
        </button>
        <span className="plan-crumb">Plan a path</span>
        {goalOptions.length > 1 && (
          <div className="chip seg" role="group" aria-label="What to plan toward">
            {goalOptions.map((o) => (
              <button key={o.label} className={o.on ? 'on' : ''} onClick={() => onGoal(o.goal)}>
                {o.label}
              </button>
            ))}
          </div>
        )}
        <span className="plan-spacer" />
        <button className="chip" onClick={() => onShowOnMap(a.goal)}>Show on map</button>
        <button className="chip" onClick={copyText} title="Copy the plan as text">Copy plan</button>
        <button className={saved ? 'chip star on' : 'chip star'} onClick={onToggleSave}>
          {saved ? '★ Saved' : '☆ Save'}
        </button>
      </header>
      {notice && (
        <p className="plan-notice">
          {notice} {onUndoNotice && <button className="link" onClick={onUndoNotice}>Go back to the settings you had</button>}
        </p>
      )}

      <div className="plan-body">
        <section className="plan-goal">
          <div className="arch" style={{ '--c': arch.color }}>
            <i /> {arch.name}
          </div>
          <h1>{a.goal.title}</h1>
          <p className="plan-lede">
            {a.goal.kind === 'reality'
              ? `One reality that ends ${arch.name} at ${horizonLabel(a.horizon)}, scoring ${Math.round(a.end.score)} / 100 for you${a.end.score >= GOOD_SCORE ? '' : ', below the ends-well line'}.`
              : a.goal.kind === 'ending'
                ? `${a.count.toLocaleString()} realities on the map end this way: ${pct(a.share)} of futures. The path below is the route most of them take.`
                : `${a.count.toLocaleString()} realities in this set, ${a.goal.targets.filter((n) => n.archetype === a.ending).length.toLocaleString()} of them ending ${arch.name}, the most common ending among them. The path below is the route most of them take, and the odds are for a ${arch.name} ending.`}
          </p>
          <div className="plan-odds">
            <div>
              <b>{pct(a.start)}</b>
              <span>chance of a {arch.name} ending, from now</span>
            </div>
            {a.hinge && (
              <div>
                <b>{a.hinge.when}</b>
                <span>where it gets decided: {a.hinge.label.toLowerCase()} moves the odds {pts(a.hinge.swing)}</span>
              </div>
            )}
            <div>
              <b>{a.steps.length}</b>
              <span>turns from now to {horizonLabel(a.horizon)}</span>
            </div>
          </div>
        </section>

        <section className="plan-path" aria-label="The decision path">
          {a.steps.map((s, i) => {
            const p = step(s.id)
            const last = i === a.steps.length - 1
            const hinge = a.hinge?.id === s.id
            return (
              <article key={s.id} className={hinge ? 'plan-step hinge' : 'plan-step'}>
                <header>
                  <span className="when">{s.when}</span>
                  <span className={`who ${s.who}`}>{WHO[s.who]}</span>
                </header>
                {hinge && <p className="hinge-tag">Where it gets decided</p>}
                <h3 style={{ color: ARCHETYPES[s.archetype].color }}>{s.label}</h3>
                <p className="why">{s.text}</p>
                <p className="muted small">{pct(s.chance)} likely at this turn{s.forked ? ' · your what-if starts here' : ''}</p>
                <div className="moved">
                  {changes(s.change, metric).map(([t, good]) => (
                    <span key={t} className={good ? 'up' : 'down'}>{t}</span>
                  ))}
                </div>
                {s.traps.map((t) => (
                  <p key={t.label} className="trap">⚠ {t.label}: {t.text}</p>
                ))}
                <div className="odds-move" title={`Odds of a ${arch.name} ending before and after this turn`}>
                  <span className="lbl">Odds of {arch.name}</span>
                  {last ? (
                    <span className="val">{s.archetype === a.ending ? 'Reached' : 'Not reached on this path'}</span>
                  ) : (
                    <>
                      <span className="bar">
                        <i style={{ width: `${s.odds * 100}%` }} />
                        <b style={{ left: `${s.before * 100}%` }} />
                      </span>
                      <span className="val">
                        {pct(s.before)} → {pct(s.odds)}
                      </span>
                    </>
                  )}
                </div>
                {s.alternatives.length > 0 && (
                  <details className="alts">
                    <summary>
                      <span>What could happen instead</span>
                    </summary>
                    {s.alternatives.map((x) => (
                      <p key={x.id} className="alt">
                        <span>{x.label}{x.outside ? ' (outside)' : ''}</span>
                        <span className="muted">{pct(x.chance)} likely</span>
                        <span className={x.odds >= s.odds ? 'up' : 'down'}>{arch.name}: {pct(x.odds)}</span>
                      </p>
                    ))}
                  </details>
                )}
                <label className="plan-field">
                  <span>{s.who === 'choice' ? 'How you commit to this' : s.who === 'outside' ? 'How you respond' : 'What you do to make this happen'}</span>
                  <textarea rows={2} value={p.action ?? ''} placeholder="Your action" onChange={(e) => setStep(s.id, { action: e.target.value })} />
                </label>
                <label className="plan-field inline">
                  <span>By</span>
                  <input type="date" value={p.by ?? ''} onChange={(e) => setStep(s.id, { by: e.target.value })} />
                </label>
              </article>
            )
          })}
        </section>

        <div className="plan-cols">
          <section className="plan-box">
            <h2>What makes it likelier</h2>
            <p className="muted small">Each of your variables moved 20 points either way, with the same luck. Some raise these odds by making other endings less likely, so check a change suits you before you tick it, then test the ones you'll make.</p>
            {!levers ? (
              <p className="muted">Working it out…</p>
            ) : !levers.levers.length ? (
              <p className="muted">None of your variables moves these odds by much: this ending is mostly down to luck from here.</p>
            ) : (
              levers.levers.map((l) => (
                <label key={l.key} className="lever">
                  <input type="checkbox" checked={chosen.includes(l.key)} onChange={() => toggleLever(l)} />
                  <span>
                    <b>{l.kind === 'choice' ? `${l.label}: switch to ${l.toName}` : `${l.dir > 0 ? 'Raise' : 'Lower'} ${l.label}`}</b>
                    <small>{l.kind === 'slider' ? `${l.from} → ${l.to}` : ''}</small>
                  </span>
                  <em>{pts(l.gain)}</em>
                </label>
              ))
            )}
            {chosen.length > 0 && (
              <div className="plan-test">
                <button className="chip go" onClick={() => setTest(testLevers({ tree, seed, ending: a.ending, values, changes: plan.levers, levFor, direction }))}>
                  Test this plan
                </button>
                {test && (
                  <p>
                    With {chosen.length === 1 ? 'this change' : `these ${chosen.length} changes`}, the odds of {arch.name} go from <b>{pct(test.before)}</b> to <b>{pct(test.after)}</b> ({pts(test.after - test.before)}).
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="plan-box">
            <h2>Checkpoints</h2>
            <p className="muted small">What you'll check along the way, and what you'll do if it hasn't happened.</p>
            {plan.checkpoints.map((c) => (
              <div key={c.id} className="checkpoint">
                <select value={c.step} onChange={(e) => setCheckpoint(c.id, { step: e.target.value })} aria-label="When">
                  {a.steps.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.when}
                    </option>
                  ))}
                </select>
                <input value={c.check} placeholder="By then, I'll have…" onChange={(e) => setCheckpoint(c.id, { check: e.target.value })} />
                <input value={c.fallback} placeholder="If not, I'll…" onChange={(e) => setCheckpoint(c.id, { fallback: e.target.value })} />
                <button className="icon" onClick={() => dropCheckpoint(c.id)} title="Remove">✕</button>
              </div>
            ))}
            <button className="chip add" onClick={addCheckpoint}>+ Add a checkpoint</button>
          </section>

          <section className="plan-box">
            <h2>Risks to plan around</h2>
            <p className="muted small">The turns off this path that most often lose it, the shocks on it, and the traps it sets.</p>
            {!risks.length && <p className="muted">No big risks on this path.</p>}
            {risks.map((r) => (
              <div key={r.key} className="risk">
                <p>
                  <b>{r.when}: {r.title}</b>
                  <span className="muted small">{r.why}</span>
                </p>
                <textarea rows={1} value={plan.risks[r.key] ?? ''} placeholder="How you'll handle it" onChange={(e) => setRisk(r.key, e.target.value)} />
              </div>
            ))}
          </section>
        </div>

        <section className="plan-box notes">
          <h2>Notes</h2>
          <textarea rows={4} value={plan.notes} placeholder="Anything else about this plan" onChange={(e) => onPlan((p) => ({ ...p, notes: e.target.value }))} />
          <p className="muted small">{saved ? `Saved ${HERE} as you type.` : 'Your plan is saved to Saved as soon as you start writing.'}</p>
        </section>
      </div>
    </div>
  )
}
