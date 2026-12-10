// The mind map: every event that happens across the realities, joined by
// cause and effect measured from the simulation itself.
//
//   A -> B   in runs where A happens, B follows noticeably more (or less) often
//            than it does in runs without A, over the same stretch of time.
//
// Roots at the centre (Now and the user's directions), events in a shell whose
// distance from the centre is when they usually happen, outcomes on the rim.
// Related events are pulled together, so clusters of linked events form.

import { ARCHETYPES, ARCHETYPE_ORDER, EVENTS } from './engine.js'
import { DIR_COLORS } from './variables.js'
import { dim } from './views.js'

export const MM_UP = '#5eead4' // makes it more likely
export const MM_DOWN = '#fb7185' // makes it less likely

const MIN_RUNS = 25
const cache = new WeakMap()

// The statistics depend only on the runs, so clicking around reuses them.
function stats(traj, tree) {
  if (cache.has(traj)) return cache.get(traj)
  const runs = traj.runs
  const N = runs.length
  const n = traj.times.length - 1
  const first = runs.map((r) => {
    const m = new Map()
    for (const [id, i] of r.ev) if (!m.has(id)) m.set(id, i)
    return m
  })
  const last = runs.map((r) => {
    const m = new Map()
    for (const [id, i] of r.ev) m.set(id, i)
    return m
  })
  const names = {}
  for (const nd of Object.values(tree.nodes)) if (nd.event && !names[nd.event.id]) names[nd.event.id] = nd.event.label
  const ids = EVENTS.map((e) => e.id).filter((id) => first.filter((m) => m.has(id)).length >= Math.max(MIN_RUNS, N * 0.01))
  const events = ids.map((id) => {
    const steps = first.filter((m) => m.has(id)).map((m) => m.get(id))
    return {
      id, label: names[id] ?? EVENTS.find((e) => e.id === id).label, count: steps.length, share: steps.length / N,
      when: steps.reduce((a, x) => a + x, 0) / steps.length / n, tWhen: traj.times[Math.round(steps.reduce((a, x) => a + x, 0) / steps.length)],
    }
  })
  const smooth = (hit, tot) => (hit + 0.5) / (tot + 1)
  const links = []

  // Event -> event.
  for (const a of ids) {
    const withA = []
    const without = []
    runs.forEach((_, k) => (first[k].has(a) ? withA : without).push(k))
    if (without.length < MIN_RUNS) continue
    const startSteps = withA.map((k) => first[k].get(a))
    for (const b of ids) {
      if (a === b) continue
      let hit = 0
      for (const k of withA) if ((last[k].get(b) ?? -1) > first[k].get(a)) hit++
      let base = 0
      without.forEach((k, j) => {
        if ((last[k].get(b) ?? -1) > startSteps[j % startSteps.length]) base++
      })
      const pA = hit / withA.length
      const p0 = base / without.length
      const lift = smooth(hit, withA.length) / smooth(base, without.length)
      const up = lift >= 1.35 && hit >= 12 && pA >= 0.05
      const down = lift <= 0.65 && p0 >= 0.08
      if (up || down) links.push({ source: `mm:ev:${a}`, target: `mm:ev:${b}`, a, b, kind: 'cause', lift, pA, p0, sign: up ? 1 : -1 })
    }
  }
  // Keep each event's strongest few consequences so the map stays readable.
  const byFrom = new Map()
  for (const l of links) byFrom.set(l.a, [...(byFrom.get(l.a) ?? []), l])
  const kept = []
  for (const list of byFrom.values()) kept.push(...list.sort((x, y) => Math.abs(Math.log(y.lift)) - Math.abs(Math.log(x.lift))).slice(0, 4))

  // Event -> outcome.
  for (const a of ids) {
    const withA = runs.filter((_, k) => first[k].has(a))
    const without = runs.filter((_, k) => !first[k].has(a))
    if (without.length < MIN_RUNS) continue
    const outs = ARCHETYPE_ORDER.map((arch) => {
      const hit = withA.filter((r) => r.end === arch).length
      const base = without.filter((r) => r.end === arch).length
      return { arch, hit, pA: hit / withA.length, p0: base / without.length, lift: smooth(hit, withA.length) / smooth(base, without.length) }
    })
      .filter((o) => (o.lift >= 1.25 && o.hit >= 10) || (o.lift <= 0.7 && o.p0 >= 0.08))
      .sort((x, y) => Math.abs(Math.log(y.lift)) - Math.abs(Math.log(x.lift)))
      .slice(0, 2)
    for (const o of outs) kept.push({ source: `mm:ev:${a}`, target: `mm:ar:${o.arch}`, a, b: o.arch, kind: 'outcome', lift: o.lift, pA: o.pA, p0: o.p0, sign: o.lift > 1 ? 1 : -1 })
  }

  // Direction -> event (or Now -> the commonest early events when there are no directions).
  const dirs = runs.some((r) => r.dir != null) ? tree.directions : []
  dirs.forEach((label, i) => {
    const mine = runs.filter((r) => r.dir === i)
    const others = runs.filter((r) => r.dir !== i)
    if (mine.length < MIN_RUNS || others.length < MIN_RUNS) return
    ids
      .map((a) => {
        const hit = mine.filter((r) => r.ev.some(([id]) => id === a)).length
        const base = others.filter((r) => r.ev.some(([id]) => id === a)).length
        return { a, hit, pA: hit / mine.length, p0: base / others.length, lift: smooth(hit, mine.length) / smooth(base, others.length) }
      })
      .filter((o) => o.hit >= 10 || o.p0 >= 0.08)
      .sort((x, y) => Math.abs(Math.log(y.lift)) - Math.abs(Math.log(x.lift)))
      // Its clear effects, and always its two strongest, so no direction floats unconnected.
      .filter((o, j) => j < 2 || o.lift >= 1.2 || o.lift <= 0.75)
      .slice(0, 5)
      .forEach((o) => kept.push({ source: `mm:dir:${i}`, target: `mm:ev:${o.a}`, a: label, b: o.a, kind: 'direction', lift: o.lift, pA: o.pA, p0: o.p0, sign: o.lift > 1 ? 1 : -1 }))
  })
  if (!dirs.length) {
    events
      .filter((e) => e.when < 0.4)
      .sort((x, y) => y.share - x.share)
      .slice(0, 5)
      .forEach((e) => kept.push({ source: 'mm:now', target: `mm:ev:${e.id}`, a: 'Now', b: e.id, kind: 'start', pA: e.share, sign: 1 }))
  }
  const ends = Object.fromEntries(ARCHETYPE_ORDER.map((a) => [a, runs.filter((r) => r.end === a).length / N]))
  const out = { events, links: kept, dirs, ends, N }
  cache.set(traj, out)
  return out
}

// A small, fixed force layout: links pull, everything repels, and each node is
// held at its own distance from the centre (earlier events nearer Now).
function arrange(nodes, links) {
  const R = new Map(nodes.map((nd) => [nd.id, nd.r]))
  const free = nodes.filter((nd) => nd.r > 0 && !nd.pinned)
  const golden = Math.PI * (3 - Math.sqrt(5))
  free.forEach((nd, i) => {
    const y = 1 - (2 * (i + 0.5)) / free.length
    const rr = Math.sqrt(1 - y * y)
    const th = golden * i
    nd.x = Math.cos(th) * rr * nd.r
    nd.y = y * nd.r
    nd.z = Math.sin(th) * rr * nd.r * 0.75
  })
  const at = new Map(nodes.map((nd) => [nd.id, nd]))
  for (let it = 0; it < 260; it++) {
    const cool = 1 - it / 260
    const fx = new Map(free.map((nd) => [nd.id, [0, 0, 0]]))
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        const p = free[i]
        const q = free[j]
        const dx = p.x - q.x
        const dy = p.y - q.y
        const dz = p.z - q.z
        const d2 = Math.max(25, dx * dx + dy * dy + dz * dz)
        const k = 7000 / d2
        const fp = fx.get(p.id)
        const fq = fx.get(q.id)
        fp[0] += dx * k; fp[1] += dy * k; fp[2] += dz * k
        fq[0] -= dx * k; fq[1] -= dy * k; fq[2] -= dz * k
      }
    }
    for (const l of links) {
      const p = at.get(l.source)
      const q = at.get(l.target)
      if (!p || !q) continue
      const k = 0.02 * Math.min(2, 0.5 + Math.abs(Math.log(l.lift ?? 2)))
      const dx = (q.x - p.x) * k
      const dy = (q.y - p.y) * k
      const dz = (q.z - p.z) * k
      if (fx.has(p.id)) { const f = fx.get(p.id); f[0] += dx; f[1] += dy; f[2] += dz }
      if (fx.has(q.id)) { const f = fx.get(q.id); f[0] -= dx; f[1] -= dy; f[2] -= dz }
    }
    for (const nd of free) {
      const f = fx.get(nd.id)
      const step = 6 * cool + 0.4
      const m = Math.hypot(...f) || 1
      nd.x += (f[0] / m) * Math.min(step, m)
      nd.y += (f[1] / m) * Math.min(step, m)
      nd.z += (f[2] / m) * Math.min(step, m)
      // Back onto its own shell (slightly flattened front to back).
      const len = Math.hypot(nd.x, nd.y, nd.z / 0.75) || 1
      const r = R.get(nd.id)
      nd.x *= r / len
      nd.y *= r / len
      nd.z *= r / len
    }
  }
}

export function buildMindMap({ tree, traj, mmFocus }) {
  if (!traj) return { nodes: [], links: [] }
  const st = stats(traj, tree)
  const nodes = [{ id: 'mm:now', kind: 'mmNow', label: 'Now', x: 0, y: 0, z: 0, r: 0, color: '#e8ecf5', val: 5 }]
  st.dirs.forEach((label, i) => {
    const a = Math.PI / 2 + (i / st.dirs.length) * Math.PI * 2
    nodes.push({
      id: `mm:dir:${i}`, kind: 'mmDir', label, direction: i, r: 60, pinned: true,
      x: 60 * Math.cos(a), y: 60 * Math.sin(a), z: 0, color: DIR_COLORS[i % DIR_COLORS.length], val: 3.2,
    })
  })
  const maxShare = Math.max(...st.events.map((e) => e.share), 0.01)
  for (const e of st.events) {
    nodes.push({
      id: `mm:ev:${e.id}`, kind: 'mmEvent', label: e.label, e, r: 105 + 165 * e.when,
      color: '#c9d1e3', val: 0.8 + 4 * Math.sqrt(e.share / maxShare),
    })
  }
  for (const a of ARCHETYPE_ORDER) {
    if (!st.ends[a]) continue
    nodes.push({
      id: `mm:ar:${a}`, kind: 'mmOut', label: ARCHETYPES[a].name, archetype: a, share: st.ends[a], r: 330,
      color: ARCHETYPES[a].color, val: 1.5 + 5 * st.ends[a],
    })
  }
  const linkSpec = [...st.links, ...st.dirs.map((_, i) => ({ source: 'mm:now', target: `mm:dir:${i}`, kind: 'root', sign: 1 }))]
  arrange(nodes, linkSpec)

  // Focus: one node, its causes and its consequences.
  const near = new Set()
  if (mmFocus) {
    near.add(mmFocus)
    for (const l of linkSpec) {
      if (l.source === mmFocus) near.add(l.target)
      if (l.target === mmFocus) near.add(l.source)
    }
  }
  const on = (id) => !mmFocus || near.has(id)
  for (const nd of nodes) {
    nd.lit = on(nd.id)
    if (!nd.lit) nd.color = dim(nd.color, 0.18)
    delete nd.r
    delete nd.pinned
  }
  // Until something is clicked, draw only the strongest links (still about every
  // event's top one), so the map reads as routes rather than a hairball.
  const strong = new Set()
  const best = new Map()
  for (const l of linkSpec) {
    const sz = l.lift ? Math.abs(Math.log(l.lift)) : 9
    if (sz >= 0.55 || l.kind === 'root' || l.kind === 'direction' || l.kind === 'start') strong.add(l)
    if (l.kind === 'cause' && sz > (best.get(l.source)?.sz ?? 0)) best.set(l.source, { l, sz })
  }
  for (const { l } of best.values()) strong.add(l)
  const shown = mmFocus ? linkSpec : linkSpec.filter((l) => strong.has(l))
  const links = shown.map((l) => {
    const touch = !mmFocus || l.source === mmFocus || l.target === mmFocus
    const base = l.kind === 'root' ? '#8a93a8' : l.sign > 0 ? MM_UP : MM_DOWN
    const strength = l.lift ? Math.min(2, Math.abs(Math.log(l.lift))) : 0.6
    return {
      ...l, kind: 'mm', why: l.kind,
      color: dim(base, touch ? 0.35 + 0.45 * Math.min(1, strength) : 0.07),
      width: touch ? (mmFocus ? 0.3 + 1.4 * strength : 0.2 + 0.8 * strength) : 0.12,
      arrow: touch && l.kind !== 'root',
    }
  })
  return { nodes, links, names: Object.fromEntries(st.events.map((e) => [e.id, e.label])), dirs: st.dirs }
}
