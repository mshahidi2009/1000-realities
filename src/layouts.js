// Four more ways to see the same tree of realities. Each returns what the 3D
// map draws: nodes, links, and decor (rings, ribbons, lane lines) built on demand.
//   radial - a mind map: Now at the centre, futures branching outward, rings for time
//   river  - a flow river (Sankey): how realities flow between outcomes over time
//   galaxy - constellations of endings, grouped by outcome and spread by how they differ
//   lanes  - one lane per outcome, with the events and traps that typically lead there
import * as THREE from 'three'
import SpriteText from 'three-spritetext'
import { ARCHETYPES, ARCHETYPE_ORDER, pathTo } from './engine.js'
import { X, dim, makeZ } from './views.js'

const colorOf = (n) => ARCHETYPES[n.archetype].color
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const PATH = '#ffffff'

function sprite(text, h, color, at) {
  const s = new SpriteText(text)
  s.textHeight = h
  s.color = color
  s.position.copy(at)
  return s
}

// The visible part of the tree below the focus: nodes by depth, and the leaves.
function scope(tree, ids, focus) {
  const set = new Set(ids)
  const f = tree.nodes[focus]
  const prefix = focus + '.'
  const inside = ids.filter((id) => id === focus || id.startsWith(prefix))
  const maxDepth = Math.max(...inside.map((id) => tree.nodes[id].depth))
  const leaves = inside.filter((id) => tree.nodes[id].depth === maxDepth)
  const depths = []
  for (let d = f.depth; d <= maxDepth; d++) depths.push(d)
  return { set, f, inside, leaves, depths, maxDepth }
}

// Evenly spaced columns for the 2D diagrams.
const columns = (depths) => Object.fromEntries(depths.map((d, i) => [d, depths.length > 1 ? -150 + (i * 300) / (depths.length - 1) : 0]))

// ---------- radial mind map ----------

export function buildRadial({ tree, ids, focus, selected, zMode }) {
  const { set, f, inside } = scope(tree, ids, focus)
  const zf = makeZ(tree, zMode)
  const sel = new Set(pathTo(tree, selected))
  const h = tree.horizon
  const radius = (n) => (X(n.t, h) - X(f.t, h)) * 0.72
  const maxP = {}
  for (const id of inside) {
    const n = tree.nodes[id]
    maxP[n.depth] = Math.max(maxP[n.depth] ?? 0, n.p)
  }
  const nodes = []
  const links = []
  // Each node gets a wedge of the circle as wide as its share of its parent's realities.
  const place = (id, a0, a1) => {
    const n = tree.nodes[id]
    const a = (a0 + a1) / 2
    const r = radius(n)
    const rel = Math.sqrt(n.p / maxP[n.depth])
    const on = sel.has(id)
    const bright = id === focus ? 1 : on ? 1 : 0.07 + 0.93 * rel
    nodes.push({
      id, kind: 'reality', n, x: r * Math.cos(a), y: r * Math.sin(a), z: id === focus ? 0 : zf(n) * 0.3,
      color: dim(colorOf(n), bright), val: id === focus ? 4 : on ? 3 : 0.3 + 3.5 * rel, bright,
    })
    const kids = n.children.filter((c) => set.has(c))
    const total = kids.reduce((s, c) => s + tree.nodes[c].p, 0)
    let at = a0
    for (const c of kids) {
      const span = ((a1 - a0) * tree.nodes[c].p) / total
      place(c, at, at + span)
      const cn = tree.nodes[c]
      const crel = Math.sqrt(cn.p / maxP[cn.depth])
      const path = on && sel.has(c)
      links.push({
        source: id, target: c, kind: 'reality',
        color: path ? PATH : dim(colorOf(cn), (0.07 + 0.93 * crel) * 0.9),
        width: path ? 1.6 : 0.08 + 2.2 * crel * crel,
      })
      at += span
    }
  }
  place(focus, -Math.PI / 2, (3 * Math.PI) / 2)

  const rings = [...new Set(inside.map((id) => tree.nodes[id].depth))].filter((d) => d > f.depth)
  const decor = () => {
    const g = new THREE.Group()
    const mat = new THREE.LineBasicMaterial({ color: 0x39425c, transparent: true, opacity: 0.55 })
    for (const d of rings) {
      const r = (X(tree.steps[d], h) - X(f.t, h)) * 0.72
      const pts = []
      for (let j = 0; j <= 96; j++) pts.push(new THREE.Vector3(r * Math.cos((j / 96) * Math.PI * 2), r * Math.sin((j / 96) * Math.PI * 2), -2))
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat))
      g.add(sprite(tree.labels[d], 4.2, '#7f8aa3', new THREE.Vector3(0, r + 5, -2)))
    }
    return g
  }
  return { nodes, links, decor, flat: true }
}

// ---------- flow river (Sankey) ----------

export function buildRiver({ tree, ids, focus }) {
  const { set, f, inside, depths } = scope(tree, ids, focus)
  const col = columns(depths)
  const H = 210
  const GAP = 7
  const BAR = 7
  // Mass of realities per (depth, archetype), and flows between them.
  const mass = new Map()
  const flows = new Map()
  for (const id of inside) {
    const n = tree.nodes[id]
    const key = `${n.depth}:${n.archetype}`
    const m = mass.get(key) ?? { depth: n.depth, archetype: n.archetype, p: 0, count: 0, top: n }
    m.p += n.p
    m.count += 1
    if (n.p > m.top.p) m.top = n
    mass.set(key, m)
    if (id !== focus && set.has(n.parent)) {
      const pn = tree.nodes[n.parent]
      const fk = `${pn.depth}:${pn.archetype}>${key}`
      const fl = flows.get(fk) ?? { from: `${pn.depth}:${pn.archetype}`, to: key, p: 0, archetype: n.archetype }
      fl.p += n.p
      flows.set(fk, fl)
    }
  }
  const order = ['origin', ...ARCHETYPE_ORDER]
  const bars = new Map()
  for (const d of depths) {
    const list = order.map((a) => mass.get(`${d}:${a}`)).filter(Boolean)
    const total = H + GAP * (list.length - 1)
    let y = total / 2
    for (const m of list) {
      const hgt = Math.max(1.2, (m.p / f.p) * H)
      bars.set(`${d}:${m.archetype}`, { ...m, x: col[d], top: y, bottom: y - hgt, h: hgt, share: m.p / f.p, topNode: m.top, inUsed: 0, outUsed: 0 })
      y -= hgt + GAP
    }
  }
  const nodes = [...bars.entries()].map(([key, b]) => ({
    id: `rv:${key}`, kind: 'bar', x: b.x, y: (b.top + b.bottom) / 2, z: 0, val: 0.05,
    // The starting bar is dimmed so its glow does not swamp the river.
    color: b.archetype === 'origin' ? '#3a4157' : ARCHETYPES[b.archetype].color, h: b.h, w: BAR, pick: b.topNode.id,
    b: { depth: b.depth, archetype: b.archetype, share: b.share, count: b.count, top: b.topNode },
    end: b.depth === depths.at(-1),
  }))
  // Ribbons: each flow takes a slice of its source bar and of its target bar.
  const ribbons = []
  const sorted = [...flows.values()].sort((a, b) => order.indexOf(a.archetype) - order.indexOf(b.archetype))
  for (const fl of sorted) {
    const s = bars.get(fl.from)
    const t = bars.get(fl.to)
    if (!s || !t) continue
    const hs = (fl.p / s.p) * s.h
    const ht = (fl.p / t.p) * t.h
    ribbons.push({
      x0: s.x + BAR / 2, x1: t.x - BAR / 2,
      s0: s.top - s.outUsed, s1: s.top - s.outUsed - hs,
      t0: t.top - t.inUsed, t1: t.top - t.inUsed - ht,
      color: ARCHETYPES[fl.archetype].color, rel: fl.p / f.p,
    })
    s.outUsed += hs
    t.inUsed += ht
  }
  const decor = () => {
    const g = new THREE.Group()
    const N = 28
    const ease = (u) => u * u * (3 - 2 * u)
    for (const r of ribbons) {
      const verts = []
      for (let i = 0; i <= N; i++) {
        const u = i / N
        const x = r.x0 + (r.x1 - r.x0) * u
        const e = ease(u)
        verts.push(x, r.s0 + (r.t0 - r.s0) * e, -1, x, r.s1 + (r.t1 - r.s1) * e, -1)
      }
      const index = []
      for (let i = 0; i < N; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2)
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
      geo.setIndex(index)
      g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: r.color, transparent: true, opacity: 0.16 + 0.5 * Math.sqrt(r.rel), side: THREE.DoubleSide, depthWrite: false,
      })))
    }
    for (const d of depths) g.add(sprite(tree.labels[d], 4.2, '#7f8aa3', new THREE.Vector3(col[d], -H / 2 - 30, 0)))
    return g
  }
  return { nodes, links: [], decor, flat: true }
}

// ---------- galaxy of outcomes ----------

export function buildGalaxy({ tree, ids, focus, selected }) {
  const { f, leaves } = scope(tree, ids, focus)
  const groups = new Map()
  for (const id of leaves) {
    const n = tree.nodes[id]
    const g = groups.get(n.archetype) ?? { archetype: n.archetype, list: [], p: 0, top: n }
    g.list.push(n)
    g.p += n.p
    if (n.p > g.top.p) g.top = n
    groups.set(n.archetype, g)
  }
  const present = ARCHETYPE_ORDER.filter((a) => groups.has(a))
  const maxP = Math.max(...leaves.map((id) => tree.nodes[id].p))
  const nodes = []
  present.forEach((a, i) => {
    const g = groups.get(a)
    const ang = (i / present.length) * Math.PI * 2 + Math.PI / 2
    const share = g.p / f.p
    const R = 125
    const c = { x: R * Math.cos(ang), y: R * Math.sin(ang), z: (i % 2 ? 1 : -1) * 18 }
    const mean = (k) => g.list.reduce((s, n) => s + k(n) * n.p, 0) / g.p
    const lw = (n) => Math.log10(n.state.wealth)
    const mw = mean(lw)
    const mf = mean((n) => n.state.fulfil)
    const ms = mean((n) => n.state.stress)
    const spread = 14 + Math.sqrt(share) * 40
    for (const n of g.list) {
      const rel = Math.sqrt(n.p / maxP)
      // Distance from the cluster's heart grows with how different this ending is, and how rare.
      const k = 1 + (1 - rel) * 0.9
      let h = 0
      for (let j = 0; j < n.id.length; j++) h = (h * 31 + n.id.charCodeAt(j)) | 0
      const jx = ((h % 997) / 997) * 2 - 1
      const jy = (((h >> 5) % 991) / 991) * 2 - 1
      const dx = clamp((lw(n) - mw) * 70, -1.4 * spread, 1.4 * spread) + jx * spread * 0.35
      const dy = clamp((n.state.fulfil - mf) * 1.1, -1.4 * spread, 1.4 * spread) + jy * spread * 0.35
      const dz = clamp((n.state.stress - ms) * 1.1, -spread, spread)
      const on = n.id === selected
      const bright = on ? 1 : 0.12 + 0.88 * rel
      nodes.push({
        id: n.id, kind: 'reality', n, x: c.x + dx * k, y: c.y + dy * k, z: c.z + dz * k,
        color: on ? PATH : dim(colorOf(n), bright), val: on ? 3 : 0.25 + 3.2 * rel, bright,
      })
    }
    nodes.push({
      id: `gx:${a}`, kind: 'cluster', x: c.x, y: c.y, z: c.z, val: 0.01, color: '#000000', pick: g.top.id,
      label: `${ARCHETYPES[a].name} · ${Math.round(share * 100)}%`, archetype: a, share, count: g.list.length,
      labelY: spread * 1.9 + 8,
    })
  })
  return { nodes, links: [], decor: null, flat: false }
}

// ---------- timeline lanes ----------

export function buildLanes({ tree, ids, focus }) {
  const { f, leaves, depths } = scope(tree, ids, focus)
  const col = columns(depths)
  const lanes = new Map()
  for (const id of leaves) {
    const leaf = tree.nodes[id]
    const lane = lanes.get(leaf.archetype) ?? { archetype: leaf.archetype, p: 0, count: 0, steps: new Map(), top: leaf }
    lane.p += leaf.p
    if (leaf.p > lane.top.p) lane.top = leaf
    lane.count += 1
    const path = pathTo(tree, id)
    for (const nid of path) {
      const n = tree.nodes[nid]
      if (n.depth <= f.depth) continue
      const step = lane.steps.get(n.depth) ?? new Map()
      const add = (key, label, trap) => {
        const e = step.get(key) ?? { key, label, trap, p: 0, top: leaf }
        e.p += leaf.p
        if (leaf.p > e.top.p) e.top = leaf
        step.set(key, e)
      }
      add(`e:${n.event.id}`, n.event.label, false)
      for (const t of n.notes) add(`t:${t.label}`, t.label, true)
      lane.steps.set(n.depth, step)
    }
    lanes.set(leaf.archetype, lane)
  }
  const present = ARCHETYPE_ORDER.filter((a) => lanes.has(a))
  const GAP = 50
  const laneY = Object.fromEntries(present.map((a, i) => [a, ((present.length - 1) / 2 - i) * GAP]))
  const nodes = []
  const links = []
  const short = (s) => (s.length > 30 ? s.slice(0, 29) + '…' : s)
  for (const a of present) {
    const lane = lanes.get(a)
    const color = ARCHETYPES[a].color
    const headId = `ln:${a}`
    nodes.push({
      id: headId, kind: 'laneHead', x: col[f.depth] - 4, y: laneY[a], z: 0, val: 2.2, color,
      label: `${ARCHETYPES[a].name} · ${Math.round((lane.p / f.p) * 100)}%`, archetype: a, share: lane.p / f.p, count: lane.count,
      pick: lane.top.id,
    })
    let prev = headId
    for (const d of depths.slice(1)) {
      const step = [...(lane.steps.get(d)?.values() ?? [])]
      const evs = step.filter((e) => !e.trap).sort((x, y) => y.p - x.p).slice(0, 2)
      const traps = step.filter((e) => e.trap && e.p / lane.p >= 0.05).sort((x, y) => y.p - x.p).slice(0, 1)
      evs.forEach((e, i) => {
        const rel = e.p / lane.p
        const id = `ln:${a}:${d}:${e.key}`
        nodes.push({
          id, kind: 'lane', x: col[d], y: laneY[a] - i * 11, z: 0, val: 0.5 + rel * 6,
          color: dim(color, i === 0 ? 1 : 0.45), label: i === 0 ? `${short(e.label)} · ${Math.round(rel * 100)}%` : null,
          full: e.label, rel, lane: a, when: tree.labels[d], pick: e.top.id,
        })
        if (i === 0) {
          links.push({ source: prev, target: id, color: dim(color, 0.7), width: 0.6 + rel * 2.5, kind: 'lane' })
          prev = id
        }
      })
      for (const t of traps) {
        const rel = t.p / lane.p
        nodes.push({
          id: `ln:${a}:${d}:${t.key}`, kind: 'lane', trap: true, x: col[d] + 6, y: laneY[a] + 11, z: 0, val: 0.8 + rel * 3,
          color: '#ff4d5e', label: `⚠ ${short(t.label)}`, full: t.label, rel, lane: a, when: tree.labels[d], pick: t.top.id,
        })
      }
    }
  }
  const decor = () => {
    const g = new THREE.Group()
    for (const a of present) {
      const pts = [new THREE.Vector3(col[f.depth] - 10, laneY[a] - 20, -2), new THREE.Vector3(col[depths.at(-1)] + 40, laneY[a] - 20, -2)]
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x262e44 })))
    }
    const bottom = -((present.length - 1) / 2) * GAP - 30
    for (const d of depths) g.add(sprite(tree.labels[d], 4.2, '#7f8aa3', new THREE.Vector3(col[d], bottom, 0)))
    return g
  }
  return { nodes, links, decor, flat: true }
}
