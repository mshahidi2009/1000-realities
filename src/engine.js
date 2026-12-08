// The reality engine. From a set of variables and a seed it grows a tree of
// futures over a chosen time horizon (1–30 years). There are always five
// steps after Now, spaced like 6 months → 1 → 2 → 5 → 10 years on a 10-year
// horizon, with four branches per step (4^5 = 1,024 realities at the horizon,
// however long it is). A what-if fork re-grows
// one node's branch with its own variables and six branches per step.
//
// Everything is deterministic: the same variables, seed and forks always
// grow the same tree.

export const HORIZON = { min: 1, max: 30, def: 10 }
const STEP_FRACTIONS = [0, 0.05, 0.1, 0.2, 0.5, 1]

// Years at depth 0..5 for a horizon in years.
export const stepsFor = (horizon) => STEP_FRACTIONS.map((f) => f * horizon)

// A point in time in plain words: weeks, months or years.
export function timeLabel(t) {
  if (t === 0) return 'Now'
  const weeks = Math.round(t * 52)
  if (t < 1 / 12 + 0.001) return `${weeks} week${weeks === 1 ? '' : 's'}`
  if (t < 1 - 0.001) {
    const m = Math.round(t * 12)
    return `${m} month${m === 1 ? '' : 's'}`
  }
  const y = Math.round(t * 10) / 10
  return `${y} year${y === 1 ? '' : 's'}`
}
export const horizonLabel = (h) => `${h} year${h === 1 ? '' : 's'}`
const BRANCH = 4
const FORK_BRANCH = 6

export const ARCHETYPES = {
  origin: { name: 'Now', color: '#e8ecf5', reflection: 'Every branch starts from the same point. Only the choices differ.' },
  breakout: { name: 'Asymmetric Breakout', color: '#ffc53d',
    reflection: 'Asymmetry rewards the people who stay in the game long enough to get lucky.' },
  steady: { name: 'Steady Compounding', color: '#4da3ff',
    reflection: 'Most fortunes come from never interrupting the compounding.' },
  freedom: { name: 'Quiet Freedom', color: '#2fe0b0',
    reflection: 'You choose what counts as enough. The market does not get to choose it for you.' },
  pivot: { name: 'Weird Pivot', color: '#b26bff',
    reflection: 'Sometimes the map is wrong, and the only move is to draw a new one.' },
  stall: { name: 'Stall / Drift', color: '#8a93a6',
    reflection: 'Motion is not progress. What one change would alter the slope?' },
  collapse: { name: 'Burnout / Collapse', color: '#ff4d5e',
    reflection: 'Every system has a breaking point. The question is whether you priced it in.' },
}
export const ARCHETYPE_ORDER = ['breakout', 'steady', 'freedom', 'pivot', 'stall', 'collapse']

// ---------- seeded randomness ----------

function hashStr(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function rngFor(seed, id) {
  let a = hashStr(`${seed}:${id}`)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

// Sliders 0–100 become 0–1; choices pass through.
function normalise(vars) {
  const v = {}
  for (const [k, val] of Object.entries(vars)) v[k] = typeof val === 'number' ? val / 100 : val
  return v
}

// ---------- events: the things that can happen between two steps ----------
// w(v, s, t) is how likely the event is; apply(s, v, r, note) changes the state.
// r() is a seeded random number; note(label, text) records a second-order trap.

const EVENTS = [
  { id: 'steady', label: 'Steady progress', text: 'Nothing dramatic. The work simply compounds.',
    w: () => 2.4,
    apply: (s, v, r) => { s.wealth *= 1.04 + 0.06 * r(); s.fulfil += 2 } },
  { id: 'flagship', label: 'Lands a flagship client or role', text: 'One relationship changes the trajectory.',
    w: (v) => 0.4 + v.social + v.edge * 0.6,
    apply: (s, v, r) => { s.wealth *= 1.25 + 0.25 * r(); s.runway += 4; s.fulfil += 4 } },
  { id: 'viral', label: 'Viral breakout', text: 'Something you made escapes your circle and spreads.',
    w: (v) => v.serendipity * 1.3 * (0.3 + v.edge),
    apply: (s, v, r) => { s.wealth *= 2 + 2.5 * r(); s.stress += 15; s.fulfil += 8 } },
  { id: 'intro', label: 'A key intro opens a door', text: 'Someone vouches for you in a room you could not enter alone.',
    w: (v) => v.serendipity * v.social * 1.8,
    apply: (s, v, r) => { s.wealth *= 1.3 + 0.35 * r(); s.fulfil += 6 } },
  { id: 'priceWar', label: 'Competitor starts a price war', text: 'A rival decides margin is a weapon.',
    w: (v) => (v.competitor === 'price' ? 2.2 : 0.3),
    apply: (s, v) => {
      const hit = v.pricing === 'volume' ? 0.6 : 0.82
      const shield = v.lockin * 0.15 + (v.moatType === 'brand' ? v.moat * 0.22 : v.moat * 0.08)
      s.wealth *= Math.min(1.02, hit + shield); s.stress += 10
    } },
  { id: 'copycat', label: 'A fast follower clones your offer', text: 'What took you a year takes them a month.',
    w: (v) => (v.competitor === 'copycat' ? 2.2 : 0.4),
    apply: (s, v) => {
      const shield = v.speed * 0.15 + (['speed', 'network'].includes(v.moatType) ? v.moat * 0.18 : v.moat * 0.05)
      s.wealth *= Math.min(1.02, 0.74 + shield); s.stress += 8
    } },
  { id: 'incumbent', label: 'An incumbent wakes up', text: 'The giant you ignored notices you.',
    w: (v) => (v.competitor === 'passive' ? 0.45 : 0.9),
    apply: (s, v) => { s.wealth *= 0.84 + (1 - v.edge) * 0.1 + v.moat * 0.06; s.stress += 8 } },
  { id: 'platform', label: 'Algorithm or platform rules change', text: 'The ground you built on moves overnight.',
    w: (v, s, t) => v.platform * 2 * (0.6 + t / 10),
    apply: (s, v, r) => { s.wealth *= 1 - v.platform * 0.5 * (0.6 + 0.4 * r()); s.stress += 15 } },
  { id: 'compliance', label: 'A compliance shift lands', text: 'New rules redraw who is allowed to play.',
    w: (v) => 0.2 + v.platform * 0.8,
    apply: (s, v) => {
      if (v.moatType === 'regulatory') { s.wealth *= 1.15 + v.moat * 0.5; s.fulfil += 3 }
      else { s.wealth *= 0.86; s.stress += 6 }
    } },
  { id: 'aiBoost', label: 'A new AI tool 10x-es your output', text: 'Work that took a week now takes an afternoon.',
    w: (v) => v.techShock * (0.3 + v.leverage * 1.7),
    apply: (s, v, r) => { s.wealth *= 1.25 + v.leverage * 0.9 * r(); s.energy += 8; s.stress -= 5 } },
  { id: 'obsolete', label: 'Your core skill is commoditised overnight', text: 'A paradigm shift makes your edge cheap.',
    w: (v) => v.techShock * (1 - v.leverage) * (0.4 + v.specialism) * 1.6,
    apply: (s, v) => {
      s.wealth *= 0.5 + (1 - v.specialism) * 0.25 + (v.moatType === 'data' ? v.moat * 0.2 : 0)
      s.stress += 20; s.fulfil -= 10; s.disrupted = true
    } },
  { id: 'pivot', label: 'A weird pivot into new territory', text: 'You take what still works and point it somewhere unexpected.',
    w: (v, s) => (s.disrupted ? 2.2 : 0.2) + v.risk * 0.6 * (1 - v.specialism * 0.5),
    apply: (s, v, r, note) => {
      s.pivoted = true; s.disrupted = false
      let penalty = 0.85
      if (v.lockin > 0.6) {
        penalty = 0.6
        note('Lock-in bites back', 'The switching costs that protected you now make leaving expensive.')
      }
      s.wealth *= penalty * (0.8 + r() * 0.9); s.fulfil += -5 + r() * 25
    } },
  { id: 'capitalDry', label: 'Capital dries up', text: 'Budgets freeze and money gets expensive.',
    w: (v) => (1 - v.macro) * 1.4,
    apply: (s, v) => { s.wealth *= 0.86; s.runway -= 6 * (1 - v.runway * 0.6); s.stress += 10 } },
  { id: 'easyMoney', label: 'An easy-money window opens', text: 'Capital is cheap and everyone is buying.',
    w: (v) => v.macro * (0.4 + v.risk) * 0.9,
    apply: (s, v) => { s.wealth *= 1.2 + v.risk * 0.5; s.runway += 8; s.stress += 4 } },
  { id: 'health', label: 'A health scare forces a pause', text: 'Your body sends the message your calendar ignored.',
    w: (v, s) => v.serendipity * 0.6 * (1.2 - v.energy) + Math.max(0, s.stress - 70) / 30,
    apply: (s) => { s.wealth *= 0.85; s.stress -= 10; s.fulfil -= 5; s.recalibrated = true; s.broken = false } },
  { id: 'keyLoss', label: 'A key person walks away', text: 'A co-founder, partner or anchor relationship leaves.',
    w: (v) => v.serendipity * 0.8 * (1.1 - v.social),
    apply: (s) => { s.wealth *= 0.8; s.stress += 15; s.fulfil -= 8 } },
  { id: 'moonWin', label: 'The moonshot bet pays off', text: 'The asymmetric bet lands.',
    w: (v) => v.risk * v.risk * 0.9 * (0.5 + v.serendipity),
    apply: (s, v, r) => { s.wealth *= 3 + 3 * r(); s.stress += 10; s.fulfil += 10 } },
  { id: 'moonLoss', label: 'The moonshot bet blows up', text: 'The asymmetric bet does not land, and it costs you.',
    w: (v) => v.risk * v.risk * 1.4,
    apply: (s) => { s.wealth *= 0.3; s.runway -= 8; s.stress += 25; s.fulfil -= 10; if (s.runway < 12) s.broken = true } },
  { id: 'compound', label: 'Quiet compounding', text: 'Customers stay and revenue renews.',
    w: (v) => (v.pricing === 'recurring' ? 1.6 : 0.4) + v.lockin * 0.6,
    apply: (s, v) => { s.wealth *= 1.15 + v.lockin * 0.15; s.stress -= 6; s.fulfil += 3 } },
  { id: 'inflection', label: 'The market hits its inflection', text: 'Suddenly everyone needs what you were early to.',
    w: (v, s, t) => (v.timing === 'early' ? (t >= 1 ? 1.2 : 0.3) : v.timing === 'inflection' ? 0.8 : 0.1),
    apply: (s, v, r) => { s.wealth *= 1.5 + (1 - v.edge * 0.5) * 0.8 * r(); s.stress += 6 } },
  { id: 'squeeze', label: 'Margins get squeezed', text: 'The market matures and price becomes the only story.',
    w: (v) => (v.timing === 'mature' ? 1.5 : 0.3) * (v.pricing === 'volume' ? 1.5 : 1),
    apply: (s) => { s.wealth *= 0.82; s.stress += 6 } },
  { id: 'recalibrate', label: 'Steps back to recalibrate', text: 'You trade a little momentum for a lot of clarity.',
    w: (v, s) => (s.stress > 60 ? 1.5 : 0.3),
    apply: (s) => { s.stress -= 25; s.energy += 25; s.fulfil += 10; s.wealth *= 0.95; s.recalibrated = true; s.broken = false } },
  { id: 'commitment', label: 'A personal commitment redraws the map', text: 'Family, a move, or a promise changes what matters.',
    w: (v) => 0.5 + v.social * 0.3,
    apply: (s, v, r) => { s.fulfil += -5 + 20 * r(); s.wealth *= 0.9 + 0.15 * r() } },
]

// ---------- the step between two points in time ----------

// Pull x part of the way toward a target; longer gaps pull further.
const relax = (x, target, dt, rate = 0.14) => x + (target - x) * Math.min(0.85, rate * dt)

function drift(s, v, dt, t) {
  // Underlying growth rate per year, before anything happens.
  let g = -0.02
  if (v.pricing === 'recurring') g += 0.01 + 0.04 * Math.min(t, 5) / 5
  else if (v.pricing === 'ticket') g += 0.03
  else g += v.timing === 'mature' ? -0.01 : 0.03
  if (v.timing === 'early') g += t <= 1 ? -0.02 : 0.03
  else if (v.timing === 'inflection') g += 0.03
  else g -= 0.01
  g += (1 - v.edge) * (v.timing === 'mature' ? 0.005 : 0.025) + v.edge * (v.timing === 'mature' ? 0.03 : 0.015)
  g += v.speed * 0.03 + v.leverage * 0.03 + (v.macro - 0.5) * 0.06 + v.moat * 0.025 * Math.min(t, 5) / 5
  // Trap: maxed speed on low energy blooms bright early...
  if (v.speed > 0.7 && v.energy < 0.4 && t <= 1) g += 0.18
  s.wealth *= Math.exp(g * dt)

  // Stress, energy and fulfilment drift toward a baseline your variables set.
  const stressBase = 22 + v.speed * 25 + v.risk * 10 + (1 - v.runway) * 10 + (1 - v.energy) * 15 - v.social * 10
  s.stress = relax(s.stress, stressBase, dt)
  s.energy = relax(s.energy, 30 + v.energy * 60 - (s.stress - 50) * 0.4, dt)
  s.fulfil = relax(s.fulfil, 47 + (1 - v.platform) * 10 + v.social * 6 + (s.energy - 50) * 0.2, dt, 0.08)
  s.runway += (g - 0.06) * 40 * dt
  return g
}

// Delayed second-order rules, checked after each step's event.
function rules(s, v, t, r, note) {
  // ...then fractures roughly 18 months out.
  if (v.speed > 0.7 && v.energy < 0.4 && t >= 2 && !s.trapSprint && !s.recalibrated) {
    s.trapSprint = true
    s.wealth *= 0.45; s.stress += 40; s.energy -= 40; s.broken = true
    note('Fracture: the sprint catches up', 'Maxed execution speed on low energy bloomed early, then cracked about 18 months in.')
  }
  if (v.platform > 0.7 && v.edge > 0.6 && t >= 5 && !s.trapGate && r() < 0.6) {
    s.trapGate = true
    s.wealth *= 0.6; s.stress += 15
    note('Gatekeeper squeeze', 'Distribution borrowed from one platform turned out to be rented, not owned.')
  }
  if (v.risk > 0.75 && v.social < 0.3 && t >= 5 && !s.trapLone) {
    s.trapLone = true
    s.fulfil -= 15
    note('The lone-wolf ceiling', 'Big swings with nobody beside you: wins feel smaller, losses heavier.')
  }
  if (s.runway <= 0) {
    s.fulfil -= 12; s.stress += 10; s.runway = 6; s.wealth *= 0.92
    note('Runway runs out: forced compromise', 'The buffer hit zero, so you took the job or deal you would otherwise have refused.')
  }
}

function settle(s) {
  s.stress = clamp(s.stress, 0, 100)
  s.energy = clamp(s.energy, 0, 100)
  s.fulfil = clamp(s.fulfil, 0, 100)
  s.runway = clamp(s.runway, -12, 48)
  s.wealth = clamp(s.wealth, 0.02, 500)
  // Once something breaks it stays broken until a pause or recalibration repairs it.
  if (s.stress >= 85 || s.energy <= 12 || s.wealth < 0.3) s.broken = true
}

// The bars for "breakout" and "steady" rise with time, the way compounding
// does: ×3 at six months is remarkable, ×3 after ten years is ordinary, and
// over 30 years even steady growth multiplies many times.
export function archetypeOf(s, t) {
  if (s.broken) return 'collapse'
  if (s.pivoted) return 'pivot'
  if (s.wealth >= 2.4 * Math.exp(0.1 * t)) return 'breakout'
  if (s.fulfil >= 62 && s.stress <= 48) return 'freedom'
  if (s.wealth >= Math.exp(0.085 * t)) return 'steady'
  return 'stall'
}

// Pick n different events, weighted, without replacement.
function pickEvents(v, s, t, r, n) {
  const pool = EVENTS.map((e) => ({ e, w: Math.max(0, e.w(v, s, t)) })).filter((x) => x.w > 0.001)
  const chosen = []
  while (chosen.length < n && pool.length) {
    const total = pool.reduce((a, x) => a + x.w, 0)
    let roll = r() * total
    let i = 0
    while (i < pool.length - 1 && roll > pool[i].w) roll -= pool[i++].w
    chosen.push(pool[i])
    pool.splice(i, 1)
  }
  return chosen
}

function initialState(v) {
  return {
    wealth: 1,
    fulfil: 50,
    stress: clamp(30 + (1 - v.energy) * 20 - v.runway * 10, 0, 100),
    energy: 30 + v.energy * 70,
    runway: v.runway * 24,
    pivoted: false,
    disrupted: false,
    recalibrated: false,
    broken: false,
  }
}

// ---------- growing the tree ----------

export function grow(vars, seed, forks = {}, horizon = HORIZON.def) {
  const STEPS = stepsFor(horizon)
  const labels = STEPS.map(timeLabel)
  const nodes = {}
  const rootId = 'r'

  const visit = (id, parent, depth, state, effVars, branching, p, localP, event, notes) => {
    const forked = Boolean(forks[id])
    if (forked) {
      effVars = forks[id]
      branching = FORK_BRANCH
    }
    const node = {
      id, parent, depth, t: STEPS[depth], state, event, notes, p, localP, forked,
      vars: effVars, children: [],
      archetype: depth === 0 ? 'origin' : archetypeOf(state, STEPS[depth]),
    }
    nodes[id] = node
    if (depth === STEPS.length - 1) return
    const v = normalise(effVars)
    const r = rngFor(seed, id)
    const t = STEPS[depth + 1]
    const dt = t - STEPS[depth]
    const picks = pickEvents(v, state, t, r, branching)
    const total = picks.reduce((a, x) => a + x.w, 0)
    picks.forEach(({ e, w }, i) => {
      const childId = `${id}.${i}`
      const cr = rngFor(seed, childId + ':step')
      const s = { ...state }
      const childNotes = []
      const note = (label, text) => childNotes.push({ label, text })
      drift(s, v, dt, t)
      e.apply(s, v, cr, note)
      rules(s, v, t, cr, note)
      settle(s)
      node.children.push(childId)
      visit(childId, id, depth + 1, s, effVars, branching, p * (w / total), w / total,
        { id: e.id, label: e.label, text: e.text }, childNotes)
    })
  }

  const v0 = normalise(vars)
  visit(rootId, null, 0, initialState(v0), vars, BRANCH, 1, 1, null, [])
  return { rootId, nodes, steps: STEPS, labels, horizon }
}

// ---------- helpers for the views ----------

export function pathTo(tree, id) {
  const path = []
  for (let cur = id; cur; cur = tree.nodes[cur]?.parent) path.unshift(cur)
  return path
}

export function subtreeIds(tree, id, out = []) {
  out.push(id)
  tree.nodes[id].children.forEach((c) => subtreeIds(tree, c, out))
  return out
}

// Outcomes at the horizon under a node, weighted by probability.
export function outcomes(tree, id) {
  const leaves = subtreeIds(tree, id).map((n) => tree.nodes[n]).filter((n) => n.children.length === 0)
  const base = tree.nodes[id].p
  const share = Object.fromEntries(ARCHETYPE_ORDER.map((a) => [a, 0]))
  for (const l of leaves) share[l.archetype] += l.p / base
  const likely = [...leaves].sort((a, b) => b.p - a.p).slice(0, 3)
  return { count: leaves.length, share, likely }
}
