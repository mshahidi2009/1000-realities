// Reads a free-text description of the user's situation and picks out what
// the map can use: the directions they are weighing (where paths split),
// fixed moments every path passes through (where paths converge), pressures
// and blockers, the type of decision, a horizon, and the layout that fits.
//
// readStory() runs in the browser, free and instant. Claude can do the same
// reading on request (api/read-scenario.js); both return the same shape.

import { suggestType, suggestDirections, MAX_DIRECTIONS, MAX_ADVERSITY } from './variables.js'

export const STORY_MAX = 1500

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const SEASONS = { spring: 3, summer: 6, autumn: 9, fall: 9, winter: 12 }
const NUMBER = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, eighteen: 18, few: 3, couple: 2 }

const num = (w) => (/^\d+(\.\d+)?$/.test(w) ? Number(w) : NUMBER[w?.toLowerCase()] ?? null)
const round = (y) => Math.max(1 / 12, Math.round(y * 12) / 12)

// Years from now for a month number (1-12) that is next to come round.
function untilMonth(m, now) {
  let d = m - (now.getMonth() + 1)
  if (d <= 0) d += 12
  return d / 12
}

// The time a sentence points at, in years from now, or null.
export function timeIn(text, now = new Date()) {
  const t = text.toLowerCase()
  let m = t.match(/\b(?:in|within|after|for|over|next)\s+(?:the\s+next\s+)?(?:about\s+|around\s+)?(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|eighteen|few|couple)\s+(?:of\s+)?(week|month|year)s?\b/)
  if (m) {
    const n = num(m[1])
    if (n != null) return round(m[2] === 'week' ? n / 52 : m[2] === 'month' ? n / 12 : n)
  }
  m = t.match(/\b(\d+(?:\.\d+)?)\s*-?\s*(month|year)s?\s+(?:from now|away|left|out)\b/)
  if (m) return round(m[2] === 'month' ? Number(m[1]) / 12 : Number(m[1]))
  m = t.match(new RegExp(`\\b(?:by|in|until|before|this|next|come|around|from)\\s+(?:early\\s+|late\\s+|mid[- ]?)?(${MONTHS.join('|')}|${Object.keys(SEASONS).join('|')})\\b`))
  if (m) {
    const k = m[1]
    const month = SEASONS[k] ?? MONTHS.indexOf(k) + 1
    let y = untilMonth(month, new Date(now))
    if (/\bnext\s+(spring|summer|autumn|fall|winter)\b/.test(t) && y < 0.25) y += 1
    return round(y)
  }
  if (/\bnext year\b/.test(t)) return 1
  if (/\b(?:end of|by the end of) (?:the|this) year\b/.test(t)) return round(Math.max(1 / 12, (12 - now.getMonth()) / 12))
  if (/\bnext month\b/.test(t)) return 1 / 12
  return null
}

const sentences = (text) =>
  text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean)

// A short label from a clause: first words, no trailing filler.
function shortLabel(s, words = 7) {
  const w = s
    .replace(/^(?:and|but|so|also|then|plus|because|although|though|if|when|my|our|the)\s+/i, '')
    .replace(/[.!?;,]+$/, '')
    .split(/\s+/)
  const out = w.slice(0, words).join(' ')
  return out[0] ? out[0].toUpperCase() + out.slice(1) + (w.length > words ? '…' : '') : ''
}

const MILESTONE_WORDS = /\b(deadline|due|ends?|ending|expires?|expiring|renewal|lease|visa|contract|launch|launching|exam|interview|graduat\w*|wedding|baby|born|move|moving|start(?:s|ing)? date|review|decision day|funding round|offer|notice|retire\w*|semester|term)\b/i
const SHOCK_WORDS = /\b(recession|layoffs?|laid off|redundan\w*|cuts?|crash|price rise|rate rise|merger|restructur\w*)\b/i
const LIFE_WORDS = /\b(wedding|baby|born|graduat\w*|move|moving|retire\w*|semester|term)\b/i
const PRESSURE_WORDS = /\b(runway|savings|debt|loan|mortgage|rent|burn(?:ing)? ?out|burnout|exhaust\w*|stress\w*|anxious|pressure|tight|overwhelm\w*|funding|cash|bills|can'?t afford|running out|run out|risk\w*|might lose|could lose|worried|fall(?:s)? through|deadline|competition|competitor)\b/i
const BLOCK_WORDS = /\b(blocked|stuck|waiting (?:on|for)|can'?t (?:start|move|begin) until|on hold|need approval|pending)\b/i
const DELAY_WORDS = /\b(delay\w*|behind|slower|slow|pushed back|taking longer)\b/i
const COMPOUND_WORDS = /\b(habit\w*|every day|daily|each day|each week|weekly|consistent\w*|1%|one percent|compound\w*|small (?:steps|gains|wins)|practi[cs]e|saving|invest\w*|routine|streak|little by little|incremental\w*)\b/gi
const CONVERGE_WORDS = /\b(either way|no matter|regardless|whatever (?:happens|i (?:choose|pick|do))|both (?:paths|options|ways)|in any case|eventually|at some point|have to|must)\b/gi
const UNKNOWN_WORDS = /\b(not sure|no idea|don'?t know|uncertain\w*|unknown|unpredictable|who knows|unclear|could go any way|anything could)\b/gi

// Options in "whether to X or Y", "should I X or Y", "X vs Y".
function moreDirections(text) {
  const out = []
  for (const s of sentences(text)) {
    const m =
      s.match(/\b(?:whether (?:to|i should)|should i|do i|could i)\s+(.+?)\s+or\s+(?:to\s+|should i\s+)?(.+?)(?:[.?!]|$)/i) ??
      s.match(/^(.+?)\s+(?:vs\.?|versus)\s+(.+?)(?:[.?!]|$)/i)
    if (m) out.push(m[1], ...m[2].split(/,|\s+or\s+/i))
  }
  return out
    .map((x) => x.trim().replace(/^(?:to|i)\s+/i, '').replace(/[,.]+$/, ''))
    .filter((x) => x.length > 2 && x.split(/\s+/).length <= 7)
    .map((x) => x[0].toUpperCase() + x.slice(1))
}

export function readStory(text = '', now = new Date()) {
  const story = String(text).slice(0, STORY_MAX)
  const empty = { source: 'free', type: null, directions: [], milestones: [], adversity: [], horizon: null, signals: {}, layout: null }
  if (story.trim().length < 12) return empty

  const seen = new Set()
  const directions = [...suggestDirections(story), ...moreDirections(story)].filter((d) => {
    const k = d.toLowerCase()
    // "my contract ends in June" is a fixed moment, not an option.
    if (timeIn(d, now) != null || PRESSURE_WORDS.test(d) || BLOCK_WORDS.test(d)) return false
    if (seen.has(k)) return false
    seen.add(k)
    return true
  }).slice(0, MAX_DIRECTIONS)

  const milestones = []
  const adversity = []
  let horizon = null
  // Clauses, so "my lease ends in March and I have 6 months of savings" is two things.
  const clauses = sentences(story).flatMap((s) =>
    s.split(/,\s*(?:and\s+|but\s+|so\s+)?|;\s*|\s+(?:and|but|so|while)\s+(?=(?:i|i'm|i’m|we|we're|my|our|the|it|there)\b)/i).filter((c) => c.trim().split(/\s+/).length >= 2)
  )
  for (const s of clauses) {
    const at = timeIn(s, now)
    // "over the next 3 years", "in five years' time": the horizon, not a milestone.
    const span = s.match(/\b(?:over|for|within)\s+the\s+next\b|\bin\s+\w+\s+years?(?:'|’)?\s*time\b|\blong[- ]term\b/i)
    if (at != null && span) horizon = Math.max(horizon ?? 0, at)
    if (at != null && !span && MILESTONE_WORDS.test(s)) {
      const kind = SHOCK_WORDS.test(s) ? 'shock' : LIFE_WORDS.test(s) ? 'milestone' : 'filter'
      milestones.push({ label: shortLabel(s, 6), kind, at })
    } else if (PRESSURE_WORDS.test(s) || BLOCK_WORDS.test(s) || DELAY_WORDS.test(s)) {
      const kind = BLOCK_WORDS.test(s) ? 'blocker' : DELAY_WORDS.test(s) ? 'delay' : 'risk'
      adversity.push({ label: shortLabel(s, 7), kind, months: at != null ? Math.max(1, Math.round(at * 12)) : 6 })
    }
  }

  const count = (re) => (story.match(re) ?? []).length
  const signals = {
    diverge: directions.length,
    converge: milestones.length + count(CONVERGE_WORDS),
    compound: count(COMPOUND_WORDS),
    pressure: adversity.length,
    unknown: count(UNKNOWN_WORDS),
  }
  const found = { source: 'free', type: suggestType(story), directions, milestones: milestones.slice(0, 4), adversity: adversity.slice(0, MAX_ADVERSITY), horizon, signals }
  return { ...found, layout: pickLayout(found) }
}

// Which layout answers the question this scenario is really asking.
export const LAYOUT_FIT = {
  mindmap: (f) => `you're weighing ${f.directions.length} options, and the Mind map shows each storyline with its odds`,
  strands: () => 'some moments come round whichever way you go, and Strands shows paths pinching through them',
  fractal: () => 'small, repeated edges add up here, and the Fractal shows whether a 1% edge snowballs',
  terrain: () => 'you mention pressure and things that could go wrong, and Terrain shows your score against pressure, with the cliff',
  galaxy: () => "there's a lot you don't know yet, and the Galaxy shows every reality as its own dot",
}

export function pickLayout(f) {
  const s = f.signals ?? {}
  const score = {
    mindmap: (s.diverge ?? 0) >= 2 ? 1.5 + s.diverge * 0.5 : 0,
    strands: (s.converge ?? 0) * 1.2,
    fractal: (s.compound ?? 0) * 1.3,
    terrain: (s.pressure ?? 0) * 1.1,
    galaxy: (s.unknown ?? 0) * 1.2,
  }
  const [view, best] = Object.entries(score).sort((a, b) => b[1] - a[1])[0]
  if (best < 1) return null
  return { view, reason: LAYOUT_FIT[view](f) }
}

// Make Claude's answer safe to use: same shape, same limits as the free reader.
export function cleanReading(r, horizonMax = 30) {
  if (!r || typeof r !== 'object') return null
  const str = (x, n = 60) => (typeof x === 'string' ? x.trim().slice(0, n) : '')
  const directions = (r.directions ?? []).map((d) => str(d, 50)).filter(Boolean).slice(0, MAX_DIRECTIONS)
  const milestones = (r.milestones ?? [])
    .map((m) => ({ label: str(m.label), kind: ['filter', 'shock', 'milestone'].includes(m.kind) ? m.kind : 'filter', at: round(Math.min(horizonMax, Math.max(0.05, Number(m.months_from_now) / 12 || 0))) }))
    .filter((m) => m.label && m.at > 0)
    .slice(0, 4)
  const adversity = (r.pressures ?? [])
    .map((a) => ({ label: str(a.label), kind: ['delay', 'blocker', 'risk'].includes(a.kind) ? a.kind : 'risk', months: Math.max(1, Math.min(24, Math.round(Number(a.lasts_months) || 6))) }))
    .filter((a) => a.label)
    .slice(0, MAX_ADVERSITY)
  const horizon = Number(r.horizon_months) > 0 ? round(Math.min(horizonMax, Number(r.horizon_months) / 12)) : null
  // How each event happens in this situation, and which can't happen in it at all.
  const KEEP = ['steady', 'compound', 'pivot', 'recalibrate']
  const events = Array.isArray(r.events)
    ? Object.fromEntries(r.events.filter((e) => typeof e?.id === 'string' && str(e.label)).map((e) => [e.id, { label: str(e.label, 70), text: str(e.text, 120), off: e.applies === false && !KEEP.includes(e.id) }]))
    : null
  const composite = r.composite?.groups && r.composite?.families?.length ? r.composite : null
  const f = { source: 'claude', type: str(r.type, 20) || null, directions, milestones, adversity, horizon, events, composite, signals: {} }
  const view = Object.keys(LAYOUT_FIT).includes(r.layout) ? r.layout : null
  return { ...f, layout: view ? { view, reason: str(r.layout_reason, 160) || LAYOUT_FIT[view](f) } : null }
}

// A short, stable key for caching a reading of the same text.
export function storyKey(text) {
  let h = 2166136261
  const s = String(text).trim().toLowerCase().replace(/\s+/g, ' ')
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}
