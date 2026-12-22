// The layout engine: which shape fits the question being asked, two shapes built
// for questions the other views answer poorly, and the anti-clutter rules every
// shape shares.
//
//   routeView      - the question you are asking -> the view that answers it
//   outness        - how far out on the Possibilities sphere an ending sits
//   possibilities  - a Fibonacci sphere: every ending on an evenly spread lattice,
//                    likely ones near the core, long shots and wild swings on the
//                    outer shell, each kind of ending its own band
//   compare        - a bipolar constellation: your directions at the poles, every
//                    kind of ending pulled toward the direction that makes it likelier.
//                    With fewer than two directions it weighs the trade-off between
//                    material upside and wellbeing instead.
//   separate       - no two nodes overlap, whatever the sliders say
//   boxOf          - the bounding box of a layout, for keeping it framed
//
// Positions come from the simulation, never from the sliders directly: a slider
// changes the realities, and the shape follows what the realities do.
import * as THREE from 'three'
import SpriteText from 'three-spritetext'
import { ARCHETYPES, ARCHETYPE_ORDER } from './engine.js'
import { dim } from './views.js'
import { DIR_COLORS } from './variables.js'

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const colorOf = (n) => ARCHETYPES[n.archetype].color
const PATH = '#ffffff'

function hash(id) {
  let h = 7
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return h
}
// A steady pseudo-random number in [-1, 1) for an id, so layouts never flicker.
const noise = (id, k = 0) => (((hash(id) >> k) % 1000) + 1000) % 1000 / 500 - 1

function sprite(text, h, color, at) {
  const s = new SpriteText(text)
  s.textHeight = h
  s.color = color
  s.position.copy(at)
  return s
}

// The endings below the focus.
function endings(tree, ids, focus) {
  const prefix = focus + '.'
  const inside = ids.filter((id) => id === focus || id.startsWith(prefix))
  const maxDepth = Math.max(...inside.map((id) => tree.nodes[id].depth))
  return { f: tree.nodes[focus], leaves: inside.filter((id) => tree.nodes[id].depth === maxDepth).map((id) => tree.nodes[id]) }
}

// ---------- the router ----------
// The questions themselves live in insights.js, so the menu and the answer cards
// use the same words. Each question opens the view that answers it best.

export const ROUTE = {
  story: 'mindmap', likely: 'honeycomb', spread: 'possibilities', compare: 'compare', time: 'strands',
  decided: 'coral', why: 'web', pressure: 'terrain', chaos: 'fractal',
}

export function routeView(question, tree) {
  if (ROUTE[question]) return ROUTE[question]
  return tree.directions.length >= 2 ? 'compare' : 'mindmap'
}

// How far out on the Possibilities sphere an ending sits, 0 (core) to 1 (shell):
// unlikely and volatile endings sit far out, likely and steady ones near the core.
export function outness(leaves) {
  const maxP = Math.max(1e-12, ...leaves.map((n) => n.p))
  const maxVol = Math.max(1e-6, ...leaves.map((n) => n.vol))
  return (n) => clamp(0.72 * (1 - Math.sqrt(n.p / maxP)) + 0.28 * (n.vol / maxVol), 0, 1)
}

// ---------- possibilities: the Fibonacci sphere ----------

const R_CORE = 38
const R_SHELL = 132

export function buildPossibilities({ tree, ids, focus, selected, phone }) {
  const { f, leaves } = endings(tree, ids, focus)
  if (!leaves.length || (leaves.length === 1 && leaves[0].id === focus)) {
    return { nodes: [{ id: focus, kind: 'reality', n: f, x: 0, y: 0, z: 0, color: '#e8ecf5', val: 3, bright: 1 }], links: [], decor: null }
  }
  const maxP = Math.max(...leaves.map((n) => n.p))
  const far = outness(leaves)
  // The commonest kind of ending takes the top of the sphere (the primary vector),
  // the rarest the bottom; within a band, likelier endings come first.
  const share = {}
  for (const n of leaves) share[n.archetype] = (share[n.archetype] ?? 0) + n.p
  const order = ARCHETYPE_ORDER.filter((a) => share[a]).sort((a, b) => share[b] - share[a])
  const sorted = [...leaves].sort((a, b) => order.indexOf(a.archetype) - order.indexOf(b.archetype) || b.p - a.p)
  const N = sorted.length
  const golden = Math.PI * (3 - Math.sqrt(5))
  const nodes = []
  const band = {}
  sorted.forEach((n, i) => {
    const y = 1 - (2 * (i + 0.5)) / N
    const ring = Math.sqrt(1 - y * y)
    const phi = i * golden
    const rel = Math.sqrt(n.p / maxP)
    const r = R_CORE + (R_SHELL - R_CORE) * far(n)
    const on = n.id === selected
    const bright = on ? 1 : 0.14 + 0.86 * rel
    nodes.push({
      id: n.id, kind: 'reality', n, x: r * ring * Math.cos(phi), y: r * y, z: r * ring * Math.sin(phi),
      color: on ? PATH : dim(colorOf(n), bright), val: on ? 3 : 0.25 + 3.2 * rel, bright,
    })
    const b = band[n.archetype] ?? { y0: y, y1: y, count: 0, p: 0, top: n }
    b.y1 = y
    b.count += 1
    b.p += n.p
    if (n.p > b.top.p) b.top = n
    band[n.archetype] = b
  })
  nodes.push({ id: focus, kind: 'reality', n: f, x: 0, y: 0, z: 0, color: '#e8ecf5', val: 3, bright: 1, pin: true })
  // Each band named at its middle latitude, just outside the shell.
  for (const a of order) {
    const b = band[a]
    const y = (b.y0 + b.y1) / 2
    const R = R_SHELL + 34
    nodes.push({
      id: `ps:${a}`, kind: 'cluster', archetype: a, x: Math.sqrt(1 - y * y) * R, y: y * R, z: 0, val: 0.01, color: '#000000',
      label: `${ARCHETYPES[a].name} · ${Math.round((b.p / f.p) * 100)}%`, share: b.p / f.p, count: b.count, pick: b.top.id, labelY: 0,
    })
  }
  const links = selected !== focus && nodes.some((n) => n.id === selected)
    ? [{ source: focus, target: selected, color: PATH, width: 0.8, kind: 'path' }]
    : []
  const decor = () => {
    const g = new THREE.Group()
    const ring = (r, rot, color, opacity) => {
      const pts = []
      for (let i = 0; i <= 96; i++) pts.push(new THREE.Vector3(r * Math.cos((i / 96) * Math.PI * 2), 0, r * Math.sin((i / 96) * Math.PI * 2)))
      const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity }))
      line.rotation.set(...rot)
      g.add(line)
    }
    ring(R_CORE + 12, [0, 0, 0], 0x5aa9ff, 0.35)
    ring(R_SHELL, [0, 0, 0], 0x39425c, 0.5)
    ring(R_SHELL, [Math.PI / 2, 0, 0], 0x262e44, 0.4)
    const h = phone ? 8 : 4
    g.add(sprite(phone ? 'likely · core' : 'likely, steady · near the core', h, '#7fb8ff', new THREE.Vector3(0, -6, R_CORE + 14)))
    g.add(sprite(phone ? 'long shots · shell' : 'long shots, wild swings · outer shell', h, '#7f8aa3', new THREE.Vector3(0, -6, R_SHELL + 6)))
    return g
  }
  return { nodes, links, decor, camera: { x: 0.55, y: 0.35, z: 1 } }
}

// ---------- compare: the bipolar constellation ----------

const POLE_R = 160

// Where each pole sits: two face each other along x; three to five ring the
// middle, so every ending is pulled by all of them at once.
function polePositions(k) {
  if (k === 2) return [{ x: -POLE_R, z: 0 }, { x: POLE_R, z: 0 }]
  return Array.from({ length: k }, (_, i) => {
    const a = Math.PI + (i / k) * Math.PI * 2
    return { x: POLE_R * Math.cos(a), z: POLE_R * Math.sin(a) }
  })
}

export function buildCompare(args) {
  const { tree, focus, phone } = args
  // Directions split at the first step, so they can only be compared from Now.
  const data = tree.directions.length >= 2 && tree.nodes[focus].depth === 0 ? compareDirections(args) : compareTradeoff(args)
  return phone ? upright(data) : data
}

// A phone is tall and narrow, so stand the constellation on end: the first pole
// at the top, the second at the bottom, and what ran up the page runs across it.
function upright(data) {
  const turn = (o) => {
    const { x, y } = o
    o.x = y
    o.y = -x
  }
  for (const n of data.nodes) if (n.kind !== 'axis') turn(n)
  for (const n of data.nodes.filter((n) => n.kind === 'axis')) {
    n.x = 0
    n.y = n.id === 'cmp:axis' ? POLE_R + 52 : -POLE_R - 52
    if (n.short) n.label = n.short
  }
  const decor = data.decor
  return {
    ...data,
    camera: { x: 0, y: 0, z: 1 },
    decor: decor && (() => {
      const g = decor()
      // The same quarter turn as the nodes: (x, y) -> (y, -x).
      g.rotation.z = -Math.PI / 2
      return g
    }),
  }
}

function compareDirections({ tree, ids, focus, selected }) {
  const { f, leaves } = endings(tree, ids, focus)
  const k = tree.directions.length
  const poles = polePositions(k)
  const dirP = Array(k).fill(0)
  for (const n of leaves) if (n.direction != null) dirP[n.direction] += n.p
  // Endings of the same kind and about the same upside form one star.
  const bins = new Map()
  for (const n of leaves) {
    if (n.direction == null) continue
    const key = `${n.archetype}:${Math.round(Math.log10(n.state.wealth) * 3)}`
    const b = bins.get(key) ?? { key, archetype: n.archetype, m: Array(k).fill(0), p: 0, lw: 0, fulfil: 0, stress: 0, top: n, count: 0 }
    b.m[n.direction] += n.p
    b.p += n.p
    b.lw += Math.log10(n.state.wealth) * n.p
    b.fulfil += n.state.fulfil * n.p
    b.stress += n.state.stress * n.p
    b.count += 1
    if (n.p > b.top.p) b.top = n
    bins.set(key, b)
  }
  const nodes = []
  const links = []
  const maxP = Math.max(...[...bins.values()].map((b) => b.p))
  poles.forEach((pos, i) => {
    const mine = leaves.filter((n) => n.direction === i)
    const by = {}
    for (const n of mine) by[n.archetype] = (by[n.archetype] ?? 0) + n.p
    const top = ARCHETYPE_ORDER.filter((a) => by[a]).sort((a, b) => by[b] - by[a])[0]
    const best = mine.reduce((a, n) => (!a || n.p > a.p ? n : a), null)
    nodes.push({
      id: `cmp:pole:${i}`, kind: 'pole', direction: i, dirId: `${tree.rootId}.${i}`, x: pos.x, y: 0, z: pos.z, val: 5,
      color: DIR_COLORS[i % DIR_COLORS.length], label: tree.directions[i],
      summary: top ? `mostly ${ARCHETYPES[top].name} (${Math.round((by[top] / Math.max(dirP[i], 1e-9)) * 100)}%)` : '',
      byArchetype: Object.fromEntries(Object.entries(by).map(([a, p]) => [a, p / Math.max(dirP[i], 1e-9)])), pick: best?.id, pin: true,
    })
  })
  for (const b of bins.values()) {
    // How likely this kind of ending is under each direction, as if every direction
    // were equally favoured; the star sits at the weighted middle of the poles.
    const given = b.m.map((m, i) => (dirP[i] > 0 ? m / dirP[i] : 0))
    const tot = given.reduce((a, x) => a + x, 0) || 1
    const aff = given.map((x) => x / tot)
    const x = aff.reduce((s, a, i) => s + a * poles[i].x, 0) * 0.86
    const z = aff.reduce((s, a, i) => s + a * poles[i].z, 0) * 0.86 + (k === 2 ? noise(b.key, 3) * 14 : 0)
    const lw = b.lw / b.p
    const rel = Math.sqrt(b.p / maxP)
    const on = b.top.id === selected
    const bright = on ? 1 : 0.2 + 0.8 * rel
    const id = `cmp:${b.key}`
    nodes.push({
      id, kind: 'cmpBin', spawn: b.top.id, x, y: clamp(lw, -1.6, 2.2) * 62, z,
      color: on ? PATH : dim(ARCHETYPES[b.archetype].color, bright), val: 0.5 + 7 * rel, bright,
      archetype: b.archetype, aff, share: b.p / f.p, count: b.count, wealth: 10 ** lw, fulfil: b.fulfil / b.p, stress: b.stress / b.p, pick: b.top.id,
    })
    aff.forEach((a, i) => {
      if (a < 0.12) return
      links.push({
        source: id, target: `cmp:pole:${i}`, kind: 'pull', strength: a,
        color: dim(DIR_COLORS[i % DIR_COLORS.length], 0.12 + 0.55 * a * rel), width: 0.15 + 1.6 * a * rel,
      })
    })
  }
  const names = tree.directions
  nodes.push({
    id: 'cmp:axis', kind: 'axis', x: 0, y: 2.2 * 62 + 26, z: 0, val: 0.01, color: '#000000', pin: true,
    label: k === 2 ? `← likelier with ${names[0]} · either way · likelier with ${names[1]} →` : 'Each ending sits nearest the direction that makes it likeliest',
    short: k === 2 ? `↑ likelier with ${names[0]} · ↓ with ${names[1]}` : 'Nearest the direction that makes it likeliest',
  })
  const decor = () => {
    const g = new THREE.Group()
    const mat = new THREE.LineBasicMaterial({ color: 0x262e44, transparent: true, opacity: 0.7 })
    const top = 2.2 * 62
    const bottom = -1.6 * 62
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, bottom, 0), new THREE.Vector3(0, top, 0)]), mat))
    ;[[0.1, '×0.1'], [1, '×1'], [10, '×10'], [100, '×100']].forEach(([w, t]) => g.add(sprite(t, 3.6, '#5f6880', new THREE.Vector3(-8, Math.log10(w) * 62, 0))))
    return g
  }
  return { nodes, links, decor, camera: { x: 0, y: 0.25, z: 1 }, compare: 'directions' }
}

// With nothing to pit against each other, weigh the trade-off inside the realities:
// material upside against wellbeing. Up = good on both, down = poor on both.
function compareTradeoff({ tree, ids, focus, selected, metric }) {
  const { f, leaves } = endings(tree, ids, focus)
  const maxP = Math.max(...leaves.map((n) => n.p))
  const nodes = [
    { id: 'cmp:pole:up', kind: 'pole', x: -POLE_R, y: 0, z: 0, val: 5, color: '#ffc53d', label: `More ${metric.toLowerCase()}`, summary: 'material upside', pin: true },
    { id: 'cmp:pole:well', kind: 'pole', x: POLE_R, y: 0, z: 0, val: 5, color: '#2fe0b0', label: 'More wellbeing', summary: 'fulfilment, low stress', pin: true },
  ]
  // Scored against this map's own spread, so the realities fill the space between the poles.
  const score = leaves.map((n) => ({
    n,
    u: Math.log10(n.state.wealth),
    w: n.state.fulfil - n.state.stress,
  }))
  const tot = leaves.reduce((a, n) => a + n.p, 0)
  const stat = (k) => {
    const m = score.reduce((a, s) => a + s[k] * s.n.p, 0) / tot
    const sd = Math.sqrt(score.reduce((a, s) => a + (s[k] - m) ** 2 * s.n.p, 0) / tot) || 1
    return (x) => (x - m) / sd
  }
  const zu = stat('u')
  const zw = stat('w')
  for (const { n, u, w } of score) {
    const a = zu(u)
    const b = zw(w)
    const rel = Math.sqrt(n.p / maxP)
    const on = n.id === selected
    const bright = on ? 1 : 0.14 + 0.86 * rel
    nodes.push({
      id: n.id, kind: 'reality', n, x: clamp((b - a) / 3, -1, 1) * POLE_R * 0.86, y: clamp((a + b) / 5.5, -1, 1) * 130, z: noise(n.id, 2) * 26,
      color: on ? PATH : dim(colorOf(n), bright), val: on ? 3 : 0.25 + 3.2 * rel, bright,
    })
  }
  nodes.push(
    { id: 'cmp:axis', kind: 'axis', x: 0, y: 150, z: 0, val: 0.01, color: '#000000', pin: true, label: `← trades wellbeing for ${metric.toLowerCase()} · balanced · trades ${metric.toLowerCase()} for wellbeing →`, short: `↑ more ${metric.toLowerCase()} · ↓ more wellbeing` },
    { id: 'cmp:axis2', kind: 'axis', dim: true, x: 0, y: -150, z: 0, val: 0.01, color: '#000000', pin: true, label: 'compared with the typical reality here · higher = better on both · lower = worse on both', short: 'right = better on both · left = worse' },
  )
  return { nodes, links: [], decor: null, camera: { x: 0, y: 0.2, z: 1 }, compare: 'tradeoff', fromDirection: tree.nodes[focus].depth > 0 && tree.directions.length >= 2 }
}

// ---------- anti-clutter ----------

// Nodes are spheres of radius relSize * cbrt(val). Push apart any two that touch,
// a few passes on a grid so it stays quick at 1,000+ nodes. Labels (tiny val)
// and pinned nodes never move; everything else keeps its place as closely as it can.
export function separate(nodes, { relSize = 2.4, gap = 0.8, passes = 10 } = {}) {
  const solid = nodes.filter((n) => (n.val ?? 1) >= 0.05 && !n.cell)
  const N = solid.length
  if (N < 2) return nodes
  const X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N), R = new Float64Array(N)
  const mob = new Uint8Array(N)
  let maxR = 0
  solid.forEach((n, i) => {
    X[i] = n.x; Y[i] = n.y; Z[i] = n.z
    R[i] = relSize * Math.cbrt(n.val ?? 1)
    mob[i] = !n.pin && (n.kind === 'reality' || n.kind === 'cmpBin') ? 1 : 0
    maxR = Math.max(maxR, R[i])
  })
  const size = 2 * maxR + gap
  const key = (cx, cy, cz) => ((cx * 73856093) ^ (cy * 19349663) ^ (cz * 83492791)) | 0
  const cx = new Int32Array(N), cy = new Int32Array(N), cz = new Int32Array(N)
  for (let pass = 0; pass < passes; pass++) {
    const grid = new Map()
    for (let i = 0; i < N; i++) {
      cx[i] = Math.floor(X[i] / size); cy[i] = Math.floor(Y[i] / size); cz[i] = Math.floor(Z[i] / size)
      const k = key(cx[i], cy[i], cz[i])
      const list = grid.get(k)
      if (list) list.push(i)
      else grid.set(k, [i])
    }
    let moved = false
    for (let i = 0; i < N; i++) {
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++) {
            const list = grid.get(key(cx[i] + dx, cy[i] + dy, cz[i] + dz))
            if (!list) continue
            for (const j of list) {
              if (j <= i || (!mob[i] && !mob[j])) continue
              let vx = X[j] - X[i], vy = Y[j] - Y[i], vz = Z[j] - Z[i]
              const min = R[i] + R[j] + gap
              if (vx > min || vx < -min || vy > min || vy < -min || vz > min || vz < -min) continue
              let d = Math.sqrt(vx * vx + vy * vy + vz * vz)
              if (d >= min) continue
              if (d < 1e-6) {
                // Exactly on top of each other: part them along a steady direction.
                const id = solid[j].id
                vx = noise(id, 1); vy = noise(id, 4); vz = noise(id, 7)
                d = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1
              }
              const push = (1.15 * (min - Math.min(d, min))) / d
              const si = mob[i] && mob[j] ? 0.5 : mob[i] ? 1 : 0
              const sj = mob[i] && mob[j] ? 0.5 : mob[j] ? 1 : 0
              X[i] -= vx * push * si; Y[i] -= vy * push * si; Z[i] -= vz * push * si
              X[j] += vx * push * sj; Y[j] += vy * push * sj; Z[j] += vz * push * sj
              moved = true
            }
          }
    }
    if (!moved) break
  }
  solid.forEach((n, i) => {
    n.x = X[i]; n.y = Y[i]; n.z = Z[i]
  })
  return nodes
}

// The box around where nodes are heading.
export function boxOf(nodes) {
  if (!nodes.length) return null
  const lo = { x: Infinity, y: Infinity, z: Infinity }
  const hi = { x: -Infinity, y: -Infinity, z: -Infinity }
  for (const n of nodes) {
    const x = n.tx ?? n.x, y = n.ty ?? n.y, z = n.tz ?? n.z
    if (!Number.isFinite(x + y + z)) continue
    lo.x = Math.min(lo.x, x); lo.y = Math.min(lo.y, y); lo.z = Math.min(lo.z, z)
    hi.x = Math.max(hi.x, x); hi.y = Math.max(hi.y, y); hi.z = Math.max(hi.z, z)
  }
  if (!Number.isFinite(lo.x)) return null
  const center = { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2, z: (lo.z + hi.z) / 2 }
  return { center, radius: Math.max(20, Math.hypot(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) / 2) }
}

// Has the shape grown, shrunk or moved enough that it needs reframing?
export function boxChanged(a, b) {
  if (!a || !b) return true
  const shift = Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y, a.center.z - b.center.z)
  return Math.abs(a.radius - b.radius) / a.radius > 0.2 || shift / a.radius > 0.2
}
