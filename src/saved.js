// The parking lot: realities and sets you starred to come back to, and the plans
// you design for them. A reality's id only means something for the settings that
// grew it, so every saved item keeps a snapshot of those settings, plus a summary
// that still reads well if the settings have since changed.

const KEY = '1000-realities:saved:v1'

export function loadSavedItems() {
  try {
    return withKeys(JSON.parse(localStorage.getItem(KEY)))
  } catch {
    return []
  }
}

export function storeSavedItems(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    /* storage unavailable: the list lasts until the page closes */
  }
}

// The settings that grow exactly this map.
export const settingsOf = ({ vars, forks, seed, horizon, scenario }) => ({ vars, forks, seed, horizon, scenario })
// The description text doesn't change the map, so it doesn't count.
// The description and the evidence/assumption tags don't change the map, so they don't invalidate saved items.
const mapScenario = (sc) => (sc && ('story' in sc || 'facts' in sc) ? (({ story, facts, ...rest }) => rest)(sc) : sc)
// Keys in a fixed order: the account's database stores settings with their keys reordered,
// and the same settings must give the same key however they were stored.
const sorted = (x) => (Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])])) : x)
export const settingsKey = (s) => JSON.stringify(sorted([s.vars, s.forks, s.seed, s.horizon, mapScenario(s.scenario)]))
// Saved items carry their key; work it out again so items saved before this still match.
export const withKeys = (list) => (Array.isArray(list) ? list.map((it) => (it?.settings ? { ...it, key: settingsKey(it.settings) } : it)) : [])

const newId = () => `s${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`

// goal: { kind: 'reality', id } | { kind: 'ending', ending } | { kind: 'set', ids, label }
export function makeItem({ goal, settings, title, summary }) {
  return { id: newId(), goal, settings, key: settingsKey(settings), title, summary, note: '', plan: null, created: Date.now(), updated: Date.now() }
}

export const sameGoal = (a, b) =>
  a.kind === b.kind && (a.kind === 'reality' ? a.id === b.id : a.kind === 'ending' ? a.ending === b.ending : a.label === b.label && a.ids.length === b.ids.length && a.ids.every((x, i) => x === b.ids[i]))

export const findItem = (list, goal, key) => list.find((it) => it.key === key && sameGoal(it.goal, goal))

// A plan, as the person writes it: an action for each step of the path, checkpoints,
// how they'll handle each risk, lever changes to test, and free notes.
export const emptyPlan = () => ({ steps: {}, checkpoints: [], risks: {}, levers: {}, notes: '' })
