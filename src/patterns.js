// Two of nature's ways of packing complexity into a space you can read:
//   hexagon - a compound eye: endings binned into hex facets on a curved dome.
//             Neighbouring facets are similar realities. Six fixed directions
//             (more and less upside, fulfilment and stress) pull against each
//             other at 120°, so leaning one way means giving up the opposite.
//             The facet you are looking at opens up to show its realities;
//             the rest stay as simple colour.
//   honeycomb - the calm one: every reality one cell, packed with no gaps,
//             six outcomes as six wedges, likeliest at the centre
//   fractal - the tree drawn with one rule repeated at every scale: each
//             reality fans its futures out at a fixed angle and a fixed
//             shrink, so drilling into any branch looks like the whole. The
//             points where the odds split hardest are marked as tipping points.
import * as THREE from 'three'
import SpriteText from 'three-spritetext'
import { ARCHETYPES, ARCHETYPE_ORDER, pathTo } from './engine.js'
import { dim } from './views.js'

const colorOf = (n) => ARCHETYPES[n.archetype].color
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const PATH = '#ffffff'
// Fractal's selected route: a soft blue-white just over the glow threshold, so the
// route stays lit and easy to follow without flaring over the branches around it.
const SOFT_PATH = '#6f9bd6'
const SOFT_END = '#b9c6dc'

function sprite(text, h, color, at) {
  const s = new SpriteText(text)
  s.textHeight = h
  s.color = color
  s.position.copy(at)
  return s
}

function scopeOf(tree, ids, focus) {
  const prefix = focus + '.'
  const inside = ids.filter((id) => id === focus || id.startsWith(prefix))
  const maxDepth = Math.max(...inside.map((id) => tree.nodes[id].depth))
  return { inside, maxDepth, leaves: inside.filter((id) => tree.nodes[id].depth === maxDepth) }
}

// ---------- hexagon: the compound eye ----------

const HS = 11 // facet size (centre to corner)
const SCALE = 36 // world units per standard deviation
const DOME = 240 // radius of the eye's curve
const FOVEA = 1 // rings around the looked-at facet that open up
// Six directions in three opposed pairs, 120° apart.
const AXES = [
  { key: 'wealth', angle: Math.PI / 2 },
  { key: 'fulfil', angle: Math.PI / 2 + (2 * Math.PI) / 3 },
  { key: 'stress', angle: Math.PI / 2 + (4 * Math.PI) / 3 },
]

const hexCenter = (q, r) => ({ x: HS * Math.sqrt(3) * (q + r / 2), y: HS * 1.5 * r })
function hexRound(x, y) {
  const q = ((Math.sqrt(3) / 3) * x - y / 3) / HS
  const r = ((2 / 3) * y) / HS
  let rx = Math.round(q)
  let rz = Math.round(r)
  const ry = Math.round(-q - r)
  const dx = Math.abs(rx - q)
  const dy = Math.abs(ry - (-q - r))
  const dz = Math.abs(rz - r)
  if (dx > dy && dx > dz) rx = -ry - rz
  else if (dy <= dz) rz = -rx - ry
  return [rx, rz]
}
const hexDist = (q1, r1, q2, r2) => (Math.abs(q1 - q2) + Math.abs(r1 - r2) + Math.abs(q1 + r1 - q2 - r2)) / 2
// A point on the flat honeycomb, bent onto the dome (bulging toward the viewer).
function onDome(x, y, lift = 0) {
  const d = Math.hypot(x, y)
  if (d < 1e-6) return new THREE.Vector3(0, 0, lift)
  const th = d / DOME
  const R = DOME + lift
  return new THREE.Vector3((R * Math.sin(th) * x) / d, (R * Math.sin(th) * y) / d, R * Math.cos(th) - DOME)
}

export function buildHex({ tree, ids, focus, selected, metric }) {
  const { leaves } = scopeOf(tree, ids, focus)
  const ends = leaves.map((id) => tree.nodes[id])
  const tot = ends.reduce((a, n) => a + n.p, 0) || 1
  const val = {
    wealth: (n) => Math.log(n.state.wealth),
    fulfil: (n) => n.state.fulfil,
    stress: (n) => n.state.stress,
  }
  const stats = Object.fromEntries(
    AXES.map(({ key }) => {
      const m = ends.reduce((a, n) => a + val[key](n) * n.p, 0) / tot
      const sd = Math.sqrt(ends.reduce((a, n) => a + (val[key](n) - m) ** 2 * n.p, 0) / tot) || 1
      return [key, { m, sd }]
    })
  )
  // Each ending's place on the honeycomb: the sum of the three pulls.
  const bins = new Map()
  for (const n of ends) {
    let x = 0
    let y = 0
    for (const { key, angle } of AXES) {
      const z = clamp((val[key](n) - stats[key].m) / stats[key].sd, -2.6, 2.6)
      x += Math.cos(angle) * z * SCALE
      y += Math.sin(angle) * z * SCALE
    }
    const [q, r] = hexRound(x, y)
    const k = `${q},${r}`
    const b = bins.get(k) ?? { k, q, r, list: [], p: 0, mix: {}, dirs: {} }
    b.list.push(n)
    b.p += n.p
    b.mix[n.archetype] = (b.mix[n.archetype] ?? 0) + n.p
    if (n.direction != null) b.dirs[n.direction] = (b.dirs[n.direction] ?? 0) + n.p
    bins.set(k, b)
  }
  const facets = [...bins.values()]
  for (const b of facets) {
    b.list.sort((x, y) => y.p - x.p)
    b.top = b.list[0]
    b.arch = ARCHETYPE_ORDER.reduce((a, c) => ((b.mix[c] ?? 0) > (b.mix[a] ?? 0) ? c : a))
  }
  const maxP = Math.max(...facets.map((b) => b.p))
  // Where the eye is looking: the facet holding the selected reality, or the middle.
  const look = facets.find((b) => b.list.some((n) => n.id === selected)) ?? null
  const lookAt = look ?? facets.reduce((a, b) => (hexDist(b.q, b.r, 0, 0) < hexDist(a.q, a.r, 0, 0) || (hexDist(b.q, b.r, 0, 0) === hexDist(a.q, a.r, 0, 0) && b.p > a.p) ? b : a))
  const sel = new Set(pathTo(tree, selected))

  const nodes = []
  for (const b of facets) {
    const c = hexCenter(b.q, b.r)
    const rel = Math.sqrt(b.p / maxP)
    const open = hexDist(b.q, b.r, lookAt.q, lookAt.r) <= FOVEA
    b.open = open
    b.rel = rel
    const at = onDome(c.x, c.y, 1.5)
    if (open) {
      // The looked-at facets show their realities: the likeliest in the middle, the rest in a ring.
      const show = b.list.slice(0, 7)
      show.forEach((n, i) => {
        const a = ((i - 1) / 6) * Math.PI * 2 + Math.PI / 6
        const rr = i === 0 ? 0 : HS * 0.5
        const pos = onDome(c.x + rr * Math.cos(a), c.y + rr * Math.sin(a), 3)
        const nrel = Math.sqrt(n.p / b.top.p)
        const on = sel.has(n.id)
        nodes.push({
          id: n.id, kind: 'reality', n, x: pos.x, y: pos.y, z: pos.z,
          color: on ? PATH : dim(colorOf(n), 0.35 + 0.65 * nrel), val: on ? 2.4 : 0.5 + 1.6 * nrel, bright: 1,
        })
      })
    } else {
      nodes.push({
        // A lens over each facet, big enough to click, dim enough to read as glass.
        id: `hx:${b.k}`, kind: 'hex', x: at.x, y: at.y, z: at.z, val: 2.2 + 1.3 * rel,
        color: dim(ARCHETYPES[b.arch].color, 0.18 + 0.5 * rel), pick: b.top.id,
        count: b.list.length, share: b.p / tot, mix: b.mix, dirs: b.dirs, arch: b.arch, top: b.top,
      })
    }
  }

  const maxRing = Math.max(...facets.map((b) => hexDist(b.q, b.r, 0, 0))) + 1
  const holds = (b) => b.list.some((n) => sel.has(n.id))
  const decor = () => {
    const g = new THREE.Group()
    // The bare honeycomb of the eye, every cell out to the rim.
    const grid = []
    const corner = (cx, cy, i, s = HS) => {
      const a = (Math.PI / 3) * i + Math.PI / 6
      return [cx + s * Math.cos(a), cy + s * Math.sin(a)]
    }
    for (let q = -maxRing; q <= maxRing; q++) {
      for (let r = -maxRing; r <= maxRing; r++) {
        if (hexDist(q, r, 0, 0) > maxRing) continue
        const c = hexCenter(q, r)
        for (let i = 0; i < 6; i++) {
          const [x1, y1] = corner(c.x, c.y, i)
          const [x2, y2] = corner(c.x, c.y, i + 1)
          grid.push(onDome(x1, y1), onDome(x2, y2))
        }
      }
    }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(grid), new THREE.LineBasicMaterial({ color: 0x2a3250, transparent: true, opacity: 0.55 })))
    // Filled facets, inset a little so the seams show like a real compound eye.
    for (const b of facets) {
      const c = hexCenter(b.q, b.r)
      const s = HS * 0.9
      const ring = []
      for (let i = 0; i <= 6; i++) {
        const [x, y] = corner(c.x, c.y, i, s)
        ring.push(onDome(x, y, 0.5))
      }
      const centre = onDome(c.x, c.y, 0.5)
      const pos = []
      for (let i = 0; i < 6; i++) pos.push(centre.x, centre.y, centre.z, ring[i].x, ring[i].y, ring[i].z, ring[i + 1].x, ring[i + 1].y, ring[i + 1].z)
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      const color = new THREE.Color(dim(ARCHETYPES[b.arch].color, b.open ? 0.55 : 0.2 + 0.55 * b.rel))
      g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: b.open ? 0.32 : 0.82, side: THREE.DoubleSide, depthWrite: false })))
      const edge = holds(b) ? 0xffffff : b.open ? 0xaab3c5 : new THREE.Color(dim(ARCHETYPES[b.arch].color, 0.25 + 0.6 * b.rel))
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ring), new THREE.LineBasicMaterial({ color: edge, transparent: true, opacity: holds(b) ? 1 : 0.9 })))
    }
    // Decoration never catches the mouse, so the lenses and realities on top stay clickable.
    g.traverse((o) => {
      o.raycast = () => {}
    })
    return g
  }
  // The six directions at the rim, as label nodes so the camera frames them too.
  const rim = (maxRing + 1.6) * HS * 1.5
  const names = {
    wealth: [`More ${metric.toLowerCase()}`, `Less ${metric.toLowerCase()}`],
    fulfil: ['More fulfilment', 'Less fulfilment'],
    stress: ['More stress', 'Less stress'],
  }
  for (const { key, angle } of AXES) {
    ;[0, 1].forEach((side) => {
      const a = angle + side * Math.PI
      const p = onDome(rim * Math.cos(a), rim * Math.sin(a), 2)
      nodes.push({ id: `hxa:${key}:${side}`, kind: 'axis', label: `${side === 0 ? '▲' : '▽'} ${names[key][side]}`, dim: side === 1, x: p.x, y: p.y, z: p.z, val: 0.01, color: '#0b0f1a' })
    })
  }
  return { nodes, links: [], decor, facets: facets.length }
}

// ---------- fractal ----------

const RATIO = 0.47 // each level is this much smaller than the one above
const FAN = (4 * Math.PI) / 3 // 240°: a hexagon's worth of directions, minus the way back
// The same fan again in depth, so from the side it branches like a tree instead
// of lying on one flat sheet. The front view is unchanged.
const TILT = (55 * Math.PI) / 180

export function buildFractal({ tree, ids, focus, selected, sens }) {
  const { inside, leaves } = scopeOf(tree, ids, focus)
  const set = new Set(inside)
  const f = tree.nodes[focus]
  const sel = new Set(pathTo(tree, selected))
  const maxP = {}
  for (const id of inside) maxP[tree.nodes[id].depth] = Math.max(maxP[tree.nodes[id].depth] ?? 0, tree.nodes[id].p)

  // Tipping points: where the odds of each ending depend most on which branch comes next.
  const mix = new Map()
  for (const id of leaves) {
    const leaf = tree.nodes[id]
    for (let cur = id; cur && set.has(cur); cur = tree.nodes[cur].parent) {
      const m = mix.get(cur) ?? {}
      m[leaf.archetype] = (m[leaf.archetype] ?? 0) + leaf.p
      mix.set(cur, m)
    }
  }
  const share = (id) => {
    const m = mix.get(id) ?? {}
    const t = Object.values(m).reduce((a, b) => a + b, 0) || 1
    return Object.fromEntries(ARCHETYPE_ORDER.map((a) => [a, (m[a] ?? 0) / t]))
  }
  const split = (id) => {
    const kids = tree.nodes[id].children.filter((c) => set.has(c))
    if (kids.length < 2) return 0
    const here = share(id)
    const t = kids.reduce((a, c) => a + tree.nodes[c].p, 0)
    let s = 0
    for (const c of kids) {
      const sc = share(c)
      let tv = 0
      for (const a of ARCHETYPE_ORDER) tv += Math.abs(sc[a] - here[a])
      s += (tree.nodes[c].p / t) * tv * 0.5
    }
    return s
  }
  const ranked = inside
    .filter((id) => tree.nodes[id].children.length && id !== focus)
    .map((id) => [id, split(id)])
    .sort((a, b) => b[1] * Math.sqrt(tree.nodes[b[0]].p) - a[1] * Math.sqrt(tree.nodes[a[0]].p))
  const tips = new Set(ranked.slice(0, 5).filter(([, s]) => s > 0.12).map(([id]) => id))

  const nodes = []
  const links = []
  const shells = []
  const L0 = 115
  const place = (id, x, y, z, dir, len) => {
    const n = tree.nodes[id]
    const lvl = n.depth - f.depth
    const rel = Math.sqrt(n.p / maxP[n.depth])
    const on = sel.has(id)
    const isFocus = id === focus
    const bright = isFocus || on ? 1 : 0.1 + 0.9 * rel
    const shrink = Math.pow(0.66, Math.max(0, lvl - 1))
    nodes.push({
      id, kind: 'reality', n, x, y, z,
      color: on && !isFocus ? (id === selected ? SOFT_END : SOFT_PATH) : dim(colorOf(n), bright), bright,
      val: isFocus ? 4 : id === selected ? 2 : on ? 1.6 : Math.max(0.12, (0.4 + 3 * rel) * shrink),
      hinge: tips.has(id) ? { label: tree.labels[n.depth] } : null, hingeWord: 'Tipping point',
      sens: lvl === 1 ? sens?.kids?.[id] ?? null : null,
    })
    if (lvl >= 1 && lvl <= 2) shells.push({ x, y, z, r: len * 0.92, lvl, tip: tips.has(id) })
    // The same rule at every scale: fan the futures across 240°, pointing away from where we came from.
    const kids = n.children
      .filter((c) => set.has(c))
      .sort((a, b) => ARCHETYPE_ORDER.indexOf(tree.nodes[a].archetype) - ARCHETYPE_ORDER.indexOf(tree.nodes[b].archetype) || tree.nodes[b].p - tree.nodes[a].p)
    const k = kids.length
    kids.forEach((c, i) => {
      const a = isFocus ? Math.PI / 2 + (i / k) * Math.PI * 2 : k === 1 ? dir : dir - FAN / 2 + (FAN * (i + 0.5)) / k
      const cx = x + len * Math.cos(a)
      const cy = y + len * Math.sin(a)
      // Fan in depth too, flipping the order each level so branches weave rather than drift one way.
      const t = k === 1 ? 0 : -1 + (2 * (i + 0.5)) / k
      const cz = z + len * 0.9 * Math.sin(TILT * (lvl % 2 ? -t : t))
      const cn = tree.nodes[c]
      const crel = Math.sqrt(cn.p / maxP[cn.depth])
      const path = on && sel.has(c)
      links.push({
        source: id, target: c, kind: 'reality',
        color: path ? SOFT_PATH : dim(colorOf(cn), (0.1 + 0.9 * crel) * 0.85),
        width: path ? 1.4 : Math.max(0.06, (0.15 + 2.2 * crel * crel) * Math.pow(0.7, lvl)),
      })
      place(c, cx, cy, cz, a, len * RATIO)
    })
  }
  place(focus, 0, 0, 0, Math.PI / 2, L0)

  // Faint hexagons around the first two levels: the space each branch's whole future fits inside.
  const decor = () => {
    const g = new THREE.Group()
    for (const s of shells) {
      const pts = []
      for (let i = 0; i <= 6; i++) {
        const a = (Math.PI / 3) * i + Math.PI / 6
        pts.push(new THREE.Vector3(s.x + s.r * Math.cos(a), s.y + s.r * Math.sin(a), s.z - 1))
      }
      const color = s.tip ? 0xffc53d : s.lvl === 1 ? 0x39425c : 0x262e44
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity: s.tip ? 0.8 : 0.7 })))
    }
    g.traverse((o) => {
      o.raycast = () => {}
    })
    return g
  }
  return { nodes, links, decor }
}

// ---------- honeycomb: order out of the chaos ----------
// Every reality is one cell, packed edge to edge with no gaps, so the area an
// outcome covers is exactly its share. The six outcomes take the six wedges of
// one hexagon, sized by how many realities end that way; brightness is how
// likely each one is, so a big dim wedge is many long shots. Inside each wedge the
// likeliest realities sit nearest Now at the centre and the rare ones at the
// rim. Walls between outcomes meet at 120°, the balanced, low-energy junction
// a real comb settles into.

const CELL = 6

export function buildHoneycomb({ tree, ids, focus, selected }) {
  const { leaves } = scopeOf(tree, ids, focus)
  // Drilled all the way into one reality: it is the whole comb.
  const single = leaves.length === 1 && leaves[0] === focus
  const ends = single ? [tree.nodes[focus]] : leaves.map((id) => tree.nodes[id]).filter((n) => n.id !== focus)
  const N = ends.length
  // Nothing has grown yet (the tree is still sprouting from Now): just Now.
  if (ends.some((n) => !ARCHETYPE_ORDER.includes(n.archetype))) {
    return { nodes: [{ id: focus, kind: 'reality', n: tree.nodes[focus], x: 0, y: 0, z: 1, color: '#e8ecf5', val: 3, bright: 1 }], links: [], decor: null, flat: true }
  }
  // Rings of cells around the centre until every reality has one.
  let R = 1
  while (3 * R * (R + 1) < N) R++
  const cells = []
  for (let q = -R; q <= R; q++) {
    for (let r = -R; r <= R; r++) {
      const ring = hexDist(q, r, 0, 0)
      if (ring === 0 || ring > R) continue
      const c = { x: CELL * Math.sqrt(3) * (q + r / 2), y: CELL * 1.5 * r }
      // Angle measured clockwise from the top, so the wedges read like a clock.
      let a = Math.atan2(c.x, c.y)
      if (a < 0) a += Math.PI * 2
      cells.push({ q, r, ring, a, ...c, n: null })
    }
  }
  // Wedges: walk round the comb by angle, giving each outcome as many cells as it has realities.
  cells.sort((p, q) => p.a - q.a || p.ring - q.ring)
  const byArch = Object.fromEntries(ARCHETYPE_ORDER.map((a) => [a, []]))
  for (const n of ends) byArch[n.archetype].push(n)
  const present = ARCHETYPE_ORDER.filter((a) => byArch[a].length)
  // Spread the spare cells (the comb is a little bigger than needed) evenly through the wedges.
  const spare = cells.length - N
  let at = 0
  const wedges = []
  present.forEach((a, i) => {
    const list = byArch[a].sort((p, q) => q.p - p.p)
    const extra = Math.round((spare * (i + 1)) / present.length) - Math.round((spare * i) / present.length)
    const mine = cells.slice(at, at + list.length + extra)
    at += list.length + extra
    // Likeliest nearest the centre.
    mine.sort((p, q) => p.ring - q.ring || p.a - q.a)
    list.forEach((n, j) => {
      mine[j].n = n
    })
    mine.forEach((c) => {
      c.arch = a
    })
    const share = list.reduce((s, n) => s + n.p, 0) / ends.reduce((s, n) => s + n.p, 0)
    wedges.push({ a, cells: mine, count: list.length, share, top: list[0] })
  })
  const maxP = Math.max(...ends.map((n) => n.p))
  const sel = new Set(pathTo(tree, selected))
  const f = tree.nodes[focus]

  const nodes = single ? [] : [{ id: focus, kind: 'reality', n: f, x: 0, y: 0, z: 1, color: '#e8ecf5', val: 3, bright: 1 }]
  // Any cell the wedges did not reach joins the last wedge.
  for (const c of cells) c.arch ??= present.at(-1)
  for (const c of cells) {
    if (!c.n) continue
    const rel = Math.sqrt(c.n.p / maxP)
    const on = sel.has(c.n.id)
    c.rel = rel
    nodes.push({
      id: c.n.id, kind: 'reality', n: c.n, x: c.x, y: c.y, z: 0.8, cell: CELL,
      color: on ? PATH : dim(colorOf(c.n), 0.22 + 0.6 * rel), val: on ? 1.4 : 0.45 + 0.4 * rel, bright: rel,
    })
  }
  // Each outcome's name in the middle of its wedge.
  for (const w of wedges) {
    const filled = w.cells.filter((c) => c.n)
    if (!filled.length) continue
    const ax = w.cells.reduce((s, c) => s + Math.sin(c.a), 0)
    const ay = w.cells.reduce((s, c) => s + Math.cos(c.a), 0)
    const ang = Math.atan2(ax, ay)
    const rad = (R + 2) * CELL * 1.6
    nodes.push({
      id: `hc:${w.a}`, kind: 'combLabel', archetype: w.a, label: `${ARCHETYPES[w.a].name} · ${w.count.toLocaleString()} ${w.count === 1 ? 'reality' : 'realities'} · ${Math.round(w.share * 100)}% likely`,
      x: rad * Math.sin(ang), y: rad * Math.cos(ang), z: 2, val: 0.01, color: '#0b0f1a', pick: w.top.id,
    })
  }

  const decor = () => {
    const g = new THREE.Group()
    // Wax: every cell as a flat hexagon, inset a hair so the comb's own walls show.
    const pos = []
    const col = []
    const tmp = new THREE.Color()
    const corner = (cx, cy, i, s) => {
      const a = (Math.PI / 3) * i + Math.PI / 6
      return [cx + s * Math.cos(a), cy + s * Math.sin(a)]
    }
    const addCell = (cx, cy, color, s = CELL * 0.93) => {
      for (let i = 0; i < 6; i++) {
        const [x1, y1] = corner(cx, cy, i, s)
        const [x2, y2] = corner(cx, cy, i + 1, s)
        pos.push(cx, cy, 0, x1, y1, 0, x2, y2, 0)
        for (let k = 0; k < 3; k++) col.push(color.r, color.g, color.b)
      }
    }
    addCell(0, 0, tmp.set('#2a3042'))
    for (const c of cells) {
      if (c.n) addCell(c.x, c.y, tmp.set(dim(colorOf(c.n), 0.16 + 0.5 * c.rel)))
      else addCell(c.x, c.y, tmp.set(dim(ARCHETYPES[c.arch]?.color ?? '#39425c', 0.07)))
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })))
    // Walls between outcomes: a cell edge is a wall when its neighbour belongs to another outcome.
    const key = (q, r) => `${q},${r}`
    const archAt = new Map(cells.map((c) => [key(c.q, c.r), c.arch]))
    archAt.set(key(0, 0), 'origin')
    const NB = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]
    const walls = []
    const rim = []
    for (const c of cells) {
      NB.forEach(([dq, dr]) => {
        const other = archAt.get(key(c.q + dq, c.r + dr))
        if (other === c.arch) return
        // The shared edge sits halfway towards the neighbour, at right angles to it.
        const nx = CELL * Math.sqrt(3) * (dq + dr / 2)
        const ny = CELL * 1.5 * dr
        const mx = c.x + nx / 2
        const my = c.y + ny / 2
        const len = Math.hypot(nx, ny)
        const ux = -ny / len
        const uy = nx / len
        const h = CELL / 2
        const seg = [new THREE.Vector3(mx + ux * h, my + uy * h, 0.4), new THREE.Vector3(mx - ux * h, my - uy * h, 0.4)]
        if (other === undefined) rim.push(...seg)
        else if (other !== 'origin') walls.push(...seg)
      })
    }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(walls), new THREE.LineBasicMaterial({ color: 0xd8dce6, transparent: true, opacity: 0.75 })))
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rim), new THREE.LineBasicMaterial({ color: 0x5a6480, transparent: true, opacity: 0.8 })))
    // The selected reality's cell, outlined.
    const selCell = cells.find((c) => c.n && c.n.id === selected)
    if (selCell) {
      const pts = []
      for (let i = 0; i <= 6; i++) {
        const [x, y] = corner(selCell.x, selCell.y, i, CELL)
        pts.push(new THREE.Vector3(x, y, 0.6))
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff })))
    }
    g.traverse((o) => {
      o.raycast = () => {}
    })
    return g
  }
  return { nodes, links: [], decor, flat: true }
}
