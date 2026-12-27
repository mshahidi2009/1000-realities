// Composite scenario intelligence, served. The family library stays here on the server;
// the browser gets only the names (GET) and the blend composed for one scenario (POST).
//
// POST { text }                 the free reader: families matched from the description
// POST { families: [{id, w}] }  a blend chosen by hand (adding or removing a family)

import { compose, matchFamilies } from './_lib/compose.js'
import { FAMILY_NAMES } from './_lib/families.js'

const TEXT_MAX = 1700
const APP_ORIGINS = new Set(['capacitor://localhost'])

export default async function handler(req, res) {
  const fromApp = APP_ORIGINS.has(req.headers.origin)
  if (fromApp) {
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin)
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Vary', 'Origin')
    if (req.method === 'OPTIONS') return res.status(204).end()
  }
  const origin = req.headers.origin
  const sameSite = (() => { try { return new URL(origin).host === req.headers.host } catch { return false } })()
  if (origin && !fromApp && !sameSite) return res.status(403).json({ error: 'origin' })
  if (req.method === 'GET') return res.status(200).json({ families: FAMILY_NAMES })
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' })

  const body = req.body ?? {}
  if (Array.isArray(body.families)) {
    const list = body.families.slice(0, 6).map((x) => ({ id: String(x?.id ?? ''), w: Number(x?.w) || 0 }))
    const composite = compose(list)
    return composite ? res.status(200).json({ composite }) : res.status(400).json({ error: 'no_families' })
  }
  const text = String(body.text ?? '').trim().slice(0, TEXT_MAX)
  if (text.length < 8) return res.status(400).json({ error: 'too_short' })
  const matched = matchFamilies(text)
  return res.status(200).json({ composite: matched.length ? compose(matched) : null })
}
