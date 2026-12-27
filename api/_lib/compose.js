// Composite scenario intelligence: a scenario is read as a weighted blend of families,
// and the blend becomes one scenario model (endings, measures, variables, risks), adapted
// to the scenario. Runs on the server; the browser receives only the result.
import { FAMILIES, FAMILY_BY_ID } from './families.js'

const SHAPES = ['breakout', 'steady', 'freedom', 'pivot', 'stall', 'collapse']
const MEASURES = ['money', 'fulfil', 'calm', 'energy', 'security', 'trust', 'control', 'standing']
const MAX_FAMILIES = 4
const MAX_VARS = 13

// The free reader: which families a description sounds like, by their signal words.
export function matchFamilies(text = '') {
  const t = ` ${String(text).toLowerCase().replace(/[^a-z0-9&' -]+/g, ' ')} `
  const scores = []
  for (const f of FAMILIES) {
    let hits = 0
    for (const s of f.signals) {
      const re = new RegExp(`\\b${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g')
      hits += Math.min(2, (t.match(re) ?? []).length)
    }
    if (hits) scores.push({ id: f.id, w: hits })
  }
  scores.sort((a, b) => b.w - a.w)
  return scores.slice(0, MAX_FAMILIES)
}

// Weights that add to 1, families we know, small ones dropped.
function normalise(list) {
  const known = list.filter((x) => FAMILY_BY_ID[x.id] && x.w > 0)
  const seen = new Set()
  const uniq = known.filter((x) => (seen.has(x.id) ? false : seen.add(x.id)))
  uniq.sort((a, b) => b.w - a.w)
  const top = uniq.slice(0, MAX_FAMILIES)
  const tot = top.reduce((a, x) => a + x.w, 0)
  const out = top.map((x) => ({ id: x.id, w: x.w / tot })).filter((x, i) => i === 0 || x.w >= 0.08)
  const t2 = out.reduce((a, x) => a + x.w, 0)
  return out.map((x) => ({ ...x, w: Math.round((x.w / t2) * 100) / 100 }))
}

// adapt: what Claude fitted to this scenario (ending names and lines, measure labels).
export function compose(list, adapt = {}) {
  const fams = normalise(list).map((x) => ({ ...x, f: FAMILY_BY_ID[x.id] }))
  if (!fams.length) return null
  const lead = fams[0].f

  // What matters: each family's weights, blended by how much of the scenario it is.
  const raw = Object.fromEntries(MEASURES.map((m) => [m, fams.reduce((a, x) => a + x.w * (x.f.weights[m] ?? 0), 0)]))
  const tot = Object.values(raw).reduce((a, b) => a + b, 0)
  const weights = Object.fromEntries(MEASURES.map((m) => [m, Math.round(((raw[m] / tot) * 100) / 5) * 5]).filter(([, v]) => v > 0))
  // What each measure means here: the label from the family that weighs it most.
  const criteria = {}
  for (const m of MEASURES) {
    const by = [...fams].sort((a, b) => b.w * (b.f.weights[m] ?? 0) - a.w * (a.f.weights[m] ?? 0))[0]
    if (by.f.labels?.[m]) criteria[m] = by.f.labels[m]
  }
  Object.assign(criteria, adapt.criteria ?? {})

  // Endings: the lead family's six, unless Claude fitted them to the scenario.
  const outcomes = Object.fromEntries(SHAPES.map((k) => [k, { ...lead.outcomes[k], ...(adapt.outcomes?.[k] ?? {}) }]))

  // Variables: the lead family's first, then each other family's in proportion to its share.
  const groups = []
  const have = new Set()
  let room = MAX_VARS
  for (const [i, x] of fams.entries()) {
    const quota = i === 0 ? Math.max(4, Math.round(x.w * MAX_VARS)) : Math.max(2, Math.round(x.w * MAX_VARS))
    const vars = x.f.vars.filter((v) => !have.has(v.key)).slice(0, Math.min(quota, room))
    vars.forEach((v) => have.add(v.key))
    room -= vars.length
    if (vars.length) groups.push({ id: `fam-${x.f.id}`, title: x.f.name, subtitle: x.f.domain, vars })
    if (room <= 0) break
  }

  // Events: each family's wording, the bigger family winning; its risk patterns make events likelier.
  const events = {}
  for (const x of [...fams].reverse()) for (const [id, [label, text]] of Object.entries(x.f.events ?? {})) events[id] = { label, text }
  const boost = {}
  for (const x of fams) for (const r of x.f.risks) boost[r.event] = Math.round((boost[r.event] ?? 1) * (1 + x.w * (r.boost - 1)) * 100) / 100
  const fixed = {}
  for (const x of [...fams].reverse()) Object.assign(fixed, x.f.fixed ?? {})
  const risks = fams
    .flatMap((x) => x.f.risks.map((r) => ({ ...r, family: x.f.name, rank: x.w * r.boost })))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 10)
    .map(({ rank, ...r }) => r)

  return {
    v: 1,
    families: fams.map((x) => ({ id: x.f.id, name: x.f.name, domain: x.f.domain, w: x.w, outcomes: Object.fromEntries(SHAPES.map((k) => [k, x.f.outcomes[k].name])) })),
    metric: adapt.metric || lead.metric,
    weights,
    criteria,
    outcomes,
    lens: fams.map((x) => ({ id: x.f.id, w: x.w, rules: x.f.lens })),
    groups,
    events,
    boost,
    fixed,
    risks,
  }
}
