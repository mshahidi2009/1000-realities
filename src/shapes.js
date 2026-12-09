// Four shapes that come out of the simulation itself, not drawn to order:
//   terrain   - a landscape of probability: likely futures carve valleys, rare high rewards stand as peaks
//   coral     - the tree grows like coral: bundled where little changes, fracturing at hinge moments,
//               dead-ending where a reality collapses
//   braid     - a braided river from fine-grained runs: strands split, then merge back into channels
//   hourglass - the cone of possibilities on a fine time grid, pinching at shared milestones
import * as THREE from 'three'
import SpriteText from 'three-spritetext'
import { ARCHETYPES, ARCHETYPE_ORDER, MILESTONE_KINDS, pathTo } from './engine.js'
import { X, Y, dim, buildTreeView } from './views.js'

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

export function buildHourglass({ tree, ids, focus, selected, traj, milestones }) {
  const h = tree.horizon
  const { times, runs } = traj
  const q = (xs, f) => xs[Math.min(xs.length - 1, Math.floor(f * xs.length))]
  const cone = times.map((t, i) => {
    const ys = runs.map((r) => Y(r.w[i])).sort((a, b) => a - b)
    const zs = runs.map((r) => FZ(r.f[i])).sort((a, b) => a - b)
    return { x: X(t, h), y10: q(ys, 0.1), y50: q(ys, 0.5), y90: q(ys, 0.9), z10: q(zs, 0.1), z50: q(zs, 0.5), z90: q(zs, 0.9) }
  })
  // The narrowest point after the start: the neck.
  const width = cone.map((c) => c.y90 - c.y10)
  const base = buildTreeView({ tree, ids, focus, selected, zMode: 'fulfil', mode: 'cone' })
  const marks = milestones.filter((m) => m.at > (times[0] ?? 0) && m.at <= h)
  const decor = () => {
    const g = new THREE.Group()
    for (const m of marks) {
      const i = times.findIndex((t) => t >= m.at)
      const c = cone[Math.max(0, i)]
      const pts = []
      for (let j = 0; j <= 48; j++) {
        const a = (j / 48) * Math.PI * 2
        pts.push(new THREE.Vector3(X(m.at, h), (c.y10 + c.y90) / 2 + ((c.y90 - c.y10) / 2 + 6) * Math.cos(a), (c.z10 + c.z90) / 2 + ((c.z90 - c.z10) / 2 + 6) * Math.sin(a)))
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x9f86c9 })))
      g.add(sprite(`◆ ${m.label || MILESTONE_KINDS[m.kind]?.name}`, 4.6, '#a98fd0', new THREE.Vector3(X(m.at, h), c.y90 + 18, 0)))
    }
    tree.steps.forEach((t, d) => {
      if (t < times[0] - 1e-9) return
      g.add(sprite(tree.labels[d], 4.2, '#7f8aa3', new THREE.Vector3(X(t, h), Math.min(...cone.map((c) => c.y10)) - 16, 0)))
    })
    return g
  }
  return { nodes: base.nodes, links: base.links, decor, cone, width, camera: { x: -40, y: 60, z: 380 } }
}
