// Four shapes that come out of the simulation itself, not drawn to order:
//   terrain   - a landscape of probability: likely futures carve valleys, rare high rewards stand as peaks
//   coral     - the tree grows like coral: bundled where little changes, fracturing at hinge moments,
//               dead-ending where a reality collapses
//   braid     - a braided river from fine-grained runs: strands split, then merge back into channels
//   hourglass - drivers funnel into Now at the waist; futures flare out below, by variance and lens
import * as THREE from 'three'
import SpriteText from 'three-spritetext'
import { ARCHETYPES, ARCHETYPE_ORDER, MILESTONE_KINDS, pathTo } from './engine.js'
import { X, Y, dim } from './views.js'

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const colorOf = (n) => ARCHETYPES[n.archetype].color
const FZ = (f) => (f - 50) * 2.2

function sprite(text, h, color, at) {
  const s = new SpriteText(text)
  s.textHeight = h
  s.color = color
  s.position.copy(at)
  return s
}

function insideOf(tree, ids, focus) {
  const prefix = focus + '.'
  const inside = ids.filter((id) => id === focus || id.startsWith(prefix))
  const maxDepth = Math.max(...inside.map((id) => tree.nodes[id].depth))
  return { inside, maxDepth, leaves: inside.filter((id) => tree.nodes[id].depth === maxDepth) }
}

// The most likely reality of each outcome at each step: clickable markers.
function markers(tree, inside) {
  const best = new Map()
  for (const id of inside) {
    const n = tree.nodes[id]
    if (n.depth === 0) continue
    const k = `${n.depth}:${n.archetype}`
    const b = best.get(k) ?? { depth: n.depth, archetype: n.archetype, p: 0, count: 0, top: n }
    b.p += n.p
    b.count += 1
    if (n.p > b.top.p) b.top = n
    best.set(k, b)
  }
  return [...best.values()]
}

// ---------- topography ----------

// Probability as heat: empty ground is dark, the likeliest ground glows.
const HEAT = ['#070a14', '#16245c', '#2a5fc4', '#2a9fc0', '#3fc4b4', '#8fdcc4'].map((h) => new THREE.Color(h))
function heat(v, out) {
  const x = clamp(v, 0, 1) * (HEAT.length - 1)
  const i = Math.min(HEAT.length - 2, Math.floor(x))
  return out.copy(HEAT[i]).lerp(HEAT[i + 1], x - i)
}

export function buildTerrain({ tree, ids, focus, traj, metric }) {
  const { inside } = insideOf(tree, ids, focus)
  const h = tree.horizon
  const { times, runs } = traj
  const NT = times.length
  const NY = 46
  const ys = runs.flatMap((r) => [Y(r.w[0]), Y(r.w[NT - 1])])
  ys.sort((a, b) => a - b)
  const yLo = ys[Math.floor(ys.length * 0.005)] - 12
  const yHi = ys[Math.floor(ys.length * 0.995)] + 12
  const bin = (y) => clamp(Math.round(((y - yLo) / (yHi - yLo)) * (NY - 1)), 0, NY - 1)
  // Count runs per cell, and which ending they reach.
  const dens = Array.from({ length: NT }, () => new Float32Array(NY))
  const arch = Array.from({ length: NT }, () => Array.from({ length: NY }, () => ({})))
  for (const r of runs) {
    for (let i = 0; i < NT; i++) {
      const j = bin(Y(r.w[i]))
      dens[i][j] += 1
      arch[i][j][r.end] = (arch[i][j][r.end] ?? 0) + 1
    }
  }
  // Smooth, then scale each moment in time to its own peak, so later (more spread out) times still read.
  const kern = [0.06, 0.24, 0.4, 0.24, 0.06]
  for (let i = 0; i < NT; i++) {
    const src = dens[i]
    const out = new Float32Array(NY)
    for (let j = 0; j < NY; j++) for (let k = -2; k <= 2; k++) out[j] += (src[clamp(j + k, 0, NY - 1)] ?? 0) * kern[k + 2]
    const max = Math.max(...out) || 1
    for (let j = 0; j < NY; j++) out[j] = Math.pow(out[j] / max, 0.7)
    dens[i] = out
  }
  const px = (i) => X(times[i], h)
  const pz = (j) => -(yLo + ((yHi - yLo) * j) / (NY - 1) - 40) * 1.0
  // Higher reward is higher ground; likely futures carve valleys into it.
  const height = (i, j) => (-pz(j)) * 0.32 - dens[i][j] * 62

  const nodes = markers(tree, inside).map((b) => {
    const i = times.reduce((bi, t, k) => (Math.abs(t - b.top.t) < Math.abs(times[bi] - b.top.t) ? k : bi), 0)
    const j = bin(Y(b.top.state.wealth))
    const share = b.p / tree.nodes[focus].p
    return {
      id: `tr:${b.depth}:${b.archetype}`, kind: 'bundle', pick: b.top.id, b: { ...b, share },
      x: px(i), y: height(i, j) + 5, z: pz(j), val: 0.6 + share * 10, color: dim(ARCHETYPES[b.archetype].color, 0.95), bright: 1,
    }
  })

  const decor = () => {
    const g = new THREE.Group()
    const verts = []
    const colors = []
    const c = new THREE.Color()
    for (let i = 0; i < NT; i++) {
      for (let j = 0; j < NY; j++) {
        verts.push(px(i), height(i, j), pz(j))
        heat(dens[i][j], c)
        colors.push(c.r, c.g, c.b)
      }
    }
    const index = []
    for (let i = 0; i < NT - 1; i++) {
      for (let j = 0; j < NY - 1; j++) {
        const a = i * NY + j
        const b = (i + 1) * NY + j
        index.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.setIndex(index)
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })))
    // Contour lines (marching squares) at four density levels.
    const seg = []
    const lerp = (a, b, va, vb, lv) => a + ((b - a) * (lv - va)) / (vb - va || 1)
    for (const lv of [0.25, 0.45, 0.65, 0.85]) {
      for (let i = 0; i < NT - 1; i++) {
        for (let j = 0; j < NY - 1; j++) {
          const v = [dens[i][j], dens[i + 1][j], dens[i + 1][j + 1], dens[i][j + 1]]
          const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]
          const cross = []
          for (let e = 0; e < 4; e++) {
            const a = e
            const b = (e + 1) % 4
            if ((v[a] - lv) * (v[b] - lv) < 0) {
              const fi = lerp(P[a][0], P[b][0], v[a], v[b], lv)
              const fj = lerp(P[a][1], P[b][1], v[a], v[b], lv)
              const i0 = Math.floor(fi), j0 = Math.floor(fj)
              const x = lerp(px(i0), px(Math.min(NT - 1, i0 + 1)), i0, i0 + 1, fi)
              const z = lerp(pz(j0), pz(Math.min(NY - 1, j0 + 1)), j0, j0 + 1, fj)
              const y = (-z) * 0.32 - lv * 62 + 0.6
              cross.push(x, y, z)
            }
          }
          if (cross.length >= 6) seg.push(...cross.slice(0, 6))
          if (cross.length === 12) seg.push(...cross.slice(6, 12))
        }
      }
    }
    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3))
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xcfe3ff, transparent: true, opacity: 0.35 })))
    // Labels: time along the front edge, the outcome axis along the side.
    const front = pz(0) + 14
    tree.steps.forEach((t, d) => {
      if (t < times[0] - 1e-9) return
      g.add(sprite(tree.labels[d], 4.2, '#7f8aa3', new THREE.Vector3(X(t, h), height(0, 0) - 10, front)))
    })
    g.add(sprite(`Higher ${metric.toLowerCase()} →`, 4.6, '#aab3c5', new THREE.Vector3(px(0) - 30, 20, pz(Math.floor(NY * 0.75)))))
    g.add(sprite('Valleys = where most realities end up · peaks = rare, high-reward realities', 4, '#7f8aa3', new THREE.Vector3(0, height(NT - 1, NY - 1) + 40, pz(NY - 1))))
    return g
  }
  return { nodes, links: [], decor, camera: { x: -70, y: 380, z: 250 } }
}

// ---------- coral reef ----------

export function buildCoral({ tree, ids, focus, selected }) {
  const { inside, leaves } = insideOf(tree, ids, focus)
  const set = new Set(inside)
  const h = tree.horizon
  const sel = new Set(pathTo(tree, selected))
  // Ending mix under each node.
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
    const tot = Object.values(m).reduce((a, b) => a + b, 0) || 1
    return Object.fromEntries(ARCHETYPE_ORDER.map((a) => [a, (m[a] ?? 0) / tot]))
  }
  const thriving = (sh) => sh.breakout * 1.5 + sh.freedom + sh.steady * 0.6 - sh.collapse - sh.stall * 0.5
  // A hinge: how much the odds of each ending depend on which branch comes next.
  const hinge = (id) => {
    const n = tree.nodes[id]
    const kids = n.children.filter((c) => set.has(c))
    if (kids.length < 2) return 0
    const here = share(id)
    const tot = kids.reduce((a, c) => a + tree.nodes[c].p, 0)
    let score = 0
    for (const c of kids) {
      const sc = share(c)
      let tv = 0
      for (const a of ARCHETYPE_ORDER) tv += Math.abs(sc[a] - here[a])
      score += (tree.nodes[c].p / tot) * tv * 0.5
    }
    return score
  }
  const scores = new Map(inside.map((id) => [id, hinge(id)]))
  const ranked = [...scores.entries()].filter(([id]) => tree.nodes[id].children.length).sort((a, b) => b[1] * Math.sqrt(tree.nodes[b[0]].p) - a[1] * Math.sqrt(tree.nodes[a[0]].p))
  const topHinges = new Set(ranked.slice(0, 5).filter(([, s]) => s > 0.12).map(([id]) => id))
  const maxP = {}
  for (const id of inside) maxP[tree.nodes[id].depth] = Math.max(maxP[tree.nodes[id].depth] ?? 0, tree.nodes[id].p)

  const nodes = []
  const links = []
  const grow = (id, pos, angle) => {
    const n = tree.nodes[id]
    const rel = Math.sqrt(n.p / maxP[n.depth])
    const on = sel.has(id)
    const dead = n.depth > tree.nodes[focus].depth && n.archetype === 'collapse'
    const bright = on ? 1 : dead ? 0.35 + 0.4 * rel : 0.1 + 0.9 * rel
    const hs = scores.get(id) ?? 0
    nodes.push({
      id, kind: 'reality', n, ...pos, color: on ? '#ffffff' : dim(colorOf(n), bright), bright,
      val: id === focus ? 4 : on ? 3 : topHinges.has(id) ? 2.5 : 0.25 + 3 * rel, dead,
      hinge: topHinges.has(id) ? { score: hs, label: tree.labels[n.depth] } : null,
    })
    if (dead) return // a collapsed reality branches no further
    const kids = n.children.filter((c) => set.has(c)).sort((a, b) => thriving(share(a)) - thriving(share(b)))
    if (!kids.length) return
    // Little divergence keeps the branches bundled; a hinge fractures them wide.
    const spread = 0.06 + 1.5 * hs
    kids.forEach((c, i) => {
      const cn = tree.nodes[c]
      const u = kids.length === 1 ? 0 : i / (kids.length - 1) - 0.5
      const lean = thriving(share(c)) * 0.12 // thriving branches lean the same way: the reef grows lopsided
      const a = angle * 0.75 + u * 2 * spread + lean
      const L = (X(cn.t, h) - X(n.t, h)) * 0.95 + 4
      const next = { x: pos.x + L * Math.sin(a), y: pos.y + L * Math.cos(a), z: pos.z + u * L * spread * 0.8 }
      const crel = Math.sqrt(cn.p / maxP[cn.depth])
      const path = on && sel.has(c)
      links.push({
        source: id, target: c, kind: 'reality',
        color: path ? '#ffffff' : dim(colorOf(cn), (cn.archetype === 'collapse' ? 0.5 : 0.1 + 0.9 * crel) * 0.9),
        width: path ? 1.6 : 0.15 + 3.2 * crel * crel,
      })
      grow(c, next, a)
    })
  }
  grow(focus, { x: 0, y: -130, z: 0 }, 0)
  return { nodes, links, decor: null, camera: { x: 0, y: 0, z: 420 } }
}

// ---------- braided river ----------

export function buildBraid({ tree, ids, focus, traj }) {
  const { inside } = insideOf(tree, ids, focus)
  const h = tree.horizon
  const { times, runs } = traj
  const NT = times.length
  // Channels form wherever runs bunch up at a moment in time: the density of
  // runs is smoothed, and a channel boundary falls at each deep dip between
  // two crowds. One crowd makes one wide channel; when runs drift apart it splits,
  // and when they are pulled back together the channels merge again.
  const STEP = 2.5
  const segmentsAt = (i) => {
    const ys = runs.map((r) => Y(r.w[i]))
    const lo = Math.min(...ys)
    const nb = Math.max(1, Math.ceil((Math.max(...ys) - lo) / STEP) + 1)
    const hist = new Float32Array(nb)
    for (const y of ys) hist[Math.floor((y - lo) / STEP)] += 1
    const sm = new Float32Array(nb)
    for (let b = 0; b < nb; b++) for (let k = -3; k <= 3; k++) sm[b] += (hist[b + k] ?? 0) * Math.exp(-(k * k) / 4.5)
    const cuts = []
    let peak = 0
    for (let b = 1; b < nb - 1; b++) {
      peak = Math.max(peak, sm[b - 1])
      if (sm[b] <= sm[b - 1] && sm[b] < sm[b + 1]) {
        const right = Math.max(...sm.slice(b + 1))
        if (sm[b] < 0.55 * Math.min(peak, right) && peak > runs.length * 0.005 && right > runs.length * 0.005) {
          cuts.push(lo + (b + 0.5) * STEP)
          peak = 0
        }
      }
    }
    // No channel wider than MAXW: a broad crowd becomes a few side-by-side
    // strands that runs cross between, like a braided river bed.
    const MAXW = 24
    const edges = [lo, ...cuts, lo + nb * STEP]
    const out = []
    for (let k = 0; k < edges.length - 1; k++) {
      const parts = Math.ceil((edges[k + 1] - edges[k]) / MAXW)
      for (let m = 1; m < parts; m++) out.push(edges[k] + ((edges[k + 1] - edges[k]) * m) / parts)
      if (k < cuts.length) out.push(cuts[k])
    }
    return out
  }
  const cutsAt = times.map((_, i) => segmentsAt(i))
  const segOf = (i, y) => {
    let k = 0
    while (k < cutsAt[i].length && y > cutsAt[i][k]) k++
    return k
  }
  const chan = new Map()
  const flows = new Map()
  for (const r of runs) {
    let prev = null
    for (let i = 0; i < NT; i++) {
      const key = `${i}:${segOf(i, Y(r.w[i]))}`
      const c = chan.get(key) ?? { i, n: 0, sy: 0, sf: 0, ends: {} }
      c.n += 1
      c.sy += Y(r.w[i])
      c.sf += FZ(r.f[i])
      c.ends[r.end] = (c.ends[r.end] ?? 0) + 1
      chan.set(key, c)
      if (prev) flows.set(`${prev}>${key}`, (flows.get(`${prev}>${key}`) ?? 0) + 1)
      prev = key
    }
  }
  const maxAt = {}
  for (const c of chan.values()) maxAt[c.i] = Math.max(maxAt[c.i] ?? 0, c.n)
  const dominant = (c) => Object.entries(c.ends).sort((a, b) => b[1] - a[1])[0][0]
  // Each channel links to the most likely tree reality near it, for clicking.
  const byDepth = {}
  for (const id of inside) (byDepth[tree.nodes[id].depth] ??= []).push(tree.nodes[id])
  const nearestReality = (t, y) => {
    const d = tree.steps.reduce((bd, s, k) => (byDepth[k] && Math.abs(s - t) < Math.abs(tree.steps[bd] - t) ? k : bd), tree.nodes[focus].depth)
    let best = null
    let score = Infinity
    for (const n of byDepth[d] ?? []) {
      const sc = Math.abs(Y(n.state.wealth) - y) - Math.log10(n.p + 1e-9) * 2
      if (sc < score) { score = sc; best = n }
    }
    return best?.id ?? focus
  }
  const minRuns = Math.max(2, runs.length * 0.004)
  const nodes = []
  for (const [key, c] of chan) {
    if (c.n < minRuns && c.i !== 0) continue
    const rel = Math.sqrt(c.n / maxAt[c.i])
    const a = dominant(c)
    const y = c.sy / c.n
    nodes.push({
      id: `br:${key}`, kind: 'channel', x: X(times[c.i], h), y, z: (c.sf / c.n) * 0.35,
      val: 0.3 + 14 * (c.n / runs.length), color: dim(ARCHETYPES[a].color, 0.15 + 0.85 * rel), bright: rel,
      share: c.n / runs.length, when: times[c.i], archetype: a, pick: nearestReality(times[c.i], y),
    })
  }
  const keep = new Set(nodes.map((n) => n.id))
  const links = []
  for (const [k, count] of flows) {
    if (count < minRuns) continue
    const [s, t] = k.split('>')
    if (!keep.has(`br:${s}`) || !keep.has(`br:${t}`)) continue
    const share = count / runs.length
    const tc = chan.get(t)
    links.push({
      source: `br:${s}`, target: `br:${t}`, kind: 'braid',
      color: dim(ARCHETYPES[dominant(tc)].color, 0.2 + 0.8 * Math.sqrt(share * 3)), width: 0.25 + 13 * share,
    })
  }
  const decor = () => {
    const g = new THREE.Group()
    // A sample of individual runs as faint threads under the channels.
    const sample = runs.filter((_, k) => k % Math.max(1, Math.floor(runs.length / 140)) === 0)
    for (const r of sample) {
      const pts = []
      for (let i = 0; i < NT; i++) pts.push(new THREE.Vector3(X(times[i], h), Y(r.w[i]), FZ(r.f[i]) * 0.35 - 6))
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: dim(ARCHETYPES[r.end].color, 0.35), transparent: true, opacity: 0.35 })))
    }
    tree.steps.forEach((t, d) => {
      if (t < times[0] - 1e-9) return
      g.add(sprite(tree.labels[d], 4.2, '#7f8aa3', new THREE.Vector3(X(t, h), Y(0.025) - 8, 0)))
    })
    return g
  }
  return { nodes, links, decor, camera: { x: 0, y: 0, z: 420 } }
}

// ---------- hourglass ----------
// A one-sheet hyperboloid with time running down the vertical axis.
//   Upper cone: the root drivers (your variables), broad at the top and
//   funnelling down into Now. The wider tiers hold the outside forces; the
//   tier nearest the waist holds what you bring.
//   Waist: Now at (0, 0, 0), with the first moves around it: the pivots.
//   Lower cone: the futures. Each ring is a moment in time. Distance from the
//   axis is how far a reality strays from the likely middle (variance and
//   disruption); its angle is the lens its story mostly runs through.
// Envelope: r(y) = R_WAIST * sqrt(1 + (y / C)^2).

export const LENSES = [
  { id: 'money', name: 'Financial', angle: Math.PI / 4 },
  { id: 'outside', name: 'Outside forces', angle: (3 * Math.PI) / 4 },
  { id: 'strain', name: 'Strain & risk', angle: (5 * Math.PI) / 4 },
  { id: 'people', name: 'People & meaning', angle: (7 * Math.PI) / 4 },
]
const EVENT_LENS = {
  flagship: 'money', capitalDry: 'money', easyMoney: 'money', moonWin: 'money', moonLoss: 'money', compound: 'money', squeeze: 'money',
  priceWar: 'outside', copycat: 'outside', incumbent: 'outside', platform: 'outside', compliance: 'outside',
  inflection: 'outside', aiBoost: 'outside', obsolete: 'outside', viral: 'outside',
  health: 'strain', recalibrate: 'strain',
  intro: 'people', commitment: 'people', keyLoss: 'people', pivot: 'people',
}
const LENS_ANGLE = Object.fromEntries(LENSES.map((l) => [l.id, l.angle]))
const R_WAIST = 14
const C_FLARE = 34
const envelope = (y) => R_WAIST * Math.sqrt(1 + (y / C_FLARE) ** 2)
// Driver tiers in the upper cone, widest (outside forces) at the top.
const DRIVER_TIER = { chaos: 4, world: 4, arena: 3, engine: 2, decision: 2, bond: 2, plan: 2, path: 2, personal: 1, you: 1, mine: 1 }

export function buildHourglass({ tree, ids, focus, selected, milestones, drivers }) {
  const { inside } = insideOf(tree, ids, focus)
  const h = tree.horizon
  const f = tree.nodes[focus]
  const sel = new Set(pathTo(tree, selected))
  const depths = [...new Set(inside.map((id) => tree.nodes[id].depth))].sort((a, b) => a - b)
  const first = depths[1]
  // Vertical position: Now at 0, the first moves just under the waist, later moments further down.
  const T = (t) => X(t, h) + 135
  const yOf = (n) => (n.depth === f.depth ? 0 : -(22 + (T(n.t) - T(tree.steps[first])) * 0.95))

  // How far each reality strays from the likely middle at its moment, as a probability-weighted rank.
  const byDepth = {}
  for (const id of inside) (byDepth[tree.nodes[id].depth] ??= []).push(tree.nodes[id])
  const frac = new Map()
  const spread = {}
  for (const d of depths) {
    const list = byDepth[d]
    const tot = list.reduce((a, n) => a + n.p, 0)
    const mean = (k) => list.reduce((a, n) => a + k(n) * n.p, 0) / tot
    const sd = (k, m) => Math.sqrt(list.reduce((a, n) => a + (k(n) - m) ** 2 * n.p, 0) / tot) || 1
    const lw = (n) => Math.log(n.state.wealth)
    const ks = [lw, (n) => n.state.fulfil / 25, (n) => n.state.stress / 25]
    const ms = ks.map(mean)
    const sds = ks.map((k, i) => sd(k, ms[i]))
    spread[d] = sds[0] + sds[1] * 0.5
    const dev = list.map((n) => ({ n, v: Math.sqrt(ks.reduce((a, k, i) => a + ((k(n) - ms[i]) / sds[i]) ** 2, 0) / 3) }))
    dev.sort((a, b) => a.v - b.v)
    let acc = 0
    for (const { n } of dev) {
      acc += n.p
      frac.set(n.id, acc / tot)
    }
  }
  const maxSpread = Math.max(...depths.map((d) => spread[d] ?? 0), 1e-6)

  // The lens: each event pushes the story toward its theme; the push fades with time.
  const vec = new Map([[focus, { x: 0, y: 0 }]])
  const angleOf = new Map([[focus, LENSES[0].angle]])
  const order = inside.slice().sort((a, b) => tree.nodes[a].depth - tree.nodes[b].depth)
  for (const id of order) {
    if (id === focus) continue
    const n = tree.nodes[id]
    const pv = vec.get(n.parent) ?? { x: 0, y: 0 }
    const pn = tree.nodes[n.parent]
    // Directions the user named: spread evenly round the waist, and their futures start out leaning that way.
    if (n.depth === 1 && n.direction != null && tree.directions?.length) {
      const a = (n.direction / tree.directions.length) * Math.PI * 2 + Math.PI / 4
      vec.set(id, { x: Math.cos(a) * 2.5, y: Math.sin(a) * 2.5 })
      angleOf.set(id, a)
      continue
    }
    let lens = EVENT_LENS[n.event?.id]
    if (n.notes.length) lens = 'strain'
    const impact = lens
      ? 0.3 + Math.abs(Math.log(n.state.wealth / pn.state.wealth)) + Math.abs(n.state.fulfil - pn.state.fulfil) / 30 + Math.abs(n.state.stress - pn.state.stress) / 30
      : 0
    const a = lens ? LENS_ANGLE[lens] : 0
    const v = { x: pv.x * 0.8 + Math.cos(a) * impact, y: pv.y * 0.8 + Math.sin(a) * impact }
    vec.set(id, v)
    angleOf.set(id, Math.hypot(v.x, v.y) > 0.05 ? Math.atan2(v.y, v.x) : (angleOf.get(n.parent) ?? LENSES[0].angle))
  }

  const maxP = {}
  for (const id of inside) maxP[tree.nodes[id].depth] = Math.max(maxP[tree.nodes[id].depth] ?? 0, tree.nodes[id].p)
  const nodes = []
  const links = []
  const slices = {}
  for (const id of inside) {
    const n = tree.nodes[id]
    const y = yOf(n)
    const isNow = id === focus
    const fr = isNow ? 0 : n.depth === first ? 1 : 0.08 + 0.92 * frac.get(id)
    const width = n.depth === first ? 1 : 0.45 + 0.55 * ((spread[n.depth] ?? 0) / maxSpread)
    const r = isNow ? 0 : n.depth === first ? envelope(y) * 1.5 : envelope(y) * width * fr
    const a = angleOf.get(id)
    const rel = Math.sqrt(n.p / maxP[n.depth])
    const on = sel.has(id)
    const bright = isNow || on ? 1 : 0.08 + 0.92 * rel
    nodes.push({
      id, kind: 'reality', n, x: r * Math.cos(a), y, z: r * Math.sin(a),
      color: on && !isNow ? '#ffffff' : dim(colorOf(n), bright), bright,
      val: isNow ? 3.5 : n.depth === first ? 3.2 : on ? 2.6 : 0.25 + 3 * rel,
      pivot: n.depth === first,
    })
    if (!isNow) {
      ;(slices[n.depth] ??= []).push({ id, a, fr, color: colorOf(n), p: n.p, rel })
      const path = on && sel.has(n.parent)
      links.push({
        source: n.parent, target: id, kind: 'reality',
        color: path ? '#ffffff' : dim(colorOf(n), bright * 0.85), width: path ? 1.6 : 0.08 + 2 * rel * rel,
      })
    }
  }

  // Root drivers in the upper cone, funnelling into Now.
  const tiers = {}
  for (const g of drivers) {
    const tier = DRIVER_TIER[g.id] ?? 1
    for (const v of g.vars) if (v.on) (tiers[tier] ??= []).push({ ...v, color: g.color, group: g.title })
  }
  for (const [tier, list] of Object.entries(tiers)) {
    const y = 26 + (Number(tier) - 1) * 34
    const r = envelope(y) * 0.92
    list.forEach((v, i) => {
      const a = (i / list.length) * Math.PI * 2 + Number(tier) * 0.35
      const strength = v.kind === 'choice' ? 0.6 : Math.abs((v.value ?? 50) - 50) / 50
      const id = `hg:var:${v.key}`
      nodes.push({
        id, kind: 'driver', key: v.key, label: v.label, group: v.group, value: v.value, choice: v.kind === 'choice' ? v.choiceLabel : null,
        x: r * Math.cos(a), y, z: r * Math.sin(a), val: 0.6 + strength * 3, color: v.color, bright: 1,
      })
      links.push({ source: id, target: focus, kind: 'driver', color: dim(v.color, 0.25 + 0.45 * strength), width: 0.15 + strength * 0.9 })
    })
  }

  const rings = depths.filter((d) => d !== f.depth).map((d) => {
    const y = yOf({ depth: d, t: tree.steps[d] })
    const width = d === first ? 1 : 0.45 + 0.55 * ((spread[d] ?? 0) / maxSpread)
    return { d, y, r: envelope(y) * width + 4, label: tree.labels[d] }
  })
  const tierRings = Object.keys(tiers).map((tier) => ({ y: 26 + (Number(tier) - 1) * 34, r: envelope(26 + (Number(tier) - 1) * 34) * 0.92 + 3 }))
  const decor = () => {
    const g = new THREE.Group()
    const circle = (y, r, color, opacity) => {
      const pts = []
      for (let j = 0; j <= 72; j++) pts.push(new THREE.Vector3(r * Math.cos((j / 72) * Math.PI * 2), y, r * Math.sin((j / 72) * Math.PI * 2)))
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity })))
    }
    // The hyperboloid skin: a faint surface from the top tier to the base.
    const yTop = tierRings.length ? Math.max(...tierRings.map((t) => t.y)) + 10 : 30
    const yBot = rings.length ? Math.min(...rings.map((r) => r.y)) - 6 : -200
    const SEG = 48
    const ROWS = 40
    const verts = []
    for (let i = 0; i <= ROWS; i++) {
      const y = yTop + ((yBot - yTop) * i) / ROWS
      const r = envelope(y) + 5
      for (let j = 0; j < SEG; j++) verts.push(r * Math.cos((j / SEG) * Math.PI * 2), y, r * Math.sin((j / SEG) * Math.PI * 2))
    }
    const index = []
    for (let i = 0; i < ROWS; i++) {
      for (let j = 0; j < SEG; j++) {
        const a = i * SEG + j
        const b = i * SEG + ((j + 1) % SEG)
        index.push(a, a + SEG, b, b, a + SEG, b + SEG)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
    geo.setIndex(index)
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x4da3ff, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false })))
    // Time slices.
    for (const ring of rings) {
      circle(ring.y, ring.r, 0x5a6890, 0.55)
      g.add(sprite(ring.label, 4, '#8b94a8', new THREE.Vector3(ring.r + 10, ring.y, 0)))
    }
    for (const t of tierRings) circle(t.y, t.r, 0x3a4260, 0.5)
    circle(0, R_WAIST + 2, 0xe8ecf5, 0.5)
    // Milestones every reality passes through.
    for (const m of milestones) {
      if (m.at <= f.t || m.at > h) continue
      const y = -(22 + (T(m.at) - T(tree.steps[first])) * 0.95)
      circle(y, envelope(y) + 8, 0x9f86c9, 0.9)
      g.add(sprite(`◆ ${m.label || MILESTONE_KINDS[m.kind]?.name}`, 4.2, '#a98fd0', new THREE.Vector3(-(envelope(y) + 20), y, 0)))
    }
    // Lens wedges: boundary lines down the lower cone, names at the rim.
    for (const l of LENSES) {
      const edge = l.angle - Math.PI / 4
      const pts = []
      for (let i = 0; i <= 24; i++) {
        const y = -6 + ((yBot + 6) * i) / 24
        const r = envelope(y) + 5
        pts.push(new THREE.Vector3(r * Math.cos(edge), y, r * Math.sin(edge)))
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x39425c, transparent: true, opacity: 0.7 })))
      const rr = envelope(yBot) + 16
      g.add(sprite(l.name, 4.4, '#aab3c5', new THREE.Vector3(rr * Math.cos(l.angle), yBot - 8, rr * Math.sin(l.angle))))
    }
    g.add(sprite('Root drivers', 4.4, '#aab3c5', new THREE.Vector3(0, yTop + 12, 0)))
    return g
  }
  return {
    nodes, links, decor, slices, lenses: LENSES,
    sliceLabels: Object.fromEntries(rings.map((r) => [r.d, r.label])),
    camera: { x: 0.35, y: 0.32, z: 1 },
  }
}
