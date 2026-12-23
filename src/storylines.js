// Mind map as storylines: the realities clustered into the 5–7 dominant narrative
// paths, with the odds on every branch.
//
// It starts with one storyline per direction (or one from here), each following
// every future beneath it. Then, again and again, it finds the single place where
// splitting a storyline in two separates its futures' endings the most (weighted
// by how many futures that touches) and splits there, until there are MAX
// storylines or no split is worth making. So the forks that remain are the ones
// that change how things end, and each storyline is labelled by its likeliest events.
import { ARCHETYPES, ARCHETYPE_ORDER, GOOD_SCORE } from './engine.js'
import { dim } from './views.js'

const MAX = 7
const MIN_GAIN = 0.004

export function storylines(tree, ids, focus) {
  const vis = new Set(ids)
  const f = tree.nodes[focus]
  const base = f.p || 1
  // Each node's endings by weight, and the leaves under it.
  const mix = new Map()
  const leavesOf = new Map()
  const walk = (id) => {
    const n = tree.nodes[id]
    const kids = n.children.filter((c) => vis.has(c))
    if (!kids.length) {
      mix.set(id, { [n.archetype]: n.p })
      leavesOf.set(id, [id])
      return
    }
    const m = {}
    const ls = []
    for (const c of kids) {
      walk(c)
      for (const [a, w] of Object.entries(mix.get(c))) m[a] = (m[a] ?? 0) + w
      ls.push(...leavesOf.get(c))
    }
    mix.set(id, m)
    leavesOf.set(id, ls)
  }
  walk(focus)
  const norm = (m) => {
    const t = Object.values(m).reduce((a, b) => a + b, 0) || 1
    return Object.fromEntries(ARCHETYPE_ORDER.map((a) => [a, (m[a] ?? 0) / t]))
  }
  const mixOf = (nodes) => norm(nodes.reduce((acc, n) => {
    for (const [a, w] of Object.entries(mix.get(n.id))) acc[a] = (acc[a] ?? 0) + w
    return acc
  }, {}))
  const tv = (a, b) => ARCHETYPE_ORDER.reduce((s, k) => s + Math.abs(a[k] - b[k]), 0) / 2
  const weight = (nodes) => nodes.reduce((a, n) => a + n.p, 0)
  const kidsOf = (nodes) => nodes.flatMap((n) => n.children.filter((c) => vis.has(c)).map((c) => tree.nodes[c]))
  const makeChain = (start) => {
    const levels = [start]
    for (let k = kidsOf(start); k.length; k = kidsOf(k)) levels.push(k)
    return { levels, children: [] }
  }
  // Split a set of nodes in two by how they end (two-means on their mix of endings).
  const twoMeans = (nodes) => {
    const v = nodes.map((n) => ({ n, m: norm(mix.get(n.id)), w: n.p }))
    const a = v.reduce((m, x) => (x.w > m.w ? x : m))
    const b = v.reduce((m, x) => (tv(x.m, a.m) > tv(m.m, a.m) ? x : m))
    if (tv(a.m, b.m) < 0.02) return null
    let ca = a.m
    let cb = b.m
    let A = []
    let B = []
    for (let it = 0; it < 6; it++) {
      A = []
      B = []
      for (const x of v) (tv(x.m, ca) <= tv(x.m, cb) ? A : B).push(x)
      if (!A.length || !B.length) return null
      const avg = (xs) => norm(xs.reduce((acc, x) => {
        for (const k of ARCHETYPE_ORDER) acc[k] = (acc[k] ?? 0) + x.w * x.m[k]
        return acc
      }, {}))
      ca = avg(A)
      cb = avg(B)
    }
    return [A.map((x) => x.n), B.map((x) => x.n)]
  }

  // Now, then one storyline per direction (or one from here).
  const root = { levels: [[f]], children: [] }
  const first = kidsOf([f])
  if (f.depth === 0 && first.some((n) => n.direction != null)) {
    const byDir = new Map()
    for (const n of first) byDir.set(n.direction, [...(byDir.get(n.direction) ?? []), n])
    root.children = [...byDir.values()].map(makeChain)
  } else if (first.length) root.children = [makeChain(first)]
  let ends = root.children.length ? [...root.children] : [root]

  while (ends.length < MAX) {
    let best = null
    for (const ch of ends) {
      for (let k = 1; k < ch.levels.length; k++) {
        const nodes = ch.levels[k]
        if (nodes.length < 2) continue
        const parts = twoMeans(nodes)
        if (!parts) continue
        const [A, B] = parts
        const wa = weight(A)
        const wb = weight(B)
        const gain = ((wa * wb) / (wa + wb) / base) * tv(mixOf(A), mixOf(B))
        if (!best || gain > best.gain) best = { ch, k, A, B, gain }
      }
    }
    if (!best || best.gain < MIN_GAIN) break
    best.ch.levels = best.ch.levels.slice(0, best.k)
    best.ch.children = [makeChain(best.A), makeChain(best.B)]
    ends = ends.filter((c) => c !== best.ch).concat(best.ch.children)
  }

  // As segments: each storyline's beats (one per step), its share, and where it ends.
  const segs = []
  const toSeg = (ch, parent) => {
    const beats = ch.levels
      .filter((nodes) => nodes[0].depth > f.depth)
      .map((nodes) => ({ members: nodes, lead: [...nodes].sort((a, b) => b.p - a.p)[0] }))
    // Named by its likeliest first reality, so a storyline keeps its id (and place) as the tree regrows.
    const first = [...ch.levels[0]].sort((a, b) => b.p - a.p)[0]
    const seg = { id: parent ? `st:${first.id}:${ch.levels[0].length}` : 'st:root', parent, beats, p: weight(ch.levels[0]) / base, children: [] }
    segs.push(seg)
    seg.children = ch.children.map((c) => toSeg(c, seg))
    seg.leaves = ch.levels[0].flatMap((n) => leavesOf.get(n.id))
    if (!seg.children.length) {
      const lw = seg.leaves.map((id) => tree.nodes[id])
      const tot = lw.reduce((a, n) => a + n.p, 0) || 1
      seg.mix = norm(Object.fromEntries(ARCHETYPE_ORDER.map((a) => [a, lw.filter((n) => n.archetype === a).reduce((s, n) => s + n.p, 0)])))
      seg.score = lw.reduce((a, n) => a + n.p * n.score, 0) / tot
      seg.good = lw.filter((n) => n.archetype !== 'collapse' && n.score >= GOOD_SCORE).reduce((a, n) => a + n.p, 0) / tot
      seg.top = ARCHETYPE_ORDER.map((a) => [a, seg.mix[a]]).sort((a, b) => b[1] - a[1])[0][0]
    }
    return seg
  }
  const top = toSeg(root, null)
  const endSegs = segs.filter((x) => !x.children.length && x.parent).sort((a, b) => b.p - a.p)
  return { top, segs, ends: endSegs }
}

const beatText = (tree, b) => {
  const ev = b.lead.event?.label ?? 'Now'
  return `${tree.labels[b.lead.depth]}: ${ev.length > 38 ? ev.slice(0, 37) + '…' : ev}`
}
// A storyline reads as its first beat and its last few, skipping repeats.
function beatLines(tree, beats) {
  const out = []
  for (const b of beats) if (!out.length || out.at(-1).lead.event?.label !== b.lead.event?.label) out.push(b)
  const keep = out.length > 4 ? [out[0], ...out.slice(-3)] : out
  return keep.map((b, i) => (i === 1 && keep.length < out.length ? `… ${beatText(tree, b)}` : beatText(tree, b)))
}

// On a phone a wide family tree shrinks until its labels can't be read, so the same
// storylines read as an indented outline instead: one row each, narrow and tall.
function outline({ tree, st, focus, selected }) {
  const IN = 11
  const LINE = 4.7
  const cut = (t) => (t.length > 34 ? `${t.slice(0, 33)}…` : t)
  const nodes = []
  const links = []
  let y = 0
  const add = (s, depth) => {
    const isEnd = !s.children.length && Boolean(s.parent)
    const share = `${Math.round(s.p * 100)}%`
    const beats = beatLines(tree, s.beats)
    const last = beats.length > 1 ? [beats[0], beats.at(-1)] : beats
    const text = !s.parent ? [focus === tree.rootId ? 'Now' : 'Here'] : isEnd ? last.map(cut) : [cut(`${share} · ${s.beats[0]?.lead.event?.label ?? 'Here'}`)]
    const end = isEnd ? `${share} · ${ARCHETYPES[s.top].name} · for you ${Math.round(s.score)}` : null
    const tall = (text.length + (end ? 1 : 0)) * LINE + 6.5
    const color = isEnd ? ARCHETYPES[s.top].color : s.parent ? '#c9d1e3' : '#e8ecf5'
    nodes.push({
      id: s.id, kind: 'story', seg: s, x: depth * IN, y: -(y + tall / 2), z: 0, color, val: 0.5 + 2 * s.p,
      text: end ? [end, ...text] : text, end: null, isEnd, side: true,
      pick: [...s.leaves].sort((a, b) => tree.nodes[b].p - tree.nodes[a].p)[0],
      lit: s.leaves.includes(selected),
    })
    if (s.parent) {
      links.push({
        source: s.parent.id, target: s.id, kind: 'story',
        color: dim(isEnd ? color : '#8fa6d6', 0.35 + 0.65 * Math.sqrt(s.p)), width: 0.3 + 2 * s.p,
      })
    }
    y += tall
    ;[...s.children].sort((a, b) => b.p - a.p).forEach((c) => add(c, depth + 1))
  }
  add(st.top, 0)
  for (const n of nodes) n.y += y / 2
  // The labels hang to the right of their dots, so say how much room they take.
  const wide = Math.max(...nodes.map((n) => n.x + 11 + 2.05 * Math.max(...n.text.map((t) => t.length))))
  const box = { x: [-5, wide], y: [-y / 2, y / 2], z: [0, 0] }
  return { nodes, links, decor: null, story: st, camera: { x: 0, y: 0, z: 1 }, box }
}

// Label text height on a computer screen, in map units. Spacing below is measured
// in it, so the labels can grow without running into each other.
export const STORY_TEXT = 6
const CHAR_W = 0.6 // a character's width, as a share of the text height (with room to spare)
// Labels wrap at these lengths, so the columns can sit close and the whole tree fits
// a screen without shrinking: forks sit between columns, endings have the right edge.
const FORK_WRAP = 24
const END_WRAP = 34

function wrap(lines, n) {
  const out = []
  for (const line of lines) {
    let cur = ''
    for (const word of line.split(' ')) {
      if (cur && (cur + ' ' + word).length > n) {
        out.push(cur)
        cur = '  ' + word
      } else cur = cur ? `${cur} ${word}` : word
    }
    if (cur) out.push(cur)
  }
  return out
}

export function buildStorylines({ tree, ids, focus, selected, phone }) {
  const st = storylines(tree, ids, focus)
  if (phone) return outline({ tree, st, focus, selected })
  const T = STORY_TEXT
  const nodes = []
  const links = []
  const X = 16 * T
  // Leaves stack downward, each as tall as its text; a fork sits level with the middle of its branches.
  let row = 0
  const tall = (s) => T * (1.4 + 1.15 * (wrap(beatLines(tree, s.beats), END_WRAP).length + 2))
  const place = (s, depth) => {
    s.depth = depth
    if (!s.children.length) {
      s.y = -(row + tall(s) / 2)
      row += tall(s) + T * 0.6
    } else {
      s.children.sort((a, b) => b.p - a.p).forEach((c) => place(c, depth + 1))
      s.y = s.children.reduce((a, c) => a + c.y, 0) / s.children.length
    }
  }
  place(st.top, 0)
  const mid = -row / 2
  // Every ending lines up in the last column, so their labels read down one side.
  const last = Math.max(...st.segs.map((s) => s.depth))
  const pick = (s) => [...s.leaves].sort((a, b) => tree.nodes[b].p - tree.nodes[a].p)[0]
  for (const s of st.segs) {
    const isEnd = !s.children.length && Boolean(s.parent)
    const color = isEnd ? ARCHETYPES[s.top].color : s.parent ? '#c9d1e3' : '#e8ecf5'
    const lines = s.beats.length ? beatLines(tree, s.beats) : [focus === tree.rootId ? 'Now' : 'Here']
    nodes.push({
      id: s.id, kind: 'story', seg: s, x: (isEnd ? last : s.depth) * X, y: s.y - mid, z: 0,
      color, val: 1.2 + 6 * s.p,
      text: s.parent ? [`${Math.round(s.p * 100)}% of futures`, ...wrap(lines, isEnd ? END_WRAP : FORK_WRAP)] : lines,
      end: isEnd ? `${ARCHETYPES[s.top].name} ${Math.round(s.mix[s.top] * 100)}% · for you ${Math.round(s.score)}` : null,
      pick: pick(s),
      lit: s.leaves.includes(selected),
    })
    if (s.parent) {
      links.push({
        source: s.parent.id, target: s.id, kind: 'story',
        color: dim(isEnd ? ARCHETYPES[s.top].color : '#8fa6d6', 0.35 + 0.65 * Math.sqrt(s.p)),
        width: 0.4 + 7 * s.p,
      })
    }
  }
  // The box the camera frames: the dots plus the labels, which hang to the right of the
  // endings, above the forks and to the left of Now.
  const widthOf = (n) => Math.max(...[...n.text, n.end ?? ''].map((t) => t.length)) * T * CHAR_W
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0
  for (const n of nodes) {
    const lines = n.text.length + (n.end ? 1 : 0)
    const w = widthOf(n)
    const h = lines * T * 1.15
    const isEnd = Boolean(n.end)
    const root = !n.seg.parent
    const cx = root ? n.x - 14 : isEnd ? n.x + w / 2 + 6 : n.x
    const cy = root || isEnd ? n.y : n.y + T * 0.7 + lines * T * 0.65
    x0 = Math.min(x0, cx - w / 2); x1 = Math.max(x1, cx + w / 2)
    y0 = Math.min(y0, cy - h / 2); y1 = Math.max(y1, cy + h / 2)
  }
  // A little margin all round, for the labels' padding and borders.
  const m = T * 1.5
  // Read head-on: a flat diagram, like a family tree.
  return { nodes, links, decor: null, story: st, camera: { x: 0, y: 0, z: 1 }, box: { x: [x0 - m, x1 + m], y: [y0 - m, y1 + m], z: [0, 0] } }
}
