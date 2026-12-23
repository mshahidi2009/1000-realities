// Turns a tree of realities into what the 3D map draws, for each view:
//   strands - similar realities bundled into one glowing strand per archetype per step
//   all     - every reality, dimmed by how unlikely it is (fog of war)
//   cone    - the cone of plausibility (drawn separately) plus the selected path
//   web     - the causal web: what drives what (see causalWeb in engine.js)
import * as THREE from 'three'
import { ARCHETYPES, pathTo } from './engine.js'

export const BG = '#05070d'
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

// ---------- axes ----------
// X: time. The steps the tree grows at (Now, then 5%, 10%, 20%, 50% and 100% of
// the horizon) sit in evenly spaced columns, so early moments are not squeezed
// together; times in between are placed proportionally within their column gap.
export const X_HALF = 170
const T_KNOTS = [0, 0.05, 0.1, 0.2, 0.5, 1]
export const X = (t, h) => {
  const f = clamp(t / h, 0, 1)
  let i = 1
  while (i < T_KNOTS.length - 1 && f > T_KNOTS[i]) i++
  const u = (f - T_KNOTS[i - 1]) / (T_KNOTS[i] - T_KNOTS[i - 1])
  return ((i - 1 + u) / (T_KNOTS.length - 1)) * 2 * X_HALF - X_HALF
}
// Y: material upside, log scale.
export const Y = (w) => clamp(Math.log10(w), -1.6, 2.2) * 78

export const Z_MODES = {
  fulfil: { name: 'Fulfilment', axis: 'Fulfilment & autonomy →' },
  stress: { name: 'Stress', axis: 'Stress load →' },
  prob: { name: 'Likelihood', axis: 'More likely →' },
  risk: { name: 'Risk', axis: 'Volatility (risk) →' },
}

// Z depends on the chosen depth lens.
export function makeZ(tree, mode) {
  const perDepth = {}
  for (const n of Object.values(tree.nodes)) perDepth[n.depth] = (perDepth[n.depth] ?? 0) + 1
  return (n) => {
    if (mode === 'stress') return (n.state.stress - 50) * 2.2
    if (mode === 'prob') return clamp(Math.log10(n.p * perDepth[n.depth]) * 60, -110, 110)
    if (mode === 'risk') return clamp(n.vol * 160 - 80, -110, 110)
    return (n.state.fulfil - 50) * 2.2
  }
}

function jitter(id, k) {
  let h = k
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return ((h % 1000) / 1000) * 6 - 3
}

function positionOf(tree, n, zf, withJitter = true, lanes = null) {
  // With directions, each one gets its own horizontal band; upside is read within the band.
  const y = lanes ? lanes.y(n) : Y(n.state.wealth)
  return {
    x: X(n.t, tree.horizon),
    y: y + (withJitter ? jitter(n.id, lanes ? 4 : 7) : 0),
    z: zf(n) + (withJitter ? jitter(n.id, 13) : 0),
  }
}

// One band per direction, top to bottom in the order the user listed them.
export const LANE_GAP = 220
export const LANE_IN = 0.38 // how much of the upside scale a band uses
export function directionLanes(tree) {
  const k = tree.directions?.length ?? 0
  if (!k) return null
  const mid = (i) => ((k - 1) / 2 - i) * LANE_GAP
  return {
    k,
    mid,
    y: (n) => (n.direction == null ? 0 : mid(n.direction) + Y(n.state.wealth) * LANE_IN),
  }
}

// A colour faded toward the background: brightness 1 = full colour (and full
// glow), 0 = invisible. The bloom only lights bright colours, so the glow
// follows probability.
const dimCache = new Map()
const bgColor = new THREE.Color(BG)
export function dim(hex, b) {
  const k = `${hex}:${Math.round(clamp(b, 0, 1) * 40)}`
  let out = dimCache.get(k)
  if (!out) {
    out = `#${new THREE.Color(hex).lerp(bgColor, 1 - Math.round(clamp(b, 0, 1) * 40) / 40).getHexString()}`
    dimCache.set(k, out)
  }
  return out
}

const colorOf = (n) => ARCHETYPES[n.archetype].color
const PATH = '#ffffff'

// ---------- tree views ----------

// strand: a clicked strand (bundle id) in Strands view. Every reality that passes through
// it lights up, from Now to its ending; the rest of the map dims.
export function buildTreeView({ tree, ids, focus, selected, zMode, mode, strand }) {
  const zf = makeZ(tree, zMode)
  const lanes = mode === 'cone' ? null : directionLanes(tree)
  const anc = pathTo(tree, focus)
  const ancSet = new Set(anc)
  const sel = pathTo(tree, selected).filter((id) => ids.includes(id))
  const selSet = new Set(sel)
  const nodes = new Map()
  const links = []

  const addReality = (id, bright, val) => {
    if (nodes.has(id)) return
    const n = tree.nodes[id]
    nodes.set(id, { id, kind: 'reality', n, ...positionOf(tree, n, zf, true, lanes), color: dim(colorOf(n), bright), val, bright })
  }
  const chain = (list, color, width) => {
    for (let i = 1; i < list.length; i++) links.push({ source: list[i - 1], target: list[i], color, width, kind: 'path' })
  }

  if (mode === 'all') {
    const maxP = {}
    for (const id of ids) {
      const n = tree.nodes[id]
      maxP[n.depth] = Math.max(maxP[n.depth] ?? 0, n.p)
    }
    for (const id of ids) {
      const n = tree.nodes[id]
      const rel = Math.sqrt(n.p / maxP[n.depth])
      const on = selSet.has(id) || ancSet.has(id)
      const bright = on ? 1 : 0.07 + 0.93 * rel
      addReality(id, bright, n.depth === 0 ? 4 : on ? 3 : 0.3 + 3.5 * rel)
      const parent = n.parent
      if (parent && ids.includes(parent)) {
        links.push({
          source: parent,
          target: id,
          color: on && selSet.has(parent) ? PATH : dim(colorOf(n), bright * 0.9),
          width: on && selSet.has(parent) ? 1.6 : 0.08 + 2.2 * rel * rel,
          kind: 'reality',
        })
      }
    }
    addLaneLabels(tree, nodes, lanes, ids)
    return { nodes: [...nodes.values()], links }
  }

  // Strands and cone both start from the path down to the focus and the selected path.
  anc.forEach((id) => addReality(id, 1, tree.nodes[id].depth === 0 ? 4 : 2.5))
  chain(anc, PATH, 1.4)

  // In Cone view the same bundles are drawn as small dots, so there is something to click.
  let yScale = 1
  if (mode === 'strands' || mode === 'cone') {
    const cone = mode === 'cone'
    const base = tree.nodes[focus].p
    const bundles = new Map()
    const keyOf = (id) => (ancSet.has(id) ? id : `b:${tree.nodes[id].depth}:${lanes ? tree.nodes[id].direction : ''}:${tree.nodes[id].archetype}`)
    for (const id of ids) {
      if (ancSet.has(id)) continue
      const n = tree.nodes[id]
      const key = keyOf(id)
      let b = bundles.get(key)
      if (!b) {
        b = { id: key, depth: n.depth, archetype: n.archetype, direction: lanes ? n.direction : null, p: 0, count: 0, sx: 0, sy: 0, sz: 0, top: n }
        bundles.set(key, b)
      }
      const pos = positionOf(tree, n, zf, false, lanes)
      b.p += n.p
      b.count += 1
      b.sx += pos.x * n.p
      b.sy += pos.y * n.p
      b.sz += pos.z * n.p
      if (n.p > b.top.p) b.top = n
    }
    // The lit strand: the realities in the clicked bundle, everything they grew from and everything they grow into.
    let lit = null
    if (!cone && strand && bundles.has(strand)) {
      const members = new Set(ids.filter((id) => !ancSet.has(id) && keyOf(id) === strand))
      lit = new Set()
      for (const id of ids) {
        for (let cur = id; cur; cur = tree.nodes[cur]?.parent) {
          if (members.has(cur)) {
            lit.add(id)
            break
          }
        }
      }
      for (const m of members) for (let cur = m; cur; cur = tree.nodes[cur]?.parent) lit.add(cur)
      for (const b of bundles.values()) b.litP = 0
      for (const id of ids) if (lit.has(id) && !ancSet.has(id)) bundles.get(keyOf(id)).litP += tree.nodes[id].p
    }
    const maxShare = {}
    for (const b of bundles.values()) maxShare[b.depth] = Math.max(maxShare[b.depth] ?? 0, b.p)
    for (const b of bundles.values()) {
      const share = b.p / base
      const bright = lit
        ? b.id === strand ? 1 : b.litP ? 0.4 + 0.6 * Math.sqrt(b.litP / b.p) : 0.08
        : (cone ? 0.45 : 1) * (0.3 + 0.7 * Math.sqrt(b.p / maxShare[b.depth]))
      nodes.set(b.id, {
        id: b.id, kind: 'bundle', b: { ...b, share },
        x: b.sx / b.p, y: b.sy / b.p, z: b.sz / b.p,
        color: dim(ARCHETYPES[b.archetype].color, bright), val: cone ? 0.8 + share * 12 : 1 + share * 26, bright,
        lit: lit ? b.id === strand ? 'focus' : b.litP > 0 : undefined,
      })
    }
    if (!cone) yScale = spreadHeight(nodes, lanes)
    if (!cone) declutter(nodes)
    // Labels for the strands at the horizon: nudge apart any that would overlap (within each band).
    const allEnds = [...nodes.values()].filter((nd) => nd.kind === 'bundle' && nd.b.depth === tree.steps.length - 1)
    for (const lane of new Set(allEnds.map((nd) => nd.b.direction))) {
      const ends = allEnds.filter((nd) => nd.b.direction === lane).sort((p, q) => q.y - p.y)
      let lastY = Infinity
      for (const nd of ends) {
        const want = Math.min(nd.y, lastY - 10)
        nd.labelDy = want - nd.y
        lastY = want
      }
    }
    // One link per (strand -> strand), as thick as the share of realities flowing along it.
    const flows = new Map()
    for (const id of cone ? [] : ids) {
      if (ancSet.has(id)) continue
      const n = tree.nodes[id]
      if (!n.parent || !ids.includes(n.parent)) continue
      const k = `${keyOf(n.parent)}>${keyOf(id)}`
      const f = flows.get(k) ?? { source: keyOf(n.parent), target: keyOf(id), p: 0, litP: 0, archetype: n.archetype }
      f.p += n.p
      if (lit && lit.has(id) && lit.has(n.parent)) f.litP += n.p
      flows.set(k, f)
    }
    const maxFlow = Math.max(...[...flows.values()].map((f) => f.p))
    const maxLit = lit ? Math.max(1e-9, ...[...flows.values()].map((f) => f.litP)) : 0
    for (const f of flows.values()) {
      if (lit) {
        // Lit flows carry only the realities of the clicked strand; the rest fade back.
        const on = f.litP > 0
        links.push({
          source: f.source, target: f.target, kind: 'strand', lit: on,
          color: on ? dim(ARCHETYPES[f.archetype].color, 0.55 + 0.45 * Math.sqrt(f.litP / maxLit)) : dim(ARCHETYPES[f.archetype].color, 0.07),
          width: on ? clamp(Math.sqrt(f.litP / base) * 9, 0.6, 8) : 0.3,
        })
        continue
      }
      const rel = Math.sqrt(f.p / maxFlow)
      links.push({
        source: f.source, target: f.target, kind: 'strand',
        color: dim(ARCHETYPES[f.archetype].color, 0.2 + 0.8 * rel), width: clamp(Math.sqrt(f.p / base) * 9, 0.35, 8),
      })
    }
  }

  // The selected reality's own path, drawn over the strands or cone.
  // With a strand lit, the strand itself is the path: no single reality is drawn over it.
  const own = mode === 'strands' && strand ? [] : sel.filter((id) => !ancSet.has(id))
  own.forEach((id) => addReality(id, 1, 2.5))
  if (own.length) chain([anc.at(-1), ...own], PATH, 1.6)

  if (mode === 'strands') spreadDepth(tree, nodes)
  addLaneLabels(tree, nodes, lanes, ids)
  return { nodes: [...nodes.values()], links, yScale }
}

// Upside is a log scale built for the widest swings, so a typical map uses only
// a sliver of the height and the strands fan out of Now like a closed fan. Stretch
// it (around each direction's band, or around Now) so the strands reach most of
// the height; the axis ticks are drawn with the same stretch, so they stay true.
function spreadHeight(nodes, lanes) {
  const base = (nd) => (lanes && nd.n?.direction != null ? lanes.mid(nd.n.direction) : lanes && nd.b?.direction != null ? lanes.mid(nd.b.direction) : 0)
  const bundles = [...nodes.values()].filter((nd) => nd.kind === 'bundle')
  const maxDev = Math.max(1, ...bundles.map((nd) => Math.abs(nd.y - base(nd))))
  const target = lanes ? LANE_GAP * 0.42 : 165
  const k = clamp(target / maxDev, 1, 3.5)
  for (const nd of nodes.values()) {
    if (nd.kind !== 'bundle' && nd.kind !== 'reality') continue
    const b = base(nd)
    nd.y = b + (nd.y - b) * k
  }
  return k
}

// Strands at the same moment (and in the same direction's band) whose balls would
// touch are pushed apart vertically, just enough to leave a small gap, keeping
// their order and their average height.
const REL = 2.4 // the map's nodeRelSize: a ball's radius is REL * cbrt(val)
function declutter(nodes) {
  const groups = new Map()
  for (const nd of nodes.values()) {
    if (nd.kind !== 'bundle') continue
    const k = `${nd.b.depth}:${nd.b.direction}`
    groups.set(k, [...(groups.get(k) ?? []), nd])
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue
    list.sort((p, q) => p.y - q.y)
    const mean = list.reduce((a, nd) => a + nd.y, 0) / list.length
    const r = (nd) => REL * Math.cbrt(nd.val)
    for (let i = 1; i < list.length; i++) {
      const min = list[i - 1].y + r(list[i - 1]) + r(list[i]) + 10
      if (list[i].y < min) list[i].y = min
    }
    const shift = mean - list.reduce((a, nd) => a + nd.y, 0) / list.length
    for (const nd of list) nd.y += shift
  }
}

// Bundling averages similar realities together, which pulls every strand towards
// the middle of the depth axis: from the side they all collapse into one flat fan.
// Stretch depth (it has no tick marks to keep true) so the strands use about as
// much room front to back as they do from Now to the horizon.
const DEPTH_REACH = 110
function spreadDepth(tree, nodes) {
  const root = nodes.get(tree.rootId)
  const z0 = root ? root.z : 0
  const all = [...nodes.values()].filter((nd) => nd.kind === 'bundle' || nd.kind === 'reality')
  const maxDev = Math.max(1, ...all.filter((nd) => nd.kind === 'bundle').map((nd) => Math.abs(nd.z - z0)))
  const k = clamp(DEPTH_REACH / maxDev, 1, 5)
  for (const nd of all) nd.z = z0 + (nd.z - z0) * k
}

// A name tag at the start of each direction's band; clicking it selects that direction.
function addLaneLabels(tree, nodes, lanes, ids) {
  if (!lanes) return
  const x = X(tree.steps[1], tree.horizon) - 6
  tree.directions.forEach((label, i) => {
    const dirId = `${tree.rootId}.${i}`
    if (!ids.includes(dirId)) return
    nodes.set(`lane:${i}`, {
      id: `lane:${i}`, kind: 'dirLane', direction: i, label, x, y: lanes.mid(i) + 58, z: 0, val: 0.01, color: '#000000', pick: dirId,
    })
  })
}

// ---------- cone of plausibility ----------
// Per time step: the middle 80% of realities (10th to 90th percentile,
// weighted by probability) in upside and in depth, plus the median.

function quantiles(items, f) {
  const sorted = [...items].sort((a, b) => a.v - b.v)
  const total = sorted.reduce((a, x) => a + x.w, 0)
  return f.map((q) => {
    let acc = 0
    for (const x of sorted) {
      acc += x.w
      if (acc >= q * total) return x.v
    }
    return sorted.at(-1).v
  })
}

export function coneStats({ tree, ids, zMode }) {
  const zf = makeZ(tree, zMode)
  const byDepth = new Map()
  for (const id of ids) {
    const n = tree.nodes[id]
    if (!byDepth.has(n.depth)) byDepth.set(n.depth, [])
    byDepth.get(n.depth).push(n)
  }
  return [...byDepth.keys()].sort((a, b) => a - b).map((d) => {
    const list = byDepth.get(d)
    const pos = list.map((n) => ({ ...positionOf(tree, n, zf, false), w: n.p }))
    const [y10, y50, y90] = quantiles(pos.map((p) => ({ v: p.y, w: p.w })), [0.1, 0.5, 0.9])
    const [z10, z50, z90] = quantiles(pos.map((p) => ({ v: p.z, w: p.w })), [0.1, 0.5, 0.9])
    return { x: pos[0].x, y10, y50, y90, z10, z50, z90 }
  })
}

export function coneObject(stats) {
  const group = new THREE.Group()
  if (stats.length < 2) return { group, lines: [] }
  const SEG = 48
  const rings = stats.map((s) => ({
    x: s.x, cy: (s.y10 + s.y90) / 2, cz: (s.z10 + s.z90) / 2,
    ry: Math.max(2, (s.y90 - s.y10) / 2), rz: Math.max(2, (s.z90 - s.z10) / 2),
  }))
  const verts = []
  for (const r of rings) {
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * Math.PI * 2
      verts.push(r.x, r.cy + r.ry * Math.cos(a), r.cz + r.rz * Math.sin(a))
    }
  }
  const index = []
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < SEG; j++) {
      const a = i * SEG + j
      const b = i * SEG + ((j + 1) % SEG)
      const c = (i + 1) * SEG + j
      const d = (i + 1) * SEG + ((j + 1) % SEG)
      index.push(a, c, b, b, c, d)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
  geo.setIndex(index)
  group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: 0x4da3ff, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
  })))
  const ringMat = new THREE.LineBasicMaterial({ color: 0x4da3ff, transparent: true, opacity: 0.35 })
  rings.forEach((r, i) => {
    const pts = []
    for (let j = 0; j <= SEG; j++) {
      const a = (j / SEG) * Math.PI * 2
      pts.push(new THREE.Vector3(r.x, r.cy + r.ry * Math.cos(a), r.cz + r.rz * Math.sin(a)))
    }
    if (i > 0) group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat))
  })
  const line = (key, color, label) => {
    const pts = stats.map((s) => new THREE.Vector3(s.x, s[key], s.z50))
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color })))
    return { label, color, at: pts.at(-1) }
  }
  return {
    group,
    lines: [
      line('y90', 0xffc53d, 'Best case (top 10%)'),
      line('y50', 0x9fd0ff, 'Most likely'),
      line('y10', 0xff4d5e, 'Worst case (bottom 10%)'),
    ],
  }
}

// ---------- causal web ----------

export const WEB_COLORS = { variable: '#ffc53d', event: '#7fb8ff', trap: '#ff4d5e', state: '#2fe0b0', up: '#2fe0b0', down: '#ff4d5e', trapLink: '#b26bff' }

export function webNodeColor(node) {
  if (node.kind === 'archetype') return ARCHETYPES[node.archetype].color
  if (node.kind === 'trap') return node.active ? WEB_COLORS.trap : '#5a3340'
  return WEB_COLORS[node.kind]
}

// Everything upstream and downstream of one node, for highlighting.
export function webNeighbourhood(web, id) {
  const out = new Set([id])
  const walk = (start, forward) => {
    const stack = [start]
    while (stack.length) {
      const cur = stack.pop()
      for (const l of web.links) {
        const s = typeof l.source === 'object' ? l.source.id : l.source
        const t = typeof l.target === 'object' ? l.target.id : l.target
        const [from, to] = forward ? [s, t] : [t, s]
        if (from === cur && !out.has(to)) {
          out.add(to)
          stack.push(to)
        }
      }
    }
  }
  walk(id, true)
  walk(id, false)
  return out
}
