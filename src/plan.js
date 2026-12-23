// The path to an outcome: the decision path that leads to a reality (or to a kind
// of ending), where along it the odds are decided, and which of your variables
// make it likelier. Everything here is measured from the engine, not written by hand.

import { ARCHETYPES, OUTSIDE, pathTo, simulate } from './engine.js'

const leavesUnder = (tree, id, out = []) => {
  const n = tree.nodes[id]
  if (!n.children.length) out.push(n)
  else for (const c of n.children) leavesUnder(tree, c, out)
  return out
}

// What a goal is: one reality, every reality that ends a given way, or a saved set.
// Every goal has an ending kind, which is what the odds measure.
export function resolveGoal(tree, goal) {
  const leaves = Object.values(tree.nodes).filter((n) => !n.children.length)
  if (goal.kind === 'reality') {
    const n = tree.nodes[goal.id]
    if (!n) return null
    return { ...goal, ending: n.archetype, targets: [n], title: n.event?.label ?? 'Now' }
  }
  if (goal.kind === 'ending') {
    const targets = leaves.filter((n) => n.archetype === goal.ending)
    return { ...goal, targets, title: `Any ${ARCHETYPES[goal.ending].name} ending` }
  }
  // A set: aim at the kind of ending most of them share.
  const set = new Set(goal.ids)
  const targets = leaves.filter((n) => set.has(n.id))
  if (!targets.length) return null
  const w = {}
  for (const n of targets) w[n.archetype] = (w[n.archetype] ?? 0) + n.p
  const ending = Object.entries(w).sort((a, b) => b[1] - a[1])[0][0]
  return { ...goal, ending, targets, title: goal.label ?? 'Saved set' }
}

// The route: for one reality, its own path. For a group, the most travelled route
// into it: from Now, always take the branch that holds most of the group's futures.
function spineOf(tree, g) {
  if (g.kind === 'reality') return pathTo(tree, g.id)
  const inGoal = new Set(g.targets.map((n) => n.id))
  const mass = (id) => leavesUnder(tree, id).reduce((a, n) => a + (inGoal.has(n.id) ? n.p : 0), 0)
  const path = [tree.rootId]
  let cur = tree.nodes[tree.rootId]
  while (cur.children.length) {
    let best = null
    for (const c of cur.children) {
      const m = mass(c)
      if (!best || m > best.m) best = { id: c, m }
    }
    if (!best.m) break
    path.push(best.id)
    cur = tree.nodes[best.id]
  }
  return path
}

const RUNS = 900
const ALT_RUNS = 500

// The decision path, step by step: what happened, what it changed, what else could
// have happened instead, and how each turn moved the odds of reaching the goal.
export function analyzePath(tree, seed, goal) {
  const g = resolveGoal(tree, goal)
  if (!g) return null
  const odds = (id, runs = RUNS) => simulate(tree, id, seed, runs).share[g.ending].p
  const spine = spineOf(tree, g)
  const start = odds(tree.rootId)
  const steps = []
  let prev = start
  for (let i = 1; i < spine.length; i++) {
    const n = tree.nodes[spine[i]]
    const parent = tree.nodes[n.parent]
    const here = odds(n.id)
    const st = n.state
    const ps = parent.state
    const alternatives = parent.children
      .filter((c) => c !== n.id)
      .map((c) => {
        const a = tree.nodes[c]
        return { id: c, label: a.event.label, chance: a.localP, odds: odds(c, ALT_RUNS), outside: OUTSIDE.has(a.event.id) }
      })
      .sort((a, b) => b.chance - a.chance)
    steps.push({
      id: n.id,
      when: tree.labels[n.depth],
      depth: n.depth,
      label: n.event.label,
      text: n.event.text,
      chance: n.localP,
      // A first step taken between your own directions is your call; an outside shock is not.
      who: n.depth === 1 && n.direction != null && tree.directions.length ? 'choice' : OUTSIDE.has(n.event.id) ? 'outside' : 'luck',
      traps: n.notes,
      forked: n.forked,
      change: {
        wealth: st.wealth / (ps.wealth || 1),
        fulfil: st.fulfil - ps.fulfil,
        stress: st.stress - ps.stress,
        energy: st.energy - ps.energy,
        runway: st.runway - ps.runway,
      },
      score: n.score,
      archetype: n.archetype,
      before: prev,
      odds: here,
      swing: here - prev,
      alternatives,
    })
    prev = here
  }
  // Where it gets decided: the turn that moves the odds most, either way.
  // The last turn always settles the ending, so it can't be the hinge.
  const open = steps.slice(0, -1)
  let hinge = null
  for (const s of open) if (!hinge || Math.abs(s.swing) > Math.abs(hinge.swing)) hinge = s
  if (hinge && Math.abs(hinge.swing) < 0.05) hinge = null
  const end = tree.nodes[spine[spine.length - 1]]
  const share = g.targets.reduce((a, n) => a + n.p, 0)
  const traps = steps.flatMap((s) => s.traps.map((t) => ({ ...t, when: s.when, step: s.id })))
  const shocks = steps.filter((s) => s.who === 'outside').map((s) => ({ label: s.label, text: s.text, when: s.when, step: s.id }))
  // Branches off the route that most often lose the goal: the ones to plan around.
  const exits = open
    .flatMap((s) => s.alternatives.filter((a) => a.chance >= 0.08 && a.odds < s.odds - 0.1).map((a) => ({ ...a, when: s.when, step: s.id, instead: s.label, stay: s.odds })))
    .sort((a, b) => b.chance * (b.stay - b.odds) - a.chance * (a.stay - a.odds))
    .slice(0, 4)
  return { goal: g, ending: g.ending, start, finish: prev, steps, hinge, end, share, count: g.targets.length, traps, shocks, exits, horizon: tree.horizon }
}

// Which variables make the goal likelier from here. Each slider is moved 20 points
// either way and each choice tried in turn, holding the luck fixed.
// levFor(values, direction) gives the engine levers for a set of slider values.
export function leverEffects({ tree, seed, ending, words, values, levFor, direction }) {
  const startId = direction != null ? `${tree.rootId}.${direction}` : tree.rootId
  const start = tree.nodes[startId]
  if (!start) return []
  const runs = 500
  const at = (vals) => {
    const nodes = { ...tree.nodes, [startId]: { ...start, vars: levFor(vals, direction) } }
    return simulate({ ...tree, nodes }, startId, seed, runs).share[ending].p
  }
  const base = at(values)
  const out = []
  for (const v of words.vars) {
    if (!v.on) continue
    const x = values[v.key] ?? v.def
    if (v.kind === 'choice') {
      let best = null
      for (const [k, name] of v.options) {
        if (k === x) continue
        const p = at({ ...values, [v.key]: k })
        if (!best || p > best.p) best = { k, name, p }
      }
      if (best && best.p - base >= 0.02) out.push({ key: v.key, label: v.label, kind: 'choice', to: best.k, toName: best.name, gain: best.p - base, from: x })
      continue
    }
    const up = x < 100 ? at({ ...values, [v.key]: Math.min(100, x + 20) }) : base
    const down = x > 0 ? at({ ...values, [v.key]: Math.max(0, x - 20) }) : base
    const gainUp = up - base
    const gainDown = down - base
    const dir = gainUp >= gainDown ? 1 : -1
    const gain = Math.max(gainUp, gainDown)
    if (gain >= 0.015) out.push({ key: v.key, label: v.label, kind: 'slider', dir, from: x, to: Math.max(0, Math.min(100, x + 20 * dir)), gain, lo: v.lo, hi: v.hi })
  }
  return { base, levers: out.sort((a, b) => b.gain - a.gain).slice(0, 5) }
}

// What a plan's lever changes would do: the odds of the goal's ending with them.
export function testLevers({ tree, seed, ending, values, changes, levFor, direction }) {
  const startId = direction != null ? `${tree.rootId}.${direction}` : tree.rootId
  const start = tree.nodes[startId]
  if (!start) return null
  // The same runs as the path's own odds, so "before" matches the headline.
  const runs = RUNS
  const at = (vals) => simulate({ ...tree, nodes: { ...tree.nodes, [startId]: { ...start, vars: levFor(vals, direction) } } }, startId, seed, runs).share[ending].p
  return { before: at(values), after: at({ ...values, ...changes }) }
}
