// Engine checks for the what-if format and the node classes. Run: node scripts/check-engine.mjs
import * as B from '../src/engine.js'
import { resolveWords, toLevers, defaultScenario } from '../src/variables.js'

const W = resolveWords(defaultScenario(), B.EVENTS)
const lev = toLevers(W, {})
const ms = [{ id: 'm1', kind: 'filter', at: 2, label: 'Lease ends' }]
let failed = 0
const ok = (label, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + label); if (!cond) failed++ }

const base = B.grow(lev, 3, {}, 10, {}, ms, { count: 100 })
const node = Object.values(base.nodes).find((x) => x.depth === 1 && x.children.length)
const kids = (t, id) => t.nodes[id].children.map((c) => t.nodes[c].event.id)
const sub = (t, id, out = []) => { out.push(t.nodes[id]); t.nodes[id].children.forEach((c) => sub(t, c, out)); return out }
const others = (t) => JSON.stringify(Object.values(t.nodes).filter((x) => !(x.id === node.id || x.id.startsWith(node.id + '.'))))
const fork = (f) => B.grow(lev, 3, { [node.id]: { __fork: 2, ...f } }, 10, {}, ms, { count: 100 })

ok('same inputs grow the same tree', JSON.stringify(base) === JSON.stringify(B.grow(lev, 3, {}, 10, {}, ms, { count: 100 })))
ok('a what-if saved as plain levers still works', B.grow(lev, 3, { [node.id]: lev }, 10, {}, ms, { count: 100 }).nodes[node.id].forked)
const sk = fork({ skip: ['capitalDry'] })
ok('skip: the event never happens below the what-if', sub(sk, node.id).slice(1).every((x) => x.event.id !== 'capitalDry'))
const fc = fork({ force: ['flagship'] })
ok('force: the event is in the next step', kids(fc, node.id).includes('flagship'))
const rs = fork({ resources: { runway: 6 } })
ok('resources: added at the node', rs.nodes[node.id].state.runway > base.nodes[node.id].state.runway)
const cs = fork({ constraint: { at: 4, label: 'Notice period' } })
ok('constraint: joins this branch only', cs.nodes[node.id].ms?.some((m) => m.label === 'Notice period') && !cs.nodes[cs.rootId].ms)
ok('nothing outside the what-if changes', [sk, fc, rs, cs].every((t) => others(t) === others(base)))
const all = Object.values(B.grow(lev, 1, {}, 10, {}, [], { count: 1000 }).nodes)
ok('every event has a class', all.filter((x) => x.depth > 0).every((x) => B.NODE_CLASSES[x.cls]))
process.exit(failed ? 1 : 0)
