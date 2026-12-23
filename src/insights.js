// Answer cards: what each layout found, in plain words.
// Every layout draws the same futures; each card answers the one question that
// layout is best at, from the part of the tree in view (the focus and below).
//   answer(view, ctx) -> { q, head, lines[], target?: { id, label } } or null

import { ARCHETYPES, ARCHETYPE_ORDER, GOOD_SCORE, pathTo, subtreeIds } from './engine.js'
import { outness } from './layoutEngine.js'

// The endings that read as going well, by label (used to pick which lane to explain).
export const GOOD = ['breakout', 'steady', 'freedom']
// Ending well *for this person*: a score of GOOD_SCORE+ on what they said matters, without breaking down.
const isGood = (n) => Boolean(n) && n.archetype !== 'collapse' && n.score >= GOOD_SCORE

const pct = (p) => `${Math.round(p * 100)}%`
const oneIn = (p) => (p > 0.5 ? 'more likely than not' : `about 1 in ${Math.round(1 / Math.max(p, 1e-9)).toLocaleString()}`)
const name = (a) => ARCHETYPES[a].name
const times = (w) => `×${w >= 10 ? w.toFixed(0) : w.toFixed(1)}`

// The questions, so the layout menu and the card speak the same words.
export const QUESTIONS = {
  likely: 'How likely is each ending?',
  spread: 'Which futures are safe bets, and which are long shots?',
  compare: 'Which direction serves you best?',
  time: 'How does it unfold over time?',
  decided: 'Where does it get decided?',
  why: 'Why does it end that way?',
  story: 'What are the main storylines?',
  pressure: 'How much pressure can it take?',
  chaos: 'Does a small edge snowball or wash out?',
}
export const VIEW_QUESTION = {
  honeycomb: 'likely', galaxy: 'likely', hexagon: 'likely', strands: 'likely',
  cone: 'time', river: 'time', braid: 'time', all: 'time',
  fractal: 'chaos', coral: 'decided', radial: 'decided',
  possibilities: 'spread', compare: 'compare',
  mindmap: 'story', terrain: 'pressure', web: 'why', hourglass: 'why', lanes: 'why',
}

// ---------- the futures in view ----------

function scope(tree, focus) {
  const base = tree.nodes[focus].p || 1
  const ids = subtreeIds(tree, focus)
  const leaves = ids.map((id) => tree.nodes[id]).filter((n) => !n.children.length)
  const lw = leaves.map((n) => ({ n, w: n.p / base }))
  // Each leaf's path from the focus down, and which ending sits under every node.
  const path = (leaf) => pathTo(tree, leaf.id).slice(pathTo(tree, focus).length).map((id) => tree.nodes[id])
  const under = new Map()
  for (const { n, w } of lw) {
    for (let cur = n.id; cur; cur = tree.nodes[cur].parent) {
      const m = under.get(cur) ?? {}
      m[n.archetype] = (m[n.archetype] ?? 0) + w
      under.set(cur, m)
      if (cur === focus) break
    }
  }
  const share = (id) => {
    const m = under.get(id) ?? {}
    const t = Object.values(m).reduce((a, b) => a + b, 0) || 1
    return Object.fromEntries(ARCHETYPE_ORDER.map((a) => [a, (m[a] ?? 0) / t]))
  }
  // The share of futures under a node that end well for you.
  const goodW = new Map()
  for (const { n, w } of lw) {
    if (!isGood(n)) continue
    for (let cur = n.id; cur; cur = tree.nodes[cur].parent) {
      goodW.set(cur, (goodW.get(cur) ?? 0) + w)
      if (cur === focus) break
    }
  }
  const total = (id) => Object.values(under.get(id) ?? {}).reduce((a, b) => a + b, 0) || 1
  const good = (id) => (goodW.get(id) ?? 0) / total(id)
  return { ids, leaves: lw, path, share, good, f: tree.nodes[focus] }
}

const sorted = (sh) => ARCHETYPE_ORDER.map((a) => [a, sh[a]]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])

// Weighted quantile of [value, weight] pairs.
function quantile(items, q) {
  const s = [...items].sort((a, b) => a[0] - b[0])
  const tot = s.reduce((a, x) => a + x[1], 0)
  let acc = 0
  for (const [v, w] of s) {
    acc += w
    if (acc >= q * tot) return v
  }
  return s.at(-1)?.[0] ?? 1
}

// How much the odds of each ending depend on which branch comes next (the same rule
// Fractal and Coral use to mark tipping points and hinges).
function splitScore(tree, sc, id) {
  const kids = tree.nodes[id].children
  if (kids.length < 2) return 0
  const here = sc.share(id)
  const tot = kids.reduce((a, c) => a + tree.nodes[c].p, 0) || 1
  let s = 0
  for (const c of kids) {
    const ch = sc.share(c)
    let tv = 0
    for (const a of ARCHETYPE_ORDER) tv += Math.abs(ch[a] - here[a])
    s += (tree.nodes[c].p / tot) * tv * 0.5
  }
  return s
}

function tippingPoint(tree, sc) {
  let best = null
  for (const id of sc.ids) {
    const n = tree.nodes[id]
    if (!n.children.length) continue
    const s = splitScore(tree, sc, id) * Math.sqrt(n.p / (sc.f.p || 1))
    if (!best || s > best.s) best = { id, s }
  }
  if (!best || best.s < 0.03) return null
  const n = tree.nodes[best.id]
  const kids = n.children.map((c) => ({ c: tree.nodes[c], sh: sc.share(c), g: sc.good(c) }))
  // Say it as "ends well" when the branches differ in that; otherwise name the ending that swings most.
  // A pivot event always ends as a pivot, which says nothing, so pivots aren't the ending we name.
  const gg = kids.map((x) => x.g)
  if (Math.max(...gg) - Math.min(...gg) >= 0.15) {
    kids.sort((x, y) => y.g - x.g)
    return { n, a: null, hi: { c: kids[0].c, g: kids[0].g }, lo: { c: kids.at(-1).c, g: kids.at(-1).g } }
  }
  let a = ARCHETYPE_ORDER[0]
  let gap = -1
  for (const k of ARCHETYPE_ORDER.filter((x) => x !== 'pivot')) {
    const v = kids.map((x) => x.sh[k])
    if (Math.max(...v) - Math.min(...v) > gap) {
      gap = Math.max(...v) - Math.min(...v)
      a = k
    }
  }
  kids.sort((x, y) => y.sh[a] - x.sh[a])
  return { n, a, hi: { c: kids[0].c, g: kids[0].sh[a] }, lo: { c: kids.at(-1).c, g: kids.at(-1).sh[a] } }
}
// "ends Asymmetric Breakout 60% of the time" for the ending a tipping point swings.
const swing = (tp) => `"${tp.hi.c.event.label}" ends ${tp.a ? name(tp.a) : 'well'} ${pct(tp.hi.g)} of the time, "${tp.lo.c.event.label}" ${pct(tp.lo.g)}`

// When every future ends well, "ending well" can't tell paths apart: compare the best ending instead.
function goalOf(sc, focus) {
  const sh = sc.share(focus)
  const good = sc.good(focus)
  if (good > 0.03 && good < 0.97) return { test: isGood, word: 'good', share: (id) => sc.good(id) }
  const a = good >= 0.97 ? 'breakout' : 'stall'
  const k = sh[a] > 0.02 && sh[a] < 0.98 ? a : sorted(sh)[0]?.[0]
  const note = good >= 0.97 ? `Every future here ends well, so this compares ${name(k)} with the rest.` : `Almost nothing here ends well, so this compares ${name(k)} with the rest.`
  return { test: (n) => n.archetype === k, word: name(k), share: (id) => sc.share(id)[k], note }
}

// How often an event appears on the paths to an ending, vs on every other path.
function eventLift(tree, sc, test) {
  const rows = new Map()
  let inW = 0
  let outW = 0
  for (const { n, w } of sc.leaves) {
    const hit = test(n)
    if (hit) inW += w
    else outW += w
    const seen = new Set(sc.path(n).map((x) => x.event?.id).filter((e) => e && !e.startsWith('dir-') && e !== 'pivot'))
    for (const e of seen) {
      const r = rows.get(e) ?? { label: sc.path(n).find((x) => x.event?.id === e).event.label, a: 0, b: 0 }
      if (hit) r.a += w
      else r.b += w
      rows.set(e, r)
    }
  }
  if (inW < 0.02 || outW < 0.02) return []
  return [...rows.values()]
    .map((r) => ({ ...r, a: r.a / inW, b: r.b / outW }))
    .filter((r) => r.a >= 0.2)
    .sort((x, y) => y.a - y.b - (x.a - x.b))
}

// ---------- one answer per question ----------

function likely(view, { tree, focus }) {
  const sc = scope(tree, focus)
  const sh = sc.share(focus)
  const order = sorted(sh)
  if (!order.length) return null
  const [[a, pa], second, third] = order
  const lines = []
  if (view === 'galaxy') {
    const [ra, rp] = order.at(-1)
    lines.push(`The faintest constellation is ${name(ra)}: ${pct(rp)} of futures. Rare, but on the map.`)
  } else if (view === 'hexagon' && second) {
    lines.push(`Your futures pull hardest between ${name(a)} and ${name(second[0])}: the two biggest facets.`)
  } else if (view === 'honeycomb') {
    const n = sc.leaves.filter(({ n }) => n.archetype === a).length
    lines.push(`${n.toLocaleString()} of the ${sc.leaves.length.toLocaleString()} cells end ${name(a)}; brighter cells are likelier, so the share above is by likelihood, not by count.`)
  } else if (second) {
    lines.push(`Then ${name(second[0])} ${pct(second[1])}${third ? ` and ${name(third[0])} ${pct(third[1])}` : ''}.`)
  }
  lines.push(`End well for you (${GOOD_SCORE}+ on what matters to you): ${pct(sc.good(focus))} · ${name('collapse')}: ${pct(sh.collapse)}.`)
  const goodW = sc.leaves.filter(({ n }) => isGood(n)).reduce((a, x) => a + x.w, 0)
  const hot = sc.leaves.filter(({ n }) => isGood(n) && n.strain).reduce((a, x) => a + x.w, 0)
  if (goodW > 0 && hot / goodW >= 0.05) lines.push(`⚠ ${pct(hot / goodW)} of those are running hot: close to burnout despite the label.`)
  // Comparing the directions is the most useful thing a "how likely" view can say.
  const dirs = sc.f.depth === 0 ? sc.f.children.map((c) => tree.nodes[c]).filter((c) => c.direction != null) : []
  if (dirs.length > 1) {
    const g = dirs.map((d) => ({ d, g: sc.good(d.id) })).sort((x, y) => y.g - x.g)
    lines.push(`Best for what matters to you: ${tree.directions[g[0].d.direction]} (${pct(g[0].g)} end well), vs ${tree.directions[g.at(-1).d.direction]} (${pct(g.at(-1).g)}).`)
  }
  const top = sc.leaves.filter(({ n }) => n.archetype === a).sort((x, y) => y.w - x.w)[0]
  return {
    head: `Most likely: ${name(a)}, ${pct(pa)} of futures.`,
    lines,
    target: top && { id: top.n.id, label: `Show the likeliest ${name(a)} future` },
  }
}

function cone({ tree, focus, metric }) {
  const sc = scope(tree, focus)
  const last = tree.steps.length - 1
  const byDepth = []
  for (let d = sc.f.depth + 1; d <= last; d++) {
    const items = sc.ids.map((id) => tree.nodes[id]).filter((n) => n.depth === d).map((n) => [n.state.wealth, n.p])
    if (items.length) byDepth.push({ d, lo: quantile(items, 0.1), mid: quantile(items, 0.5), hi: quantile(items, 0.9) })
  }
  const end = byDepth.at(-1)
  if (!end) return null
  const lines = [`Typical: ${times(end.mid)}. The luckiest 10% beat ${times(end.hi)}; the unluckiest 10% fall below ${times(end.lo)}.`]
  let jump = null
  for (let i = 1; i < byDepth.length; i++) {
    const g = Math.log(byDepth[i].hi / byDepth[i].lo) - Math.log(byDepth[i - 1].hi / byDepth[i - 1].lo)
    if (!jump || g > jump.g) jump = { g, a: byDepth[i - 1].d, b: byDepth[i].d }
  }
  if (jump && jump.g > 0.05) lines.push(`The range widens most between ${tree.labels[jump.a]} and ${tree.labels[jump.b]}: that's where luck matters most.`)
  return { head: `By ${tree.labels[end.d]}, the middle 80% land between ${times(end.lo)} and ${times(end.hi)} ${metric.toLowerCase()}.`, lines }
}

function flow(view, { tree, focus }) {
  const sc = scope(tree, focus)
  const last = tree.steps.length - 1
  const mid = Math.max(sc.f.depth + 1, Math.floor((sc.f.depth + last) / 2))
  if (mid >= last) return null
  const atNode = (leaf) => sc.path(leaf).find((x) => x.depth === mid)
  const at = (leaf) => atNode(leaf)?.archetype
  const groups = {}
  let stay = 0
  for (const { n, w } of sc.leaves) {
    const a = at(n)
    if (!a) continue
    const g = (groups[a] ??= { w: 0, to: {} })
    g.w += w
    g.to[n.archetype] = (g.to[n.archetype] ?? 0) + w
    if (a === n.archetype) stay += w
  }
  let leak = null
  for (const [a, g] of Object.entries(groups)) {
    if (g.w < 0.08) continue
    for (const [b, w] of Object.entries(g.to)) {
      if (b === a) continue
      const fr = w / g.w
      if (!leak || fr > leak.fr) leak = { a, b, fr }
    }
  }
  const word = view === 'braid' ? 'streams' : 'futures'
  const lines = []
  if (leak && leak.fr >= 0.1) lines.push(`Of the ${word} that look ${name(leak.a)} at ${tree.labels[mid]}, ${pct(leak.fr)} end ${name(leak.b)} by ${tree.labels[last]}.`)
  const late = sc.leaves.filter(({ n }) => isGood(n) && !isGood(atNode(n))).reduce((s, x) => s + x.w, 0)
  if (late >= 0.03) lines.push(`${pct(late)} of futures only turn good for you after ${tree.labels[mid]}: early looks aren't the verdict.`)
  return { head: `${pct(stay)} of ${word} keep the outcome they show at ${tree.labels[mid]}.`, lines }
}

function every({ tree, focus }) {
  const sc = scope(tree, focus)
  const top = [...sc.leaves].sort((a, b) => b.n.pathP - a.n.pathP)[0]
  if (!top) return null
  const steps = sc.path(top.n).map((x) => x.event?.label).filter(Boolean)
  return {
    head: `The single likeliest future (${oneIn(top.n.pathP / (sc.f.pathP || 1))}) ends ${name(top.n.archetype)}.`,
    lines: [steps.join(' → '), `Even the likeliest single path is rare: the odds live in the crowd, not one line.`],
    target: { id: top.n.id, label: 'Show this future' },
  }
}

function decided(view, { tree, focus }) {
  const sc = scope(tree, focus)
  const tp = tippingPoint(tree, sc)
  if (view === 'coral') {
    const sh = sc.share(focus)
    const lines = []
    if (sh.collapse > 0) {
      // Where each collapsing future first breaks, and what came just before.
      const when = {}
      const after = {}
      for (const { n, w } of sc.leaves) {
        if (n.archetype !== 'collapse') continue
        const brk = sc.path(n).find((x) => x.archetype === 'collapse')
        if (!brk) continue
        when[brk.depth] = (when[brk.depth] ?? 0) + w
        if (brk.event) after[brk.event.label] = (after[brk.event.label] ?? 0) + w
      }
      const d = Object.entries(when).sort((a, b) => b[1] - a[1])[0]
      const e = Object.entries(after).sort((a, b) => b[1] - a[1])[0]
      if (d) lines.push(`Most break by ${tree.labels[d[0]]}${e ? `, usually right after "${e[0]}"` : ''}.`)
    }
    const hot = sc.leaves.filter(({ n }) => n.strain).reduce((a, x) => a + x.w, 0)
    if (hot >= 0.02) lines.push(`Another ${pct(hot)} haven't broken but are running hot (stress 70+ or energy 25 or less).`)
    if (tp) lines.push(`The sharpest hinge is at ${tree.labels[tp.n.depth]}: ${swing(tp)}.`)
    const worst = sc.leaves.filter(({ n }) => n.archetype === 'collapse').sort((a, b) => b.w - a.w)[0]
    return {
      head: sh.collapse > 0 ? `${pct(sh.collapse)} of futures hit a dead end (${name('collapse')}).` : 'No future on this map collapses.',
      lines,
      target: worst ? { id: worst.n.id, label: 'Show the likeliest dead end' } : tp && { id: tp.n.id, label: 'Show the hinge' },
      isolate: worst ? { ids: sc.leaves.filter(({ n }) => n.archetype === 'collapse').map(({ n }) => n.id), label: 'dead ends' } : null,
    }
  }
  if (view === 'radial') {
    // How settled each ring is: how much of each branch already points to one ending.
    const last = tree.steps.length - 1
    const rings = []
    for (let d = sc.f.depth + 1; d < last; d++) {
      const nodes = sc.ids.map((id) => tree.nodes[id]).filter((n) => n.depth === d)
      const tot = nodes.reduce((a, n) => a + n.p, 0) || 1
      rings.push({ d, s: nodes.reduce((a, n) => a + (n.p / tot) * Math.max(...Object.values(sc.share(n.id))), 0) })
    }
    if (!rings.length) return null
    const first = rings.find((r) => r.s >= 0.7)
    return {
      head: first ? `By ${tree.labels[first.d]}, most branches already point to one ending.` : `Endings stay open late: even at ${tree.labels[rings.at(-1).d]}, most branches can still go several ways.`,
      lines: [
        `How settled each ring is: ${rings.map((r) => `${tree.labels[r.d]} ${pct(r.s)}`).join(' · ')}.`,
        !first ? 'Late events still swing it, so early setbacks are recoverable.' : rings.indexOf(first) <= 1 ? 'What happens early decides most of it.' : 'It settles gradually: the middle stretch matters more than the first moves.',
      ],
    }
  }
  if (!tp) return { head: 'No single moment decides this map: the odds shift a little at every step.', lines: [] }
  return {
    head: `The biggest tipping point is at ${tree.labels[tp.n.depth]}, after "${tp.n.event?.label ?? 'Now'}".`,
    lines: [tp.a ? `What comes next swings ${name(tp.a)} the most: ${swing(tp)}.` : `What comes next decides whether it ends well: ${swing(tp)}.`],
    target: { id: tp.n.id, label: 'Show the tipping point' },
  }
}

function why(view, { tree, focus, web }) {
  if (view === 'web') {
    if (!web) return null
    const ids = Object.fromEntries(web.nodes.map((n) => [n.id, n]))
    const lever = web.links.filter((l) => String(l.source.id ?? l.source).startsWith('var-') && String(l.target.id ?? l.target).startsWith('ev-')).sort((a, b) => b.strength - a.strength)[0]
    const traps = web.nodes.filter((n) => n.kind === 'trap' && n.active)
    if (!lever) return null
    const v = ids[lever.source.id ?? lever.source]
    const e = ids[lever.target.id ?? lever.target]
    const more = lever.sign > 0 ? 'more' : 'less'
    return {
      head: `Your biggest lever: ${v.label}.`,
      lines: [
        v.choice
          ? `This choice makes "${e.label}" ${more} likely than the other options would: the biggest shift of any variable.`
          : `Raising it makes "${e.label}" ${more} likely: the biggest shift of any variable.`,
        traps.length ? `${traps.length === 1 ? 'One delayed trap is' : `${traps.length} delayed traps are`} active: ${traps.map((t) => t.label).join(', ')}.` : 'No delayed traps are active.',
      ],
    }
  }
  const sc = scope(tree, focus)
  if (view === 'hourglass') {
    let from = sc.f
    while (from.children.length === 1) from = tree.nodes[from.children[0]]
    const goal = goalOf(sc, focus)
    const kids = from.children.map((c) => ({ c: tree.nodes[c], g: goal.share(c) })).sort((a, b) => b.g - a.g)
    if (kids.length < 2) return null
    const ends = goal.word === 'good' ? 'ends well' : `ends ${goal.word}`
    const hi = kids[0]
    const lo = kids.at(-1)
    const lab = (k) => (k.c.direction != null ? tree.directions[k.c.direction] : k.c.event.label)
    const move = from === sc.f ? 'Your first move' : `The first real fork (${tree.labels[kids[0].c.depth]})`
    return hi.g - lo.g < 0.1
      ? { head: `${move} barely matters here: every branch ${ends} about ${pct(goal.share(from.id))} of the time.`, lines: ['What happens later decides it. Look at the drivers above the waist.'] }
      : { head: `${move} matters: "${lab(hi)}" ${ends} ${pct(hi.g)} of the time, "${lab(lo)}" ${pct(lo.g)}.`, lines: ['Hover an ending to trace which drivers fed it.'], target: { id: hi.c.id, label: 'Show the best branch' } }
  }
  if (view === 'lanes') {
    const sh = sc.share(focus)
    const lines = []
    const badEnd = ['collapse', 'stall'].filter((a) => sh[a] >= 0.03).sort((a, b) => sh[b] - sh[a])[0]
    const goodEnd = GOOD.filter((a) => sh[a] >= 0.03).sort((a, b) => sh[b] - sh[a])[0]
    let head = null
    for (const a of [badEnd, goodEnd].filter(Boolean)) {
      const top = eventLift(tree, sc, (n) => n.archetype === a)[0]
      if (!top || top.a - top.b < 0.05) continue
      const s = `${name(a)} most often follows "${top.label}": it's on ${pct(top.a)} of those paths vs ${pct(top.b)} of the rest.`
      if (!head) head = s
      else lines.push(s)
    }
    return head ? { head, lines } : null
  }
  // Mind map: which event most raises, and most lowers, the odds of ending well.
  const goal = goalOf(sc, focus)
  const rows = eventLift(tree, sc, (n) => goal.test(n))
  if (!rows.length) return null
  const up = rows[0]
  const paths = goal.word === 'good' ? 'good paths' : `${goal.word} paths`
  // The event that most often sits on the other paths: compare every event, not just the common ones.
  const lines = []
  const down = eventLift(tree, sc, (n) => !goal.test(n))[0]
  if (down && down.label !== up.label && down.a - down.b >= 0.05) lines.push(`The one that pulls away most: "${down.label}" (on ${pct(down.a)} of the other paths vs ${pct(down.b)} of ${paths}).`)
  if (goal.note) lines.push(goal.note)
  return { head: `The event that helps most: "${up.label}". It's on ${pct(up.a)} of ${paths} vs ${pct(up.b)} of the rest.`, lines }
}

// ---------- storylines, terrain and sensitivity ----------

function story({ tree, data }) {
  const st = data?.story
  if (!st?.ends.length) return null
  // A storyline is named by the event where it splits off, and where it ends up if that differs.
  const beat = (s) => {
    const a = s.beats[0]?.lead.event?.label ?? 'this branch'
    const b = s.beats.at(-1)?.lead.event?.label
    return b && b !== a ? `${a} … ${b}` : a
  }
  const top = st.ends[0]
  const risky = [...st.ends].sort((a, b) => a.good - b.good)[0]
  const best = [...st.ends].sort((a, b) => b.good - a.good)[0]
  const lines = [`Likeliest: "${beat(top)}" (${pct(top.p)} of futures), mostly ${name(top.top)}; ${pct(top.good)} end well for you.`]
  if (best !== top && best.good > top.good) lines.push(`Best for you: "${beat(best)}", ${pct(best.good)} end well (${pct(best.p)} of futures).`)
  const showRisk = st.ends.length > 1 && risky.good < 0.5
  if (showRisk && risky !== top) lines.push(`Riskiest: "${beat(risky)}", only ${pct(risky.good)} end well (${pct(risky.p)} of futures).`)
  lines.push('Click a storyline to isolate it, then switch layouts to trace it.')
  return {
    head: `${st.ends.length} storyline${st.ends.length === 1 ? '' : 's'} cover ${tree.leaves.toLocaleString()} futures.`,
    lines,
    isolate: showRisk ? { ids: risky.leaves, label: `storyline: ${beat(risky)}`, button: `Isolate the ${risky === top ? 'likeliest' : 'riskiest'} storyline (${risky.leaves.length})` } : null,
  }
}

function pressure({ data }) {
  if (!data) return null
  const c = data.cliff
  const n = (data.n ?? 0).toLocaleString()
  const where = (c) => (c.axis === 'x' ? `past about ${c.pressure.toFixed(1)} outside shocks` : `once stress peaks above about ${Math.round(c.peak)}`)
  const drop = (c) => `the score drops from ${Math.round(c.top)} to ${Math.round(c.bottom)}`
  const trace = 'Switch to the Mind map or Timeline lanes to trace what led there.'
  // An isolated set, measured against the full map's cliff.
  if (c?.inherited) {
    const all = c.count && c.count >= 0.8 * data.n
    if (all) {
      return {
        head: `All ${c.count === data.n ? n : `but ${(data.n - c.count).toLocaleString()} of these ${n}`} fell off the full map's cliff: ${where(c)}, ${drop(c)}.`,
        lines: [`Their score averages ${Math.round(data.mean)} for you. The dashed red line is the cliff's edge on the full map.`, trace],
      }
    }
    if (c.count) {
      return {
        head: `${c.count.toLocaleString()} of these ${n} fall off the full map's cliff: ${where(c)}, ${drop(c)}.`,
        lines: [`The rest stay on the high ground or never get that far. The dashed red line is the cliff's edge on the full map.`, trace],
        isolate: { ids: c.ids, label: 'fell off the cliff' },
      }
    }
    return {
      head: `None of these ${n} fall off the full map's cliff (${where(c)}).`,
      lines: [
        c.beyondCount
          ? `${c.beyondCount.toLocaleString()} of them go past the edge and still end well: they take the pressure.`
          : 'None of them get that far: they never face the pressure that tips the others.',
        `Their score averages ${Math.round(data.mean)} for you. The dashed red line is the cliff's edge on the full map.`,
      ],
    }
  }
  if (data.tooFew) {
    return {
      head: `Too few realities here (${n}) to read the shape of the ground.`,
      lines: [`Their score averages ${Math.round(data.mean)} for you. Show all, or isolate a larger set, to look for a cliff.`],
    }
  }
  if (!c) {
    return {
      head: data.isolated
        ? `No cliff among these ${n}, and none on the full map: the score eases down as pressure rises.`
        : 'No cliff: your score eases down as pressure rises, with no sudden drop.',
      lines: [`Across the map the score averages ${Math.round(data.mean)}. Higher ground is where the plan copes; lower ground is where it strains.`],
    }
  }
  return {
    head: `${data.isolated ? `Among these ${n}, a cliff the full map smooths over: ` : 'A cliff: '}${where(c)}, ${drop(c)}.`,
    lines: [
      c.axis === 'x'
        ? `${c.count} realities (${pct(c.share)}) fall off it: the shocks from outside, not your own bets, are what tip them.`
        : `${c.count} realities (${pct(c.share)}) fall off it. Outside shocks alone only wear the score down slowly; running this hot is what breaks it.`,
      'Isolate them, then switch to the Mind map or Timeline lanes to trace what led there.',
    ],
    isolate: { ids: c.ids, label: 'fell off the cliff' },
  }
}

function chaos({ tree, focus, sens }) {
  if (!sens) return null
  const h = sens.here
  const at = (frac) => {
    const i = Math.round(frac * (h.times.length - 1))
    return `×${h.amp[i].toFixed(1)} by ${timeLabelOf(tree, h.times[i])}`
  }
  const kids = Object.entries(sens.kids).map(([id, s]) => ({ n: tree.nodes[id], s })).filter((k) => k.n)
  kids.sort((a, b) => b.s.final - a.s.final)
  const lab = (k) => (k.n.direction != null && tree.nodes[focus].depth === 0 ? tree.directions[k.n.direction] : k.n.event.label)
  const lines = [`Over time: ${at(0.25)}, ${at(0.5)}, ${at(1)}. It changes the ending in ${pct(h.flip)} of futures.`]
  if (kids.length > 1 && kids[0].s.final - kids.at(-1).s.final > 0.3) {
    lines.push(`Most chaotic next: "${lab(kids[0])}" (×${kids[0].s.final.toFixed(1)}). Most stable: "${lab(kids.at(-1))}" (×${kids.at(-1).s.final.toFixed(1)}).`)
  }
  const a = h.final
  return {
    head: a >= 1.6
      ? `A small edge snowballs: a 1% better start ends ${a.toFixed(1)}× further apart.`
      : a <= 0.8
        ? `A small edge washes out: a 1% better start fades to ×${a.toFixed(1)} by the end.`
        : `A small edge holds roughly steady (×${a.toFixed(1)}): neither snowballs nor fades.`,
    lines,
    target: kids[0] && { id: kids[0].n.id, label: 'Show the most chaotic branch' },
  }
}
// Possibilities: the core of likely, steady endings against the shell of long shots.
function spread({ tree, focus }) {
  const sc = scope(tree, focus)
  if (sc.leaves.length < 4) return null
  const far = outness(sc.leaves.map(({ n }) => n))
  const core = sc.leaves.filter(({ n }) => far(n) < 0.5)
  const shell = sc.leaves.filter(({ n }) => far(n) >= 0.5)
  const sum = (xs) => xs.reduce((a, x) => a + x.w, 0)
  const goodOf = (xs) => (sum(xs) > 0 ? xs.filter(({ n }) => isGood(n)).reduce((a, x) => a + x.w, 0) / sum(xs) : 0)
  const pc = sum(core)
  const lines = [
    `The core holds ${core.length.toLocaleString()} realities and ${pct(pc)} of the odds; ${pct(goodOf(core))} of them end well for you (${GOOD_SCORE}+).`,
    `The outer shell holds ${shell.length.toLocaleString()} long shots and wild swings; ${pct(goodOf(shell))} of those end well.`,
  ]
  const g = goodOf(core) - goodOf(shell)
  lines.push(
    Math.abs(g) < 0.08
      ? 'Safe bets and long shots end well about as often: luck widens the spread more than it changes the verdict.'
      : g > 0
        ? 'The safe bets are your better bets: the long shots mostly add risk, not reward.'
        : 'The long shots end well more often than the safe bets: this plan pays for taking chances.'
  )
  const luckyShots = shell.filter(({ n }) => isGood(n)).map(({ n }) => n.id)
  const top = [...core].sort((x, y) => y.w - x.w)[0]
  return {
    head: `${pct(pc)} of your futures are safe bets near the core.`,
    lines,
    target: top && { id: top.n.id, label: 'Show the likeliest safe bet' },
    isolate: luckyShots.length ? { ids: luckyShots, label: 'long shots that end well', button: `Isolate the ${luckyShots.length.toLocaleString()} long shots that end well` } : undefined,
  }
}

// Compare: which direction ends well for you most often, and where they differ most.
function compare({ tree, focus, data }) {
  const sc = scope(tree, focus)
  const dirs = sc.f.depth === 0 ? sc.f.children.map((c) => tree.nodes[c]).filter((c) => c.direction != null) : []
  if (dirs.length < 2) {
    // The trade-off view: how the futures split between upside and wellbeing.
    const pts = (data?.nodes ?? []).filter((n) => n.kind === 'reality' && n.n)
    const tot = pts.reduce((a, n) => a + n.n.p, 0) || 1
    const left = pts.filter((n) => n.x < -25).reduce((a, n) => a + n.n.p, 0) / tot
    const right = pts.filter((n) => n.x > 25).reduce((a, n) => a + n.n.p, 0) / tot
    return {
      head: 'Add two directions to compare them head to head.',
      lines: [
        `Meanwhile, the trade-off: ${pct(left)} of futures lean toward upside at wellbeing's expense, ${pct(right)} the other way, and the rest balance the two.`,
        `End well for you (${GOOD_SCORE}+ on what matters to you): ${pct(sc.good(focus))}.`,
      ],
    }
  }
  const rows = dirs.map((d) => ({ d, name: tree.directions[d.direction], g: sc.good(d.id), sh: sc.share(d.id) })).sort((x, y) => y.g - x.g)
  const best = rows[0]
  const worst = rows.at(-1)
  // The ending whose odds differ most between the best and the worst direction.
  const diff = ARCHETYPE_ORDER.map((a) => [a, best.sh[a] - worst.sh[a]]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0]
  const lines = rows.map((r) => `${r.name}: ${pct(r.g)} end well · ${name('collapse')} ${pct(r.sh.collapse)} · mostly ${name(sorted(r.sh)[0][0])}.`)
  if (diff && Math.abs(diff[1]) >= 0.03) {
    lines.push(`The biggest difference: ${name(diff[0])}, ${pct(best.sh[diff[0]])} with ${best.name} vs ${pct(worst.sh[diff[0]])} with ${worst.name}.`)
  }
  lines.push('Each star sits nearest the direction that makes it likelier, as if you leaned equally: your lean changes the odds below, not the positions.')
  const head = best.g - worst.g < 0.03
    ? `${best.name} and ${worst.name} end well about equally often (${pct(best.g)} vs ${pct(worst.g)}).`
    : `${best.name} ends well for you more often: ${pct(best.g)} vs ${pct(worst.g)} for ${worst.name}.`
  return { head, lines, target: { id: best.d.id, label: `Look at ${best.name} alone` } }
}

const timeLabelOf = (tree, t) => {
  const i = tree.steps.findIndex((x) => x >= t - 1e-6)
  if (i >= 0 && Math.abs(tree.steps[i] - t) < 0.05 * tree.horizon) return tree.labels[i]
  return t >= 1 ? `${t.toFixed(t < 3 ? 1 : 0)} yr` : `${Math.round(t * 12)} mo`
}

export function answer(view, ctx) {
  const q = VIEW_QUESTION[view]
  if (!q) return null
  let a = null
  try {
    if (q === 'likely') a = likely(view, ctx)
    else if (q === 'story') a = story(ctx)
    else if (q === 'pressure') a = pressure(ctx)
    else if (q === 'chaos') a = chaos(ctx)
    else if (q === 'spread') a = spread(ctx)
    else if (q === 'compare') a = compare(ctx)
    else if (view === 'cone') a = cone(ctx)
    else if (view === 'all') a = every(ctx)
    else if (q === 'time') a = flow(view, ctx)
    else if (q === 'decided') a = decided(view, ctx)
    else a = why(view, ctx)
  } catch {
    a = null
  }
  return a && { q: QUESTIONS[q], ...a }
}
