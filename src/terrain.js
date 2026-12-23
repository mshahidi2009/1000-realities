// Terrain: your score as a landscape over the pressure each reality faced.
//   across (x)  - pressure from outside: how many shocks the world dealt it, and how hard
//   into (z)    - how hot it ran: the peak stress along the way
//   height (y)  - its score for what matters to you
// The ground is the smoothed average score of the realities nearby, so plateaus are
// conditions your plan copes with, and a cliff is where a little more pressure
// drops the score sharply. The realities beyond a cliff's edge that end below the
// "ends well" line are the ones that fall off it, and can be isolated.
//
// While a set of realities is isolated, it is drawn on the full map's axes. If the
// full map has a cliff, the set keeps that cliff (dashed) and is measured against it,
// so isolating never makes a cliff vanish. If the full map has none, the set may show
// one of its own, but only past a stricter bar that rises as the set gets smaller,
// since fewer realities make a bumpier ground.
import * as THREE from 'three'
import { ARCHETYPES, GOOD_SCORE, OUTSIDE, pathTo } from './engine.js'
import { dim } from './views.js'

const W = 300 // across
const D = 220 // into
const H = 2.2 // height per score point
const GX = 26
const GZ = 18
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
// Fewer realities than this can't show the shape of the ground.
export const TERRAIN_MIN = 40
const REF = 1024 // the count the smoothing was tuned on
const yOf = (score) => (score - 50) * H

// Score colour: red at the bottom, slate in the middle, gold at the top.
function heat(score) {
  const t = clamp(score / 100, 0, 1)
  const lo = [0xff, 0x4d, 0x5e]
  const mid = [0x5a, 0x66, 0x86]
  const hi = [0xff, 0xc5, 0x3d]
  const mixc = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k)
  const c = t < 0.5 ? mixc(lo, mid, t / 0.5) : mixc(mid, hi, (t - 0.5) / 0.5)
  return c.map((x) => x / 255)
}

// Pressure on one reality: each outside shock counts 1, plus how much it cost.
function pressureOf(tree, leaf) {
  let p = 0
  let peak = 0
  let prev = null
  for (const id of pathTo(tree, leaf.id)) {
    const n = tree.nodes[id]
    peak = Math.max(peak, n.state.stress)
    if (prev && n.event && OUTSIDE.has(n.event.id)) p += 1 + clamp(-Math.log(n.state.wealth / prev.state.wealth), 0, 1)
    p += 0.5 * n.notes.filter((x) => /delay|blocker|risk/i.test(x.label)).length
    prev = n
  }
  return { pressure: p, peak }
}

// terrainFull: the full map's terrain, passed while a set is isolated.
export function buildTerrain({ tree, ids, focus, selected, phone, terrainFull }) {
  const frame = terrainFull?.frame
  const vis = new Set(ids)
  const under = new Set()
  for (let cur = focus, stack = [focus]; stack.length; ) {
    cur = stack.pop()
    if (!vis.has(cur)) continue
    under.add(cur)
    stack.push(...tree.nodes[cur].children)
  }
  const leaves = [...under].map((id) => tree.nodes[id]).filter((n) => !n.children.length)
  const pts = leaves.map((n) => ({ n, ...pressureOf(tree, n) }))
  // Each axis spans the range the realities actually cover, so the ground uses the whole space.
  const N = pts.length
  const maxP = frame?.maxP ?? Math.max(1, ...pts.map((q) => q.pressure))
  const lo = frame?.lo ?? Math.max(0, Math.min(...pts.map((q) => q.peak)) - 3)
  const hi = Math.min(100, Math.max(...pts.map((q) => q.peak)) + 3)
  const span = frame?.span ?? Math.max(10, hi - lo)
  const fx = (pr) => -W / 2 + (pr / maxP) * W
  const fz = (pk) => -D / 2 + ((clamp(pk, lo, lo + span) - lo) / span) * D
  const peakAt = (z) => lo + ((z + D / 2) / D) * span

  // The ground: kernel-smoothed average score on a grid.
  const cx = (i) => -W / 2 + (i / (GX - 1)) * W
  const cz = (j) => -D / 2 + (j / (GZ - 1)) * D
  const bw = W / 9
  const bd = D / 7
  const tot = pts.reduce((a, q) => a + q.n.p, 0) || 1
  const mean = pts.reduce((a, q) => a + q.n.p * q.n.score, 0) / tot
  const grid = []
  for (let j = 0; j < GZ; j++) {
    const rowv = []
    for (let i = 0; i < GX; i++) {
      let w = 0
      let s = 0
      for (const q of pts) {
        const dx = (fx(q.pressure) - cx(i)) / bw
        const dz = (fz(q.peak) - cz(j)) / bd
        // Confidence counts realities relative to REF, so a smaller isolated set keeps its shape.
        const k = Math.exp(-0.5 * (dx * dx + dz * dz)) * ((terrainFull ? (0.2 * REF) / Math.max(1, N) : 0.2) + q.n.p / tot)
        w += k
        s += k * q.n.score
      }
      // Where few realities land, the ground eases back toward the average.
      const conf = clamp(w / 0.35, 0, 1)
      rowv.push({ h: conf * (w ? s / w : mean) + (1 - conf) * mean, conf })
    }
    grid.push(rowv)
  }

  // Cliffs: the steepest drops as outside pressure rises (across) or as it runs
  // hotter (into the map). A drop of 10+ points over two cells is a cliff; the
  // realities beyond its edge that end below the line are the ones that fall off.
  const drops = []
  for (let j = 0; j < GZ; j++)
    for (let i = 0; i < GX; i++) {
      const a = grid[j][i]
      if (i + 2 < GX) {
        const b = grid[j][i + 2]
        drops.push({ axis: 'x', i, j, d: (a.h - b.h) * Math.min(a.conf, b.conf), top: a.h, bottom: b.h })
      }
      if (j + 2 < GZ) {
        const b = grid[j + 2][i]
        drops.push({ axis: 'z', i, j, d: (a.h - b.h) * Math.min(a.conf, b.conf), top: a.h, bottom: b.h })
      }
    }
  const worst = drops.reduce((m, x) => (!m || x.d > m.d ? x : m), null)
  const cellOf = (q) => [Math.round(((fx(q.pressure) + W / 2) / W) * (GX - 1)), Math.round(((fz(q.peak) + D / 2) / D) * (GZ - 1))]
  const avg = (qs) => qs.reduce((a, q) => a + q.n.p * q.n.score, 0) / (qs.reduce((a, q) => a + q.n.p, 0) || 1)
  const falls = (q) => q.n.score < GOOD_SCORE || q.n.archetype === 'collapse'
  // Everything about a cliff, given its axis and where its edge sits in each row or column.
  const measure = (axis, line, at) => {
    const beyond = (q) => {
      const [gi, gj] = cellOf(q)
      const [k, pos] = axis === 'x' ? [gj, gi] : [gi, gj]
      const e = line.get(k) ?? line.get(k - 1) ?? line.get(k + 1)
      return e != null && pos >= e + 1
    }
    const fallen = pts.filter((q) => beyond(q) && falls(q))
    return {
      axis, line: [...line.entries()], ids: fallen.map((q) => q.n.id), count: fallen.length,
      share: fallen.reduce((a, q) => a + q.n.p, 0) / tot, beyondCount: pts.filter(beyond).length,
      top: avg(pts.filter((q) => !beyond(q))), bottom: avg(pts.filter(beyond)),
      pressure: ((at[0] + W / 2) / W) * maxP, peak: peakAt(at[1]),
    }
  }
  const tooFew = N < TERRAIN_MIN
  const inherited = terrainFull?.cliff ?? null
  let cliff = null
  if (inherited) {
    // The full map's cliff, measured on the realities in view.
    const c = measure(inherited.axis, new Map(inherited.line), [inherited.at[0], inherited.at[2]])
    // The drop itself is the full map's: with only one side of the edge in view,
    // the set alone can't say how high the ground was before it.
    cliff = { ...inherited, ...c, top: inherited.top, bottom: inherited.bottom, inherited: true }
  } else if (!tooFew && worst) {
    // Isolated with no cliff on the full map: a stricter bar, rising as the set gets smaller.
    const look = terrainFull ? 10 + 4 * (Math.sqrt(REF / Math.max(1, N)) - 1) : 10
    if (worst.d >= look) {
      const edge = drops.filter((x) => x.axis === worst.axis && x.d >= worst.d * 0.6)
      // Where the edge sits in each row (across) or column (into the map).
      const line = new Map()
      for (const e of edge) {
        const [k, at] = worst.axis === 'x' ? [e.j, e.i] : [e.i, e.j]
        line.set(k, Math.min(line.get(k) ?? Infinity, at))
      }
      const ex = edge.reduce((a, e) => a + cx(e.axis === 'x' ? e.i + 1 : e.i), 0) / edge.length
      const ez = edge.reduce((a, e) => a + cz(e.axis === 'z' ? e.j + 1 : e.j), 0) / edge.length
      const c = measure(worst.axis, line, [ex, ez])
      const real = c.count >= 3 && (!terrainFull || (c.count >= Math.max(3, Math.round(0.01 * N)) && c.top - c.bottom >= 12))
      if (real) {
        cliff = {
          ...c,
          // The edge itself: one point per row (or column), where the drop starts.
          edge: [...line.entries()].sort((a, b) => a[0] - b[0]).map(([k, at]) => (worst.axis === 'x' ? [cx(at + 1), cz(k), grid[k][at + 1].h] : [cx(k), cz(at + 1), grid[at + 1][k].h])),
          at: [ex, yOf(c.top) + 18, ez],
        }
      }
    }
  }

  const nodes = pts.map((q) => {
    const a = ARCHETYPES[q.n.archetype]
    const rel = Math.sqrt(q.n.p / Math.max(...pts.map((x) => x.n.p)))
    const sel = q.n.id === selected
    return {
      id: q.n.id, kind: 'reality', n: q.n, x: fx(q.pressure), y: yOf(q.n.score) + 1.5, z: fz(q.peak),
      color: sel ? '#ffffff' : dim(a.color, 0.35 + 0.65 * rel), val: sel ? 2.4 : 0.35 + 1.4 * rel, terrain: q,
    }
  })
  if (cliff && cliff.count) nodes.push({ id: 'terrain:cliff', kind: 'cliff', x: cliff.at[0], y: cliff.at[1], z: cliff.at[2], color: '#ff4d5e', val: 2.5, cliff })
  const axis = (id, label, x, y, z) => nodes.push({ id, kind: 'axis', label, x, y, z, color: '#05070d', val: 0.01 })
  if (phone) {
    // Short names kept inside the map's width, so they can be drawn big enough to read.
    axis('terrain:ax', 'Outside shocks →', W / 4, yOf(0) - 6, D / 2 + 18)
    axis('terrain:az', 'Ran hotter ↓', -W / 4 - 20, yOf(0) - 6, D / 2 + 18)
    axis('terrain:ay', `Score for you ↑ (${GOOD_SCORE}+ is good)`, -W / 2 + 70, yOf(100) + 14, -D / 2)
  } else {
    axis('terrain:ax', 'More pressure from outside →', 0, yOf(0) - 10, D / 2 + 18)
    axis('terrain:az', 'Ran hotter (peak stress) →', -W / 2 - 40, yOf(0) - 10, 0)
    axis('terrain:ay', `Score for you ↑ (${GOOD_SCORE}+ ends well)`, -W / 2 - 20, yOf(100) + 8, -D / 2)
  }

  const decor = () => {
    const g = new THREE.Group()
    const geo = new THREE.BufferGeometry()
    const pos = []
    const col = []
    for (let j = 0; j < GZ; j++)
      for (let i = 0; i < GX; i++) {
        const c = grid[j][i]
        pos.push(cx(i), yOf(c.h), cz(j))
        const rgb = heat(c.h)
        const k = 0.35 + 0.65 * c.conf
        col.push(rgb[0] * k, rgb[1] * k, rgb[2] * k)
      }
    const idx = []
    for (let j = 0; j < GZ - 1; j++)
      for (let i = 0; i < GX - 1; i++) {
        const a = j * GX + i
        idx.push(a, a + 1, a + GX, a + 1, a + GX + 1, a + GX)
      }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.setIndex(idx)
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })))
    g.add(new THREE.LineSegments(new THREE.WireframeGeometry(geo), new THREE.LineBasicMaterial({ color: 0x39425c, transparent: true, opacity: 0.35 })))
    // The "ends well" level, as a faint frame.
    const y = yOf(GOOD_SCORE)
    const frame = [[-W / 2, y, -D / 2], [W / 2, y, -D / 2], [W / 2, y, D / 2], [-W / 2, y, D / 2], [-W / 2, y, -D / 2]].map((p) => new THREE.Vector3(...p))
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(frame), new THREE.LineBasicMaterial({ color: 0xffc53d, transparent: true, opacity: 0.35 })))
    if (cliff) {
      const edge = cliff.edge.map(([x, z, h]) => new THREE.Vector3(x, yOf(h) + 1.5, z))
      // The full map's cliff, kept while a set is isolated, is dashed.
      const mat = cliff.inherited
        ? new THREE.LineDashedMaterial({ color: 0xff4d5e, transparent: true, opacity: 0.7, dashSize: 5, gapSize: 4 })
        : new THREE.LineBasicMaterial({ color: 0xff4d5e })
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(edge), mat)
      if (cliff.inherited) ln.computeLineDistances()
      g.add(ln)
      for (const p of edge) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(1.1, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff4d5e }))
        m.position.copy(p)
        g.add(m)
      }
    }
    g.traverse((o) => {
      o.raycast = () => {}
    })
    return g
  }
  return { nodes, links: [], decor, cliff, camera: { x: 0.15, y: 0.62, z: 1 }, pressureMax: maxP, mean, n: N, tooFew, isolated: Boolean(terrainFull), frame: { maxP, lo, span } }
}
