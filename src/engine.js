// The reality engine. From a set of variables and a seed it grows a tree of
// futures over a chosen time horizon (1–30 years). There are always five
// steps after Now, spaced like 6 months → 1 → 2 → 5 → 10 years on a 10-year
// horizon. How many branches each step gets comes from a plan sized to the
// number of realities asked for (10, 100 or 1,000 at the horizon). When the
// user names the directions they are weighing, the first step is that choice:
// one branch per direction, as thick as how much they lean toward it, and
// everything after grows under that direction's own levers. A what-if fork
// re-grows one node's branch with its own variables and extra branches.
//
// Everything is deterministic: the same variables, seed and forks always
// grow the same tree.

// The slider runs 1 to 30 years; presets and a custom value can go as short as 3 months.
export const HORIZON = { min: 1, max: 30, def: 10, floor: 0.25 }
export const clampHorizon = (h) => Math.max(HORIZON.floor, Math.min(HORIZON.max, Math.round(Number(h) * 12) / 12 || HORIZON.def))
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
export const horizonLabel = (h) => {
  if (h < 1 - 0.001) {
    const m = Math.round(h * 12)
    return `${m} month${m === 1 ? '' : 's'}`
  }
  const y = Math.round(h * 10) / 10
  return `${y} year${y === 1 ? '' : 's'}`
}
const MAX_BRANCH = 8
const FORK_EXTRA = 2
const FORK_MAX = 6

// Branches per step so the realities at the horizon come as close as possible
// to the target. Later steps branch at least as much as earlier ones (the
// future gets less certain), and with directions the first step is fixed to them.
export function branchPlan(target, steps = STEP_FRACTIONS.length - 1, first = 0) {
  const free = first ? steps - 1 : steps
  const goal = first ? target / first : target
  let best = null
  const walk = (prefix, min) => {
    if (prefix.length === free) {
      const prod = prefix.reduce((a, b) => a * b, 1)
      // Closest count first; then the gentlest branching; then, on a tie, the fewest steps that do not split at all.
      const score = Math.abs(Math.log(prod / goal)) + 0.03 * (Math.max(...prefix, 1) - Math.min(...prefix, 1)) + 0.001 * prefix.filter((b) => b === 1).length
      if (!best || score < best.score) best = { score, plan: prefix }
      return
    }
    for (let b = min; b <= MAX_BRANCH; b++) walk([...prefix, b], b)
  }
  walk([], 1)
  return first ? [first, ...best.plan] : best.plan
}
export const REALITY_COUNTS = [10, 100, 1000]
// A custom count: any whole number in this range. Past SLOW_COUNT the 3D map can stutter.
export const COUNT_RANGE = { min: 2, max: 3000 }
export const SLOW_COUNT = 1500
export const clampCount = (x) => Math.max(COUNT_RANGE.min, Math.min(COUNT_RANGE.max, Math.round(Number(x) || 0)))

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

// Each decision type names the six endings in its own words. The names live on
// ARCHETYPES so every view picks them up; this swaps them in (and back out).
export const DEFAULT_NAMES = Object.fromEntries(Object.entries(ARCHETYPES).map(([k, a]) => [k, a.name]))
const DEFAULT_REFLECTIONS = Object.fromEntries(Object.entries(ARCHETYPES).map(([k, a]) => [k, a.reflection]))
export function setOutcomeNames(names = {}, reflections = {}) {
  for (const k of Object.keys(ARCHETYPES)) {
    ARCHETYPES[k].name = names[k] ?? DEFAULT_NAMES[k]
    ARCHETYPES[k].reflection = reflections[k] ?? DEFAULT_REFLECTIONS[k]
  }
}

// ---------- what matters to you ----------
// Five things every reality carries, each read as 0..1 (1 = as good as it gets).
// The user's weights turn them into one score out of 100, so "ending well" means
// ending well by what this person cares about.
export const CRITERIA = [
  ['money', 'How the main measure grows'],
  ['fulfil', 'Fulfilment'],
  ['calm', 'Low stress'],
  ['energy', 'Energy and health'],
  ['security', 'Security (runway)'],
  ['trust', 'Trust and relationships'],
  ['control', 'Control and autonomy'],
  ['standing', 'Standing and reputation'],
]
// Measures the scenario families added. A scenario that doesn't weigh them scores as before.
const LATER_CRITERIA = new Set(['trust', 'control', 'standing'])
export const GOOD_SCORE = 60
export function criteriaOf(s, t) {
  return {
    // ×1 against steady growth scores 0.5; four times steady growth scores 1.
    money: clamp(0.5 + 0.25 * Math.log2(s.wealth / Math.exp(0.085 * t)), 0, 1),
    // Read on the ranges that matter: fulfilment 80+, stress 20 or less, energy 80+
    // and two years of runway score full marks; fulfilment 30, stress 80, energy 20
    // and no runway score zero.
    fulfil: clamp((s.fulfil - 30) / 50, 0, 1),
    calm: clamp((80 - s.stress) / 60, 0, 1),
    energy: clamp((s.energy - 20) / 60, 0, 1),
    security: clamp(s.runway / 24, 0, 1),
    trust: clamp(((s.trust ?? 50) - 20) / 60, 0, 1),
    control: clamp(((s.control ?? 50) - 20) / 60, 0, 1),
    standing: clamp(((s.standing ?? 50) - 20) / 60, 0, 1),
  }
}
export function scoreOf(s, t, w) {
  const c = criteriaOf(s, t)
  let tot = 0
  let sum = 0
  for (const [k] of CRITERIA) {
    const wk = Math.max(0, w?.[k] ?? (LATER_CRITERIA.has(k) ? 0 : 20))
    tot += wk
    sum += wk * c[k]
  }
  return tot ? (100 * sum) / tot : 50
}
// Running hot: not broken yet, but close enough that the label alone would hide it.
export const strainOf = (s) => !s.broken && (s.stress >= 70 || s.energy <= 25)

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

export const EVENTS = [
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
  { id: 'priceWar', needs: ['competitor'], label: 'Competitor starts a price war', text: 'A rival decides margin is a weapon.',
    w: (v) => (v.competitor === 'price' ? 2.2 : 0.3),
    apply: (s, v) => {
      const hit = v.pricing === 'volume' ? 0.6 : 0.82
      const shield = v.lockin * 0.15 + (v.moatType === 'brand' ? v.moat * 0.22 : v.moat * 0.08)
      s.wealth *= Math.min(1.02, hit + shield); s.stress += 10
    } },
  { id: 'copycat', needs: ['competitor'], label: 'A fast follower clones your offer', text: 'What took you a year takes them a month.',
    w: (v) => (v.competitor === 'copycat' ? 2.2 : 0.4),
    apply: (s, v) => {
      const shield = v.speed * 0.15 + (['speed', 'network'].includes(v.moatType) ? v.moat * 0.18 : v.moat * 0.05)
      s.wealth *= Math.min(1.02, 0.74 + shield); s.stress += 8
    } },
  { id: 'incumbent', needs: ['competitor'], label: 'An incumbent wakes up', text: 'The giant you ignored notices you.',
    w: (v) => (v.competitor === 'passive' ? 0.45 : 0.9),
    apply: (s, v) => { s.wealth *= 0.84 + (1 - v.edge) * 0.1 + v.moat * 0.06; s.stress += 8 } },
  { id: 'platform', needs: ['platform'], label: 'Algorithm or platform rules change', text: 'The ground you built on moves overnight.',
    w: (v, s, t) => v.platform * 2 * (0.6 + t / 10),
    apply: (s, v, r) => { s.wealth *= 1 - v.platform * 0.5 * (0.6 + 0.4 * r()); s.stress += 15 } },
  { id: 'compliance', needs: ['platform'], label: 'A compliance shift lands', text: 'New rules redraw who is allowed to play.',
    w: (v) => 0.2 + v.platform * 0.8,
    apply: (s, v) => {
      if (v.moatType === 'regulatory') { s.wealth *= 1.15 + v.moat * 0.5; s.fulfil += 3 }
      else { s.wealth *= 0.86; s.stress += 6 }
    } },
  { id: 'aiBoost', needs: ['techShock'], label: 'A new AI tool 10x-es your output', text: 'Work that took a week now takes an afternoon.',
    w: (v) => v.techShock * (0.3 + v.leverage * 1.7),
    apply: (s, v, r) => { s.wealth *= 1.25 + v.leverage * 0.9 * r(); s.energy += 8; s.stress -= 5 } },
  { id: 'obsolete', needs: ['techShock'], label: 'Your core skill is commoditised overnight', text: 'A paradigm shift makes your edge cheap.',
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
  { id: 'inflection', needs: ['timing'], label: 'The market hits its inflection', text: 'Suddenly everyone needs what you were early to.',
    w: (v, s, t) => (v.timing === 'early' ? (t >= 1 ? 1.2 : 0.3) : v.timing === 'inflection' ? 0.8 : 0.1),
    apply: (s, v, r) => { s.wealth *= 1.5 + (1 - v.edge * 0.5) * 0.8 * r(); s.stress += 6 } },
  { id: 'squeeze', needs: ['timing'], label: 'Margins get squeezed', text: 'The market matures and price becomes the only story.',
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
  else if (v.pricing === 'volume') g += v.timing === 'mature' ? -0.01 : 0.03
  else g += 0.02 // no pricing model in this scenario
  if (v.timing === 'early') g += t <= 1 ? -0.02 : 0.03
  else if (v.timing === 'inflection') g += 0.03
  else if (v.timing === 'mature') g -= 0.01
  else g += 0.01 // no market timing in this scenario
  g += (1 - v.edge) * (v.timing === 'mature' ? 0.005 : 0.025) + v.edge * (v.timing === 'mature' ? 0.03 : 0.015)
  g += v.speed * 0.03 + v.leverage * 0.03 + (v.macro - 0.5) * 0.06 + v.moat * 0.025 * Math.min(t, 5) / 5
  // Trap: maxed speed on low energy blooms bright early...
  if (v.speed > 0.7 && v.energy < 0.4 && t <= 1) g += 0.18
  s.wealth *= Math.exp(g * dt)
  adversity(s, v, t - dt, t)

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

// What each event does to the families' measures. No randomness, so the draws, and every
// map grown before these measures existed, stay exactly as they were.
const SHIFTS = {
  steady: { trust: 2, standing: 1 }, flagship: { trust: 6, standing: 8, control: -3 }, viral: { standing: 12 },
  intro: { trust: 5, standing: 5 }, priceWar: { standing: -4, control: -3 }, copycat: { standing: -6 },
  incumbent: { standing: -6, control: -4 }, platform: { control: -12 }, compliance: { control: -6 },
  aiBoost: { control: 4 }, obsolete: { standing: -12 }, pivot: { control: 6, trust: -4, standing: -4 },
  capitalDry: { control: -6, trust: -3 }, easyMoney: { control: -8 }, health: { control: -4 },
  keyLoss: { trust: -14 }, moonWin: { standing: 12, control: 4 }, moonLoss: { standing: -10, trust: -8, control: -8 },
  compound: { trust: 5, standing: 3 }, inflection: { standing: 6 }, squeeze: { control: -4, trust: -2 },
  recalibrate: { trust: 4, control: 5 }, commitment: { trust: 6, control: -3 },
}
function shift(s, id, v) {
  const d = v.__shifts?.[id] ?? SHIFTS[id]
  if (!d) return
  for (const k of ['trust', 'control', 'standing']) if (d[k]) s[k] = clamp((s[k] ?? 50) + d[k], 0, 100)
}
function applyEvent(e, s, v, r, note) {
  e.apply(s, v, r, note)
  shift(s, e.id, v)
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
// The ending a reality shows. A breakdown comes first. A reality that is both a big
// earner and calm and fulfilled is called whichever of the two the user weighs more,
// and a pivot that has landed well counts as that good ending, not as a pivot.
// One scenario family's reading of a reality: the shape it gives this ending, by its own
// rules. A rule is [measure, '>=' or '<', 0..1] on the measures above.
const meets = (c, [k, op, x]) => (op === '<' ? c[k] < x : c[k] >= x)
export function lensShape(s, t, lens) {
  if (s.broken) return 'collapse'
  const c = criteriaOf(s, t)
  if (lens.collapse?.some((r) => meets(c, r))) return 'collapse'
  if (lens.breakout && lens.breakout.every((r) => meets(c, r))) return 'breakout'
  if (lens.freedom && lens.freedom.every((r) => meets(c, r))) return 'freedom'
  if (s.pivoted) return 'pivot'
  if (lens.steady && lens.steady.every((r) => meets(c, r))) return 'steady'
  return 'stall'
}
// Composite scenarios: every family judges the reality through its lens, and the ending is
// their weighted verdict. A family that sees it broken counts half as much again.
export function lensVerdict(s, t, lenses) {
  const votes = {}
  for (const l of lenses) {
    const k = lensShape(s, t, l.rules)
    votes[k] = (votes[k] ?? 0) + l.w * (k === 'collapse' ? 1.5 : 1)
  }
  let best = 'stall'
  for (const k of ARCHETYPE_ORDER) if ((votes[k] ?? 0) > (votes[best] ?? 0)) best = k
  return best
}

export function archetypeOf(s, t, v) {
  if (v?.__lens?.length) return lensVerdict(s, t, v.__lens)
  if (s.broken) return 'collapse'
  const big = s.wealth >= 2.4 * Math.exp(0.1 * t)
  const free = s.fulfil >= 62 && s.stress <= 48
  const w = v?.__w
  if (big && free) return (w?.money ?? 20) >= ((w?.fulfil ?? 20) + (w?.calm ?? 20)) / 2 ? 'breakout' : 'freedom'
  if (big) return 'breakout'
  if (free) return 'freedom'
  if (s.pivoted) return 'pivot'
  if (s.wealth >= Math.exp(0.085 * t)) return 'steady'
  return 'stall'
}

// Every event's weight in a given state.
// An event whose lever nothing in the scenario drives cannot happen.
function eventWeights(v, s, t, skip) {
  const off = v.__off ?? []
  const boost = riskBoost(v, t)
  return EVENTS.map((e) => {
    const w = e.needs?.some((k) => off.includes(k)) || skip?.includes(e.id) || v.__noEvents?.includes(e.id) ? 0 : Math.max(0, e.w(v, s, t))
    const fam = v.__boost?.[e.id] ?? 1 // a family's risk pattern makes its events likelier
    return { e, w: (boost && HARM.has(e.id) ? w * (1 + 1.6 * boost) : w) * fam }
  }).filter((x) => x.w > 0.001)
}

// ---------- adversarial events ----------
// Things already going wrong when the map starts, which the user names: a delay
// slows progress, a blocker stops it and drains the buffer, a risk makes the
// harmful events more likely. Each lasts a while (until, in years) and hits as
// hard as its severity (0..1). They ride along in the levers as __adv, so every
// simulation (tree, odds, river, mind map) feels them.
export const ADVERSITY_KINDS = {
  delay: { name: 'Delay', text: 'Progress is slower than planned while this lasts.' },
  blocker: { name: 'Blocker', text: 'Progress stalls and the buffer drains until it clears.' },
  risk: { name: 'Risk', text: 'While it hangs over you, the harmful events become more likely.' },
}
const HARM = new Set(['priceWar', 'copycat', 'incumbent', 'platform', 'compliance', 'obsolete', 'capitalDry', 'health', 'keyLoss', 'moonLoss', 'squeeze'])

// How much more likely harm is at time t. A risk lingers a little after its window.
function riskBoost(v, t) {
  let b = 0
  for (const a of v.__adv ?? []) if (a.kind === 'risk' && t <= a.until + 0.25) b += a.sev
  return b
}

// The cost of the delays and blockers that overlap (t0, t1].
function adversity(s, v, t0, t1) {
  for (const a of v.__adv ?? []) {
    const o = Math.max(0, Math.min(t1, a.until) - Math.max(t0, 0))
    if (!o) continue
    if (a.kind === 'delay') {
      s.wealth *= Math.exp(-0.18 * a.sev * o)
      s.stress += 8 * a.sev * o
      s.fulfil -= 4 * a.sev * o
    } else if (a.kind === 'blocker') {
      s.wealth *= Math.exp(-0.4 * a.sev * o)
      s.runway -= 6 * a.sev * o
      s.stress += 16 * a.sev * o
      s.energy -= 8 * a.sev * o
    }
  }
}

// Story notes for a step: the adversarial events at the start, and when they ease.
function adversityNotes(v, t0, t1, note) {
  for (const a of v.__adv ?? []) {
    const k = ADVERSITY_KINDS[a.kind] ?? ADVERSITY_KINDS.delay
    if (t0 === 0) note(`${k.name}: ${a.label || 'an adversarial event'}`, k.text)
    else if (a.until > t0 && a.until <= t1) note(`${a.label || k.name} eases`, 'What was holding things back has run its course.')
  }
}

// Pick n different events, weighted, without replacement. Also returns the
// weight of every possible event, so each branch can carry its true odds.
// skip: events that can't happen; force: events that must be among the picks
// (if they can happen at all). Both empty = exactly the old draw.
function pickEvents(v, s, t, r, n, skip, force) {
  const pool = eventWeights(v, s, t, skip)
  const all = pool.reduce((a, x) => a + x.w, 0)
  const chosen = []
  for (const id of force ?? []) {
    const i = pool.findIndex((x) => x.e.id === id)
    if (i >= 0 && chosen.length < n) chosen.push(...pool.splice(i, 1))
  }
  while (chosen.length < n && pool.length) {
    const total = pool.reduce((a, x) => a + x.w, 0)
    let roll = r() * total
    let i = 0
    while (i < pool.length - 1 && roll > pool[i].w) roll -= pool[i++].w
    chosen.push(pool[i])
    pool.splice(i, 1)
  }
  return { chosen, all }
}

function initialState(v) {
  return {
    wealth: 1,
    fulfil: 50,
    stress: clamp(30 + (1 - v.energy) * 20 - v.runway * 10, 0, 100),
    energy: 30 + v.energy * 70,
    runway: v.runway * 24,
    // Measures the scenario families read: relationships, how much is in your hands, standing.
    trust: 35 + v.social * 40,
    control: 70 - (typeof v.platform === 'number' ? v.platform : 0) * 40,
    standing: 35 + (typeof v.moat === 'number' ? v.moat : 0) * 40,
    pivoted: false,
    disrupted: false,
    recalibrated: false,
    broken: false,
    sq: 0, // sum of squared step returns, for volatility
    n: 0,
  }
}

// ---------- milestones ----------
// A milestone is a moment every reality passes through at the same time: a
// make-or-break test, a shared shock, or a life milestone. It squeezes the
// spread of realities (the neck of an hourglass); afterwards they fan out again.

export const MILESTONE_KINDS = {
  filter: { name: 'Make-or-break test', keep: 0.3, text: 'Every reality passes through this test, whatever path led here.' },
  shock: { name: 'Shared shock', keep: 0.5, text: 'This hits every reality at once.' },
  milestone: { name: 'Life milestone', keep: 0.45, text: 'Every reality reaches this milestone, and it resets the board.' },
}

function applyMilestone(s, m, t, note) {
  const kind = MILESTONE_KINDS[m.kind] ?? MILESTONE_KINDS.filter
  const base = 0.085 * t
  s.wealth = Math.exp(base + (Math.log(s.wealth) - base) * kind.keep)
  s.fulfil = 52 + (s.fulfil - 52) * (kind.keep + 0.2)
  s.stress = 40 + (s.stress - 40) * (kind.keep + 0.2)
  if (m.kind === 'shock') { s.wealth *= 0.75; s.stress += 15 }
  if (m.kind === 'milestone') { s.fulfil += 6; s.energy += 10 }
  note(m.label || kind.name, kind.text)
}

// Milestones that fall in (t0, t1].
const due = (milestones, t0, t1) => milestones.filter((m) => m.at > t0 && m.at <= t1)

// ---------- node classifications ----------
// Every step of a reality is one of five kinds. The kind decides what a person
// can change there (Level 2) and which steps they can add (Level 3). Shapes,
// not colours, mark them, so they never clash with the ending colours.
export const NODE_CLASSES = {
  decision: { name: 'Decision', mark: '◆', text: 'A choice you make.' },
  action: { name: 'Action', mark: '▸', text: 'Something you do.' },
  opportunity: { name: 'Opportunity', mark: '✦', text: 'A door that opens. You can take it or pass.' },
  external: { name: 'External event', mark: '⚡', text: 'Done to you by the world. You can prepare for it, not choose it.' },
  outcome: { name: 'Emergent outcome', mark: '●', text: 'What builds up over many steps, such as how a reality ends.' },
}
export const CLASS_ORDER = ['decision', 'action', 'opportunity', 'external', 'outcome']

// Which kind each event is. Review this table when events are added.
export const EVENT_CLASS = {
  steady: 'action', pivot: 'action', compound: 'action', recalibrate: 'action', commitment: 'action',
  flagship: 'opportunity', viral: 'opportunity', intro: 'opportunity', aiBoost: 'opportunity',
  easyMoney: 'opportunity', moonWin: 'opportunity', inflection: 'opportunity',
  priceWar: 'external', copycat: 'external', incumbent: 'external', platform: 'external', compliance: 'external',
  obsolete: 'external', capitalDry: 'external', health: 'external', keyLoss: 'external', squeeze: 'external',
  moonLoss: 'outcome', // the cost of a bet already made, not a new choice
}

// A step's kind: the first-step directions and every what-if are decisions; Now has none.
export function classOf(node) {
  if (!node || node.depth === 0) return null
  if (node.forked || node.event?.id?.startsWith('dir-')) return 'decision'
  return EVENT_CLASS[node.event?.id] ?? 'action'
}

// ---------- what-ifs ----------
// A what-if at a node used to be only a set of levers. It can now also carry
// events to skip or force, resources to add and a constraint (a fixed moment for
// that branch only). A plain set of levers still means "levers only", so every
// saved what-if keeps working.
export const asIntervention = (f) => (f?.__fork ? f : { vars: f })

function withResources(state, res) {
  const s = { ...state }
  if (res.runway) s.runway += res.runway
  if (res.wealth) s.wealth *= Math.max(0.05, 1 + res.wealth)
  if (res.energy) s.energy += res.energy
  if (res.stress) s.stress += res.stress
  settle(s)
  return s
}

// ---------- growing the tree ----------

// words: the scenario's own names for events and traps (see variables.js).
// opts.count: realities wanted at the horizon. opts.directions: [{ label, weight, levers }].
export function grow(vars, seed, forks = {}, horizon = HORIZON.def, words = {}, milestones = [], opts = {}) {
  const directions = (opts.directions ?? []).filter((d) => d.label)
  const plan = branchPlan(opts.count ?? 1000, STEP_FRACTIONS.length - 1, directions.length)
  const STEPS = stepsFor(horizon)
  const labels = STEPS.map(timeLabel)
  const nodes = {}
  const rootId = 'r'

  // p      = share of this map (siblings share their parent's p; sums to 1 across a step)
  // stepP  = true chance of this branch's event at its step, among every possible event
  // pathP  = true chance of this exact sequence of events
  // ctx: what a what-if above changed for this whole branch: events skipped, milestones.
  const visit = (id, parent, depth, state, effVars, inFork, p, localP, event, notes, stepP, pathP, direction, ctx = { skip: [], ms: milestones }) => {
    const forked = Boolean(forks[id])
    let force = null
    if (forked) {
      const fk = asIntervention(forks[id])
      if (fk.vars) effVars = fk.vars
      inFork = true
      if (fk.resources) state = withResources(state, fk.resources)
      if (fk.skip?.length) ctx = { ...ctx, skip: [...new Set([...ctx.skip, ...fk.skip])] }
      if (fk.constraint) ctx = { ...ctx, ms: [...ctx.ms, { id: `c-${id}`, kind: 'filter', ...fk.constraint }].sort((a, b) => a.at - b.at) }
      if (fk.force?.length) force = fk.force
    }
    const node = {
      id, parent, depth, t: STEPS[depth], state, event, notes, p, localP, forked, stepP, pathP, direction,
      ...(ctx.skip.length ? { skip: ctx.skip } : {}), ...(ctx.ms !== milestones ? { ms: ctx.ms } : {}),
      vol: state.n ? Math.sqrt(state.sq / state.n) : 0,
      vars: effVars, children: [],
      archetype: depth === 0 ? 'origin' : archetypeOf(state, STEPS[depth], effVars),
      score: scoreOf(state, STEPS[depth], effVars?.__w),
      strain: strainOf(state),
    }
    node.cls = classOf(node)
    nodes[id] = node
    if (depth === STEPS.length - 1) return
    const t = STEPS[depth + 1]
    const dt = t - STEPS[depth]
    // The first step is the choice between the directions the user named.
    if (depth === 0 && directions.length && !forked) {
      const tot = directions.reduce((a, d) => a + Math.max(1, d.weight), 0)
      directions.forEach((d, i) => {
        const childId = `${id}.${i}`
        const cr = rngFor(seed, childId + ':step')
        const dv = normalise(d.levers)
        const s = { ...state }
        const childNotes = []
        const note = (label, text) => childNotes.push({ label: words.notes?.[label] ?? label, text })
        drift(s, dv, dt, t)
        adversityNotes(dv, STEPS[depth], t, note)
        rules(s, dv, t, cr, note)
        for (const m of due(ctx.ms, STEPS[depth], t)) applyMilestone(s, m, t, note)
        settle(s)
        const lr = Math.log(s.wealth / state.wealth)
        s.sq += lr * lr
        s.n += 1
        node.children.push(childId)
        const w = Math.max(1, d.weight) / tot
        visit(childId, id, 1, s, d.levers, false, p * w, w,
          { id: `dir-${i}`, label: `Go for ${d.label}`, text: `You commit to ${d.label}. Everything after this grows from that choice.` },
          childNotes, w, pathP * w, i, ctx)
      })
      return
    }
    const v = normalise(effVars)
    const r = rngFor(seed, id)
    const branching = inFork ? Math.min(FORK_MAX, plan[depth] + FORK_EXTRA) : plan[depth]
    const { chosen: picks, all } = pickEvents(v, state, t, r, branching, ctx.skip, force)
    const total = picks.reduce((a, x) => a + x.w, 0)
    picks.forEach(({ e, w }, i) => {
      const childId = `${id}.${i}`
      const cr = rngFor(seed, childId + ':step')
      const s = { ...state }
      const childNotes = []
      const note = (label, text) => childNotes.push({ label: words.notes?.[label] ?? label, text })
      drift(s, v, dt, t)
      adversityNotes(v, STEPS[depth], t, note)
      applyEvent(e, s, v, cr, note)
      rules(s, v, t, cr, note)
      for (const m of due(ctx.ms, STEPS[depth], t)) applyMilestone(s, m, t, note)
      settle(s)
      const lr = Math.log(s.wealth / state.wealth)
      s.sq += lr * lr
      s.n += 1
      node.children.push(childId)
      visit(childId, id, depth + 1, s, effVars, inFork, p * (w / total), w / total,
        { id: e.id, label: words.events?.[e.id]?.label ?? e.label, text: words.events?.[e.id]?.text ?? e.text }, childNotes, w / all, pathP * (w / all), direction, ctx)
    })
  }

  const v0 = normalise(vars)
  visit(rootId, null, 0, initialState(v0), vars, false, 1, 1, null, [], 1, 1, null)
  const leaves = Object.values(nodes).filter((n) => n.children.length === 0).length
  return { rootId, nodes, steps: STEPS, labels, horizon, milestones, plan, leaves, directions: directions.map((d) => d.label), ...(words.type?.risks?.length ? { risks: words.type.risks } : {}) }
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

// ---------- Monte Carlo ----------
// The tree shows representative realities. The odds come from here: thousands
// of full timelines from a node, each step drawing one event from every
// possible event by its true weight. Uses the variables in force at that node.

const Z90 = 1.645

export function simulate(tree, nodeId, seed, runs = 2000) {
  const start = tree.nodes[nodeId]
  const steps = tree.steps
  const last = steps.length - 1
  const counts = Object.fromEntries(ARCHETYPE_ORDER.map((a) => [a, 0]))
  const ends = []
  if (start.depth === last) {
    counts[start.archetype] = runs
    for (let k = 0; k < runs; k++) ends.push(start.state.wealth)
  } else {
    const r = rngFor(seed, `mc:${nodeId}:${runs}`)
    const noop = () => {}
    // From Now with directions, each run first takes a direction, in proportion to the lean.
    const kids = start.depth === 0 && tree.directions?.length ? start.children.map((c) => tree.nodes[c]).filter((c) => c.direction != null) : []
    const starts = kids.length ? kids : [start]
    const vs = starts.map((n) => normalise(n.vars))
    const wsum = starts.reduce((a, n) => a + n.p, 0)
    for (let k = 0; k < runs; k++) {
      let si = 0
      if (starts.length > 1) {
        let roll = r() * wsum
        while (si < starts.length - 1 && roll > starts[si].p) roll -= starts[si++].p
      }
      const from = starts[si]
      const v = vs[si]
      const s = { ...from.state }
      const ms = from.ms ?? tree.milestones ?? []
      for (let d = from.depth + 1; d <= last; d++) {
        const t = steps[d]
        const pool = eventWeights(v, s, t, from.skip)
        let roll = r() * pool.reduce((a, x) => a + x.w, 0)
        let i = 0
        while (i < pool.length - 1 && roll > pool[i].w) roll -= pool[i++].w
        drift(s, v, t - steps[d - 1], t)
        applyEvent(pool[i].e, s, v, r, noop)
        rules(s, v, t, r, noop)
        for (const m of due(ms, steps[d - 1], t)) applyMilestone(s, m, t, noop)
        settle(s)
      }
      counts[archetypeOf(s, steps[last], v)] += 1
      ends.push(s.wealth)
    }
  }
  ends.sort((a, b) => a - b)
  const q = (f) => ends[Math.min(ends.length - 1, Math.floor(f * ends.length))]
  const share = {}
  for (const a of ARCHETYPE_ORDER) {
    const p = counts[a] / runs
    const half = Z90 * Math.sqrt((p * (1 - p)) / runs)
    share[a] = { p, lo: Math.max(0, p - half), hi: Math.min(1, p + half) }
  }
  return { runs, share, wealth: { p10: q(0.1), p50: q(0.5), p90: q(0.9) } }
}

// ---------- causal web ----------
// What drives what, measured from the engine itself rather than drawn by hand:
// variable -> event (how much nudging the variable shifts that event's odds),
// event -> state (what the event does), state -> archetype (how outcomes are
// classified), plus the delayed traps. Signs: +1 raises, -1 lowers.

const STATE_NODES = [
  ['wealth', 'Wealth'], ['stress', 'Stress'], ['energy', 'Energy'], ['fulfil', 'Fulfilment'], ['runway', 'Runway'],
]
const TRAPS = [
  { id: 'trap-sprint', label: 'Sprint fracture', from: [['speed', 1], ['energy', -1]], to: [['wealth', -1], ['stress', 1]],
    active: (v) => v.speed > 0.7 && v.energy < 0.4 },
  { id: 'trap-gate', label: 'Gatekeeper squeeze', from: [['platform', 1], ['edge', 1]], to: [['wealth', -1]],
    active: (v) => v.platform > 0.7 && v.edge > 0.6 },
  { id: 'trap-lone', label: 'Lone-wolf ceiling', from: [['risk', 1], ['social', -1]], to: [['fulfil', -1]],
    active: (v) => v.risk > 0.75 && v.social < 0.3 },
  { id: 'trap-runway', label: 'Forced compromise', from: [['runway', -1]], to: [['fulfil', -1], ['stress', 1]],
    active: (v) => v.runway < 0.25 },
]

// values: the scenario's own variables; toLevers turns them into engine levers.
export function causalWeb(values, horizon, varDefs, words = {}, toLevers = (x) => x) {
  const lv = (vals) => normalise(toLevers(vals))
  const v = lv(values)
  const t = horizon * 0.2
  const base = initialState(v)
  const shares = (vals) => {
    const vv = lv(vals)
    const pool = eventWeights(vv, base, t)
    const all = pool.reduce((a, x) => a + x.w, 0)
    return Object.fromEntries(pool.map(({ e, w }) => [e.id, w / all]))
  }
  const now = shares(values)
  const nodes = []
  const links = []

  for (const d of varDefs) {
    let delta
    if (d.kind === 'choice') {
      // Compare the chosen option with the average of all options.
      const per = d.options.map(([opt]) => shares({ ...values, [d.key]: opt }))
      delta = (id) => (now[id] ?? 0) - per.reduce((a, x) => a + (x[id] ?? 0), 0) / per.length
    } else {
      const x = values[d.key] ?? d.def
      const up = shares({ ...values, [d.key]: Math.min(100, x + 15) })
      const dn = shares({ ...values, [d.key]: Math.max(0, x - 15) })
      delta = (id) => (up[id] ?? 0) - (dn[id] ?? 0)
    }
    const label = d.kind === 'choice' ? `${d.label}: ${d.options.find(([o]) => o === values[d.key])?.[1] ?? ''}` : d.label
    nodes.push({ id: `var-${d.key}`, kind: 'variable', label, level: 0, choice: d.kind === 'choice' })
    for (const e of EVENTS) {
      const dv = delta(e.id)
      if (Math.abs(dv) >= 0.02) links.push({ source: `var-${d.key}`, target: `ev-${e.id}`, sign: Math.sign(dv), strength: Math.abs(dv) })
    }
  }

  for (const e of EVENTS) {
    const s = { ...base }
    applyEvent(e, s, v, () => 0.5, () => {})
    const eff = {
      wealth: Math.log(s.wealth / base.wealth) / 0.08,
      stress: (s.stress - base.stress) / 4,
      energy: (s.energy - base.energy) / 4,
      fulfil: (s.fulfil - base.fulfil) / 4,
      runway: (s.runway - base.runway) / 3,
    }
    nodes.push({ id: `ev-${e.id}`, kind: 'event', label: words.events?.[e.id]?.label ?? e.label, level: 1, weight: now[e.id] ?? 0 })
    for (const [k] of STATE_NODES) {
      if (Math.abs(eff[k]) >= 1.5) links.push({ source: `ev-${e.id}`, target: `st-${k}`, sign: Math.sign(eff[k]), strength: Math.min(0.2, Math.abs(eff[k]) * 0.03) })
    }
    if (e.id === 'pivot') links.push({ source: 'ev-pivot', target: 'ar-pivot', sign: 1, strength: 0.12 })
  }

  for (const tr of TRAPS) {
    nodes.push({ id: tr.id, kind: 'trap', label: words.traps?.[tr.id] ?? tr.label, level: 1, active: tr.active(v) })
    // A trap is fed by whichever of your variables drive its levers.
    for (const [k, sign] of tr.from) {
      for (const d of varDefs) {
        const w = d.drives?.find(([lever]) => lever === k)?.[1]
        if (w) links.push({ source: `var-${d.key}`, target: tr.id, sign: sign * Math.sign(w), strength: 0.08, trap: true })
      }
    }
    for (const [k, sign] of tr.to) links.push({ source: tr.id, target: `st-${k}`, sign, strength: 0.08, trap: true })
  }

  for (const [k, label] of STATE_NODES) nodes.push({ id: `st-${k}`, kind: 'state', label, level: 2 })
  for (const a of ARCHETYPE_ORDER) nodes.push({ id: `ar-${a}`, kind: 'archetype', label: ARCHETYPES[a].name, archetype: a, level: 3 })
  ;[
    ['wealth', 'breakout', 1], ['wealth', 'steady', 1], ['wealth', 'stall', -1],
    ['stress', 'collapse', 1], ['energy', 'collapse', -1], ['fulfil', 'freedom', 1], ['stress', 'freedom', -1],
  ].forEach(([st, ar, sign]) => links.push({ source: `st-${st}`, target: `ar-${ar}`, sign, strength: 0.12 }))

  // Drop events nothing points to in this scenario, to keep the web readable.
  const used = new Set(links.map((l) => l.target).concat(links.map((l) => l.source)))
  return { nodes: nodes.filter((n) => used.has(n.id)), links }
}


// ---------- fine-grained runs ----------
// For the terrain, braid and hourglass: many full timelines on a fine time
// grid. Each small step drifts the state, adds a small random nudge (the
// everyday choices), and sometimes brings one of the big events. On average
// a run meets about as many big events as a path through the tree.

function gauss(r) {
  const u = Math.max(1e-9, r())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r())
}

// Times on the same log spread as the map's time axis.
export function fineTimes(t0, horizon, n) {
  const u0 = Math.log2(1 + (t0 * 10) / horizon) / Math.log2(11)
  const out = []
  for (let i = 0; i <= n; i++) {
    const u = u0 + ((1 - u0) * i) / n
    out.push(((Math.pow(11, u) - 1) / 10) * horizon)
  }
  return out
}

export function trajectories({ levers, mix, state, t0 = 0, horizon, seed, runs = 1000, n = 36, milestones = [] }) {
  // mix: [{ levers, w }], one per direction; each run follows one of them.
  const options = mix?.length ? mix.map((m) => ({ v: normalise(m.levers), w: m.w })) : [{ v: normalise(levers), w: 1 }]
  const wsum = options.reduce((a, o) => a + o.w, 0)
  const times = fineTimes(t0, horizon, n)
  const r = rngFor(seed, `traj:${t0}:${runs}:${n}`)
  const noop = () => {}
  const eventChance = Math.min(0.9, 5 / n)
  const out = []
  for (let k = 0; k < runs; k++) {
    let oi = 0
    if (options.length > 1) {
      let roll = r() * wsum
      while (oi < options.length - 1 && roll > options[oi].w) roll -= options[oi++].w
    }
    const v = options[oi].v
    const st = { ...(state ?? initialState(v)) }
    const w = new Float32Array(n + 1)
    const f = new Float32Array(n + 1)
    const sx = new Float32Array(n + 1)
    const arch = []
    const ev = [] // [event id, step] for every big event this run meets
    w[0] = st.wealth; f[0] = st.fulfil; sx[0] = st.stress; arch.push(archetypeOf(st, times[0], v))
    for (let i = 1; i <= n; i++) {
      const t = times[i]
      const dt = t - times[i - 1]
      drift(st, v, dt, t)
      st.wealth *= Math.exp(0.05 * gauss(r) * Math.sqrt(dt))
      st.fulfil += 2.2 * gauss(r) * Math.sqrt(dt)
      st.stress += 2.2 * gauss(r) * Math.sqrt(dt)
      if (r() < eventChance) {
        const pool = eventWeights(v, st, t)
        let roll = r() * pool.reduce((a, x) => a + x.w, 0)
        let j = 0
        while (j < pool.length - 1 && roll > pool[j].w) roll -= pool[j++].w
        applyEvent(pool[j].e, st, v, r, noop)
        ev.push([pool[j].e.id, i])
      }
      rules(st, v, t, r, noop)
      for (const m of due(milestones, times[i - 1], t)) applyMilestone(st, m, t, noop)
      settle(st)
      w[i] = st.wealth; f[i] = st.fulfil; sx[i] = st.stress; arch.push(archetypeOf(st, t, v))
    }
    out.push({ w, f, s: sx, arch, ev, end: arch[n], dir: options.length > 1 ? oi : null })
  }
  return { times, runs: out }
}

// Which variables matter before a bottleneck, and which still matter after it.
// Each variable is nudged up and down with the same random draws (so only
// the variable differs), and the change in typical outcome is measured just
// before the milestone and at the horizon.
export function bottleneckEffects({ values, varDefs, toLevers, state, t0 = 0, horizon, seed, milestone, milestones }) {
  const n = 24
  const runs = 160
  const times = fineTimes(t0, horizon, n)
  const before = Math.max(1, times.findIndex((t) => t >= milestone.at) - 1)
  const median = (tr, i) => {
    const xs = tr.runs.map((x) => Math.log(x.w[i])).sort((a, b) => a - b)
    return xs[Math.floor(xs.length / 2)]
  }
  const out = []
  for (const d of varDefs) {
    if (!d.on || d.kind === 'choice') continue
    const x = values[d.key] ?? d.def
    const at = (val) => trajectories({ levers: toLevers({ ...values, [d.key]: val }), state, t0, horizon, seed, runs, n, milestones })
    const up = at(Math.min(100, x + 20))
    const dn = at(Math.max(0, x - 20))
    out.push({ key: d.key, label: d.label, before: Math.abs(median(up, before) - median(dn, before)), after: Math.abs(median(up, n) - median(dn, n)) })
  }
  const max = Math.max(1e-6, ...out.flatMap((o) => [o.before, o.after]))
  return out.map((o) => ({ ...o, before: o.before / max, after: o.after / max })).sort((a, b) => b.before + b.after - (a.before + a.after))
}

// ---------- isolating a set of realities ----------
// Keep only the given endings and the paths that lead to them, with every share
// re-based on what's left, so each layout and card reads the isolated set as a whole map.
export function pruneTree(tree, keep) {
  const mass = new Map()
  for (const id of keep) {
    const n = tree.nodes[id]
    if (!n || n.children.length) continue
    for (let cur = id; cur; cur = tree.nodes[cur].parent) mass.set(cur, (mass.get(cur) ?? 0) + n.p)
  }
  const tot = mass.get(tree.rootId)
  if (!tot) return tree
  const nodes = {}
  for (const [id, m] of mass) {
    const n = tree.nodes[id]
    nodes[id] = { ...n, p: m / tot, localP: n.parent ? m / mass.get(n.parent) : 1, children: n.children.filter((c) => mass.has(c)) }
  }
  const leaves = Object.values(nodes).filter((n) => !n.children.length).length
  return { ...tree, nodes, leaves, fullLeaves: tree.leaves }
}

// ---------- pressure from outside ----------
// Events the world does to you, as opposed to bets you make: the "environmental stress" axis.
export const OUTSIDE = new Set(['priceWar', 'copycat', 'incumbent', 'platform', 'compliance', 'obsolete', 'capitalDry', 'health', 'keyLoss', 'squeeze'])

// ---------- sensitivity: does a small edge snowball or wash out? ----------
// Run pairs of futures from the same point with the same luck, one of them nudged
// 1% better (a little more money, runway, energy and fulfilment, a little less
// stress). How far apart their scores drift, against how far apart they started,
// is the amplification: under 1 the difference washes out, over 1 it snowballs.
export function sensitivity({ levers, state, t0 = 0, horizon, seed, runs = 120, n = 20, milestones = [], nudge = 0.01 }) {
  const v = normalise(levers)
  const w = levers.__w
  const times = fineTimes(t0, horizon, n)
  const noop = () => {}
  const eventChance = Math.min(0.9, 5 / n)
  const run = (k, better) => {
    const r = rngFor(seed, `sens:${t0}:${k}`)
    const st = { ...state }
    if (better) {
      st.wealth *= 1 + nudge
      st.runway += Math.max(0.5, Math.abs(st.runway) * nudge)
      st.energy = Math.min(100, st.energy * (1 + nudge) + 0.5)
      st.fulfil = Math.min(100, st.fulfil * (1 + nudge) + 0.5)
      st.stress = Math.max(0, st.stress * (1 - nudge) - 0.5)
    }
    const sc = [scoreOf(st, times[0], w)]
    for (let i = 1; i <= n; i++) {
      const t = times[i]
      const dt = t - times[i - 1]
      drift(st, v, dt, t)
      st.wealth *= Math.exp(0.05 * gauss(r) * Math.sqrt(dt))
      st.fulfil += 2.2 * gauss(r) * Math.sqrt(dt)
      st.stress += 2.2 * gauss(r) * Math.sqrt(dt)
      if (r() < eventChance) {
        const pool = eventWeights(v, st, t)
        let roll = r() * pool.reduce((a, x) => a + x.w, 0)
        let j = 0
        while (j < pool.length - 1 && roll > pool[j].w) roll -= pool[j++].w
        applyEvent(pool[j].e, st, v, r, noop)
      }
      rules(st, v, t, r, noop)
      for (const m of due(milestones, times[i - 1], t)) applyMilestone(st, m, t, noop)
      settle(st)
      sc.push(scoreOf(st, t, w))
    }
    return { sc, end: archetypeOf(st, times[n], v) }
  }
  const gap = new Array(n + 1).fill(0)
  let flips = 0
  for (let k = 0; k < runs; k++) {
    const a = run(k, false)
    const b = run(k, true)
    for (let i = 0; i <= n; i++) gap[i] += Math.abs(b.sc[i] - a.sc[i]) / runs
    if (a.end !== b.end) flips++
  }
  const start = Math.max(gap[0], 0.05)
  return { times, gap, amp: gap.map((g) => g / start), flip: flips / runs, final: gap[n] / start }
}
