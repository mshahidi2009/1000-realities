// "Read my scenario": Claude reads the user's description and returns the
// directions, fixed moments, pressures, horizon and best-fit layout.
//
// Runs as a Vercel serverless function so the API key never reaches the
// browser. Set ANTHROPIC_API_KEY in the Vercel project's environment
// variables. Without it this returns 503 and the app keeps using its free
// reader.
//
// Cost control: Claude Haiku 5.5 at low effort, input capped at 1,500
// characters, a short answer, and a per-visitor daily limit. Set a monthly
// spend limit on the Anthropic account as the hard cap.

import Anthropic from '@anthropic-ai/sdk'
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema'
import { EVENTS } from '../src/engine.js'
import { compose } from './_lib/compose.js'
import { FAMILIES } from './_lib/families.js'

const SHAPES = ['breakout', 'steady', 'freedom', 'pivot', 'stall', 'collapse']
const ending = (what) => ({ type: 'object', additionalProperties: false, required: ['name', 'text'], properties: { name: { type: 'string', description: `${what}. 2 to 5 words, in this situation's own terms.` }, text: { type: 'string', description: 'What it means for them, one short sentence.' } } })

const MODEL = 'claude-haiku-5-5'
const STORY_MAX = 1500
const DAILY_LIMIT = Number(process.env.READ_DAILY_LIMIT) || 10

const TYPES = ['business', 'career', 'creative', 'life', 'relationship', 'health', 'study', 'other']
const LAYOUTS = ['mindmap', 'strands', 'fractal', 'terrain', 'galaxy']

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['type', 'families', 'endings', 'measure', 'directions', 'milestones', 'pressures', 'events', 'horizon_months', 'layout', 'layout_reason'],
  properties: {
    type: { type: 'string', enum: TYPES, description: 'The kind of decision.' },
    families: {
      type: 'array',
      description: 'The scenario families this situation belongs to, 1 to 4, with how much of it each one is. Weights add up to about 1.',
      items: { type: 'object', additionalProperties: false, required: ['id', 'weight'], properties: { id: { type: 'string', enum: FAMILIES.map((f) => f.id) }, weight: { type: 'number' } } },
    },
    endings: {
      type: 'object',
      description: 'The six ways this situation could end, named for this situation.',
      additionalProperties: false,
      required: SHAPES,
      properties: {
        breakout: ending('The big win'),
        steady: ending('Good, and steadily getting better'),
        freedom: ending('Good on their own terms: smaller, calmer or freer, and still a success'),
        pivot: ending('It led somewhere different from the plan'),
        stall: ending('Stuck: it neither fails nor moves forward'),
        collapse: ending('It breaks down'),
      },
    },
    measure: { type: 'string', description: 'What the main measure of progress is called here, 1 to 3 words (e.g. Account value).' },
    directions: {
      type: 'array',
      description: 'The distinct options the person is choosing between, 2 to 7 words each, written as actions. Empty if they name none.',
      items: { type: 'string' },
    },
    milestones: {
      type: 'array',
      description: 'Fixed moments that happen whichever option they choose (a lease ending, a due date, an exam, a funding decision).',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'kind', 'months_from_now'],
        properties: {
          label: { type: 'string', description: 'Up to 6 words.' },
          kind: { type: 'string', enum: ['filter', 'shock', 'milestone'], description: 'filter: a make-or-break test. shock: something that hits from outside. milestone: a life event that resets the board.' },
          months_from_now: { type: 'number' },
        },
      },
    },
    pressures: {
      type: 'array',
      description: 'Current pressures, blockers and risks.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'kind', 'lasts_months'],
        properties: {
          label: { type: 'string', description: 'Up to 7 words.' },
          kind: { type: 'string', enum: ['delay', 'blocker', 'risk'] },
          lasts_months: { type: 'number', description: 'Roughly how long it lasts, 1 to 24.' },
        },
      },
    },
    events: {
      type: 'array',
      description: 'Every event in the list of events, once each, said the way it would actually happen in this situation.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'applies', 'label', 'text'],
        properties: {
          id: { type: 'string', enum: EVENTS.map((e) => e.id) },
          applies: { type: 'boolean', description: 'False if this kind of event could not plausibly happen in this situation.' },
          label: { type: 'string', description: 'What happens, in this situation, in 3 to 8 words. Plain words, no jargon.' },
          text: { type: 'string', description: 'One short sentence on what it means for them, up to 14 words.' },
        },
      },
    },
    horizon_months: { type: 'number', description: 'How far ahead they are thinking, in months. 0 if unclear.' },
    layout: { type: 'string', enum: LAYOUTS },
    layout_reason: { type: 'string', description: 'One short sentence to the person, starting lowercase, saying why this layout fits.' },
  },
}

const SYSTEM = `You read a short description of a decision someone is facing and pull out what a scenario map needs. Use only what the description says; leave a list empty rather than inventing items. Today is ${new Date().toISOString().slice(0, 10)}; turn dates and seasons into months from now.

Pick the layout that answers the question this situation is really asking:
- mindmap: they are choosing between two or more distinct options.
- strands: fixed moments come round whichever way they go, and paths converge through them.
- fractal: small, repeated efforts or habits that may compound.
- terrain: pressure, stress or a point where things could fall apart.
- galaxy: mostly unknowns, with no clear options or pressures.

The map grows from a fixed set of events. Each has a role in the simulation, given here generically. For every one, say how that role would actually show up in this person's situation, so the map reads as their story: in a client negotiation, "a fast follower clones your offer" might become "A cheaper agency pitches the client". Keep each event's role (good or bad, sudden or slow) and keep the person as "you". Mark an event as not applying only if nothing like it could happen here; keep at least the steady, compounding, pivot and recalibrate events.

Events:
${EVENTS.map((e) => `- ${e.id}: ${e.label}. ${e.text}`).join('\n')}

Scenario families are frameworks for how kinds of situation unfold. A situation usually belongs to several at once: a founder deciding whether to accept an investment is fundraising, personal autonomy, negotiation and business formation. Pick the families that genuinely shape how this situation could go, and weigh them by how much of it each one is.

Families:
${FAMILIES.map((f) => `- ${f.id}: ${f.name} (${f.domain}). ${f.blurb}`).join('\n')}`

// Best effort: counts live per warm server instance, so this is a brake, not a wall.
const counts = new Map()
function overLimit(ip) {
  const day = new Date().toISOString().slice(0, 10)
  const k = `${day}:${ip}`
  const n = (counts.get(k) ?? 0) + 1
  counts.set(k, n)
  if (counts.size > 5000) counts.clear()
  return n > DAILY_LIMIT
}

const cache = new Map()

// The iPhone app's pages come from capacitor://localhost, so it is allowed to call here too.
const APP_ORIGINS = new Set(['capacitor://localhost'])

export default async function handler(req, res) {
  const fromApp = APP_ORIGINS.has(req.headers.origin)
  if (fromApp) {
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin)
    res.setHeader('Access-Control-Allow-Methods', 'POST')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Vary', 'Origin')
    if (req.method === 'OPTIONS') return res.status(204).end()
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' })
  // Only this site's own pages may call it.
  const origin = req.headers.origin
  if (origin && !fromApp && new URL(origin).host !== req.headers.host) return res.status(403).json({ error: 'origin' })
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'not_configured' })

  const story = String(req.body?.story ?? '').trim().slice(0, STORY_MAX)
  if (story.length < 12) return res.status(400).json({ error: 'too_short' })

  const key = `v3:${story.toLowerCase().replace(/\s+/g, ' ')}`
  if (cache.has(key)) return res.status(200).json({ reading: cache.get(key), cached: true })

  const ip = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || 'unknown'
  if (overLimit(ip)) return res.status(429).json({ error: 'daily_limit', limit: DAILY_LIMIT })

  const client = new Anthropic()
  try {
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: 'low', format: jsonSchemaOutputFormat(SCHEMA) },
      system: SYSTEM,
      messages: [{ role: 'user', content: `<description>\n${story}\n</description>` }],
    })
    if (response.stop_reason !== 'end_turn' || !response.parsed_output) {
      return res.status(502).json({ error: 'no_reading', reason: response.stop_reason })
    }
    const reading = response.parsed_output
    // The families' blend, adapted with Claude's names for the endings and the measure.
    reading.composite = compose(
      (reading.families ?? []).map((f) => ({ id: f.id, w: Number(f.weight) || 0 })),
      { outcomes: reading.endings, metric: reading.measure },
    )
    if (cache.size > 500) cache.clear()
    cache.set(key, reading)
    return res.status(200).json({ reading })
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'busy' })
    if (error instanceof Anthropic.AuthenticationError) return res.status(503).json({ error: 'not_configured' })
    if (error instanceof Anthropic.APIError) return res.status(502).json({ error: 'api', status: error.status })
    // parse() throws on a reply that isn't valid JSON.
    return res.status(502).json({ error: 'no_reading' })
  }
}
