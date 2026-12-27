// Turning a reality's timeline into a plan: one numbered step per stage, worded as
// something you can do, with a start and a due date counted from the day you make it.
//
// The stages happen at the simulated times (2 months, 4 months, 7 months...). A step's
// window runs from the stage before it to its own stage, so nothing is due all at once.
// What you do depends on the kind of step: you act on an action, decide on a decision,
// get ready for an opportunity, prepare for an outside event and check an outcome.

const DO = {
  steady: 'Keep a weekly routine for the work that compounds, and review progress each month',
  flagship: 'Make a shortlist of the roles or clients that would change your trajectory, and pitch the top three',
  viral: 'Put one piece of work in public each week, so a breakout has something to land on',
  intro: 'Ask two people who trust your work for one introduction each',
  priceWar: 'Decide the lowest price you will accept, and what you offer instead of cutting it',
  copycat: 'Write down what a copy could not take from you, and put it at the front of your offer',
  incumbent: 'Watch what the biggest player in your field changes, and adjust your offer within a month',
  platform: 'Move your most important audience or customers to a channel you control',
  compliance: 'Check which new rules apply to you, and set a date to meet them',
  aiBoost: 'Try one new tool on your slowest task, and keep it if it saves real time',
  obsolete: 'Pick the next skill that is hard to automate, and book the time to learn it',
  pivot: 'Run one small, cheap test of the new direction before you commit to it',
  capitalDry: 'Build a cash buffer and list the costs you would cut first',
  easyMoney: 'Decide in advance what you would do with extra money, and what you will not do',
  health: 'Put sleep, exercise and a checkup in the calendar, and plan cover for a pause',
  keyLoss: 'Write down what only one person knows, and share it with a second',
  moonWin: 'Set the rules for your big bet now: how much it gets, and what you do if it pays off',
  moonLoss: 'Cap what the big bet can cost you, and decide where you stop',
  compound: 'Pick the one habit or asset that grows on its own, and protect time for it',
  inflection: 'Track the signal that shows your market is turning, and be ready to move first',
  squeeze: 'Find the costs you can cut and the prices you can raise, before margins shrink',
  recalibrate: 'Block a day to step back, review what is working and reset your goals',
  commitment: 'Talk through the commitment with the people it affects, and agree on what changes',
}

const VERB = {
  decision: 'Decide',
  action: 'Do',
  opportunity: 'Get ready',
  external: 'Prepare',
  outcome: 'Check',
}

const MS_YEAR = 365.25 * 24 * 3600 * 1000
const at = (start, years) => new Date(start + years * MS_YEAR)
const iso = (d) => d.toISOString().slice(0, 10)

// A direction you chose ("dir-...") is a decision to commit to it.
const doFor = (node) => {
  const id = node.event?.id ?? ''
  if (DO[id]) return DO[id]
  if (id.startsWith('dir-')) return `Commit to ${node.event.label.replace(/^Go for\s+/, '')}, and tell the people it affects`
  return node.event?.label ?? 'Next step'
}

// tree: the grown map; ids: the path from the first step to the reality, in order.
// The same kind of step coming round again builds on the first time, rather than repeating it.
const AGAIN = {
  decision: (k) => `Look again at the decision in step ${k}: keep it, or change course now`,
  action: (k) => `Keep going with step ${k}, and review what it has built so far`,
  opportunity: (k) => `A chance like step ${k} again: use what you learned the first time`,
  external: (k) => `It can happen again: check the defence from step ${k} still holds`,
  outcome: (k) => `Check the result of step ${k} again, and decide what to change`,
}

// A long stretch gets regular check-ins, so the plan stays something you act on.
const checkIn = (years) => (years > 2.5 ? 'every 6 months' : years > 1.1 ? 'every 3 months' : years > 0.4 ? 'monthly' : null)

// ---------- Defense plans: keep a reality from happening ----------
// For each kind of event: what to do ahead of it, the early warning sign, and the
// response to have ready if the sign shows up.
const GUARD = {
  steady: ['Set a monthly check that the work is still moving you forward, not just keeping you busy', 'Three months pass with no visible progress', 'Change one thing in how you work, and set a date to judge it'],
  flagship: ['Never let one client, role or deal become your only bet: keep two others warm', 'One relationship brings in most of your income or attention', 'Start two new conversations this week, before you need them'],
  viral: ['Plan for attention you cannot handle: what you would say no to, and who could help', 'Demand arrives faster than you can deliver', 'Pause new commitments and deliver well on the ones you have'],
  intro: ['Prepare before big introductions, so one meeting does not decide everything', 'A key meeting is booked and you are not ready', 'Block time to prepare, or move the meeting'],
  priceWar: ['Decide your lowest acceptable price now, while you are calm', 'Customers or employers start pushing your price down', 'Hold your price for the best fits, and change what you offer the rest'],
  copycat: ['Make the part of your work that is hardest to copy the part people see first', 'Someone offers almost the same thing for less', 'Lead with what only you do, and stop competing on the rest'],
  incumbent: ['Know which big player could squeeze you, and what you would do if they moved', 'A large player announces a move into your space', 'Narrow your focus to where they are weakest'],
  platform: ['Do not depend on one platform: keep your own list of the people who matter', 'Reach or results drop with no change on your side', 'Move your key people to a channel you control'],
  compliance: ['Check once a quarter which rules affect you', 'A new rule or requirement is announced in your field', 'Find out within a week what it means for you, and set a date to comply'],
  aiBoost: ['Keep learning the tools that change your field, so they work for you and not against you', 'Others deliver in a day what takes you a week', 'Spend a week learning the tool they use'],
  obsolete: ['Keep one skill growing that is hard to automate', 'Requests for your main skill slow down, or its price falls', 'Book time now to build the next skill'],
  pivot: ['Before any big change of direction, run a small cheap test', 'You are about to commit to a new direction on excitement alone', 'Write down what would prove it wrong, and test that first'],
  capitalDry: ['Keep at least six months of costs in reserve', 'Your runway drops below six months', 'Cut the costs on your list, and line up income now'],
  easyMoney: ['Set rules for windfalls before they arrive', 'Money comes easily and spending rises to match it', 'Put half aside, and keep costs where they were'],
  health: ['Protect sleep, exercise and rest as fixed parts of the week', 'You are tired most days, or skipping rest for weeks', 'Take real time off this month, and drop one commitment'],
  keyLoss: ['Make sure no one person holds something you cannot replace', 'Someone you rely on seems unhappy or stretched', 'Talk to them this week, and write down what only they know'],
  moonWin: ['Agree in advance what you would do with a big win, so it does not change your judgement', 'A big win makes you want to raise every bet', 'Wait a month before any big new commitment'],
  moonLoss: ['Cap how much the big bet can cost you, and decide where you stop', 'The big bet needs more money or time than you agreed', 'Stop at the limit you set, and keep what is left'],
  compound: ['Protect the slow habit that builds value, even in busy months', 'The habit slips for two weeks in a row', 'Restart it at half size, the same day'],
  inflection: ['Watch the signal that shows your market is turning', 'The market turns and you are not ready to move', 'Decide within a week whether to move now or wait, and write down why'],
  squeeze: ['Review costs and prices every quarter, before margins shrink', 'Costs rise faster than what you earn', 'Raise prices for new work and cut the cost that grew fastest'],
  recalibrate: ['Schedule time to step back before you are forced to', 'You keep working hard without knowing if it is working', 'Take a day this month to review, and change one thing'],
  commitment: ['Talk early with the people your choices affect', 'A personal change is coming that will need your time or money', 'Agree together on what changes, and adjust the plan'],
}
// What an ending looks like as it starts to happen, for the reality you are defending against.
const ENDING_SIGNS = {
  collapse: ['Stress stays high and energy stays low for a month', 'Stop and recover first: drop what you can, and ask for help'],
  stall: ['A quarter goes by with nothing new learned or earned', 'Change one big thing: the offer, the audience or the role'],
  pivot: ['You keep drifting into side projects', 'Decide whether it is a new direction, and commit or stop'],
  freedom: ['Your income no longer covers what you need', 'Set a minimum you must earn each month, and plan to meet it'],
  steady: ['Things are steady but no longer growing', 'Pick one bet with real upside and give it time each week'],
  breakout: ['Growth outruns your time, money or health', 'Slow down on purpose, and protect what keeps you going'],
}

export const PLAN_TYPES = {
  pursue: { name: 'Pursuit plan', short: 'Pursuit', icon: '➚', field: 'checklist', text: 'Steps to make this reality happen.' },
  defend: { name: 'Defense plan', short: 'Defense', icon: '⛨', field: 'defense', text: 'Steps to keep this reality from happening, and the signs to watch for.' },
}
// Every plan an item holds, as { type, field, plan }. Older plans have no type and are pursuit plans.
export const plansOf = (it) =>
  Object.entries(PLAN_TYPES)
    .filter(([, t]) => it?.[t.field])
    .map(([type, t]) => ({ type, field: t.field, plan: it[t.field] }))

export function makeChecklist(tree, ids, start = Date.now(), type = 'pursue') {
  if (type === 'defend') return makeDefense(tree, ids, start)
  const today = new Date(start)
  today.setHours(0, 0, 0, 0)
  const t0 = today.getTime()
  const firstAt = {}
  const steps = ids.map((id, i) => {
    const n = tree.nodes[id]
    const key = n.event?.id ?? id
    const k = firstAt[key]
    if (k == null) firstAt[key] = i + 1
    const prevT = i === 0 ? 0 : tree.nodes[ids[i - 1]].t
    // Each step starts when the one before it is due, and gets at least two weeks.
    const from = at(t0, prevT)
    const by = at(t0, Math.max(n.t, prevT + 2 / 52))
    return {
      id,
      cls: n.cls ?? 'action',
      verb: VERB[n.cls] ?? 'Do',
      text: k == null ? doFor(n) : (AGAIN[n.cls] ?? AGAIN.action)(k),
      every: checkIn(Math.max(n.t, prevT + 2 / 52) - prevT),
      event: n.event?.label ?? '',
      when: tree.labels[n.depth],
      from: iso(from),
      by: iso(by),
      done: false,
    }
  })
  return { type: 'pursue', made: iso(today), steps, checkins: [] }
}

// Defense: for each step, guard against it before it is due, and list the warning signs.
function makeDefense(tree, ids, start) {
  const today = new Date(start)
  today.setHours(0, 0, 0, 0)
  const t0 = today.getTime()
  const seen = new Set()
  const steps = []
  const signs = []
  ids.forEach((id, i) => {
    const n = tree.nodes[id]
    const key = n.event?.id ?? id
    if (seen.has(key)) return // guarding against it once covers it
    seen.add(key)
    // The scenario's own risk pattern for this event, if its families know one.
    const r = tree.risks?.find((x) => x.event === key)
    const g = r ? [r.prevent, r.sign, r.response] : GUARD[key]
    const prevT = i === 0 ? 0 : tree.nodes[ids[i - 1]].t
    // Get ahead of it: due halfway to the moment it could happen.
    const from = at(t0, i === 0 ? 0 : prevT * 0.5)
    const by = at(t0, Math.max(2 / 52, prevT + (n.t - prevT) * 0.5))
    steps.push({
      id,
      cls: n.cls ?? 'action',
      verb: 'Prevent',
      text: g ? g[0] : key.startsWith('dir-') ? `Before you commit to ${n.event.label.replace(/^Go for\s+/, '')}, write down what would make you stop` : `Get ahead of this: ${n.event?.label ?? 'next step'}`,
      every: checkIn(n.t - prevT),
      event: n.event?.label ?? '',
      when: tree.labels[n.depth],
      from: iso(from),
      by: iso(by),
      done: false,
    })
    if (g) signs.push({ id: `sg-${id}`, text: g[1], response: g[2], event: n.event?.label ?? '', seen: null })
  })
  const end = tree.nodes[ids.at(-1)]?.archetype
  if (ENDING_SIGNS[end]) signs.push({ id: 'sg-end', text: ENDING_SIGNS[end][0], response: ENDING_SIGNS[end][1], event: 'This ending starting to happen', seen: null })
  return { type: 'defend', made: iso(today), steps, signs, checkins: [] }
}

// ---------- tracking ----------
const DAY = 24 * 3600 * 1000
const todayIso = () => iso(new Date(new Date().setHours(0, 0, 0, 0)))
// Where a step stands against its dates.
export function dueState(step, today = todayIso()) {
  if (step.done) return null
  if (step.by < today) return 'overdue'
  if ((new Date(`${step.by}T00:00:00`) - new Date(`${today}T00:00:00`)) / DAY <= 7) return 'soon'
  return null
}
export const daysAgo = (at) => Math.floor((Date.now() - at) / DAY)
// How often to check in: the shortest stretch still open, between a week and a month.
const checkEvery = (plan) => {
  const open = plan.steps.filter((s) => !s.done)
  if (!open.length) return null
  const span = Math.min(...open.map((s) => (new Date(`${s.by}T00:00:00`) - new Date(`${s.from}T00:00:00`)) / DAY))
  return Math.max(7, Math.min(30, Math.round(span / 4)))
}
// What needs you now in one plan: overdue steps, signs you've seen, a check-in that's due.
export function attention(plan) {
  const out = []
  for (const s of plan.steps) if (dueState(s) === 'overdue') out.push({ kind: 'overdue', step: s, text: s.text })
  for (const g of plan.signs ?? []) if (g.seen && !g.handled) out.push({ kind: 'sign', sign: g, text: g.response })
  const every = checkEvery(plan)
  const last = plan.checkins?.at(-1)?.at ?? new Date(`${plan.made}T00:00:00`).getTime()
  if (every && daysAgo(last) >= every) out.push({ kind: 'checkin', text: `Time for a check-in: the last one was ${daysAgo(last)} days ago` })
  return out
}
export const HEALTH = {
  on: { name: 'On track', color: '#6fcf97' },
  risk: { name: 'At risk', color: '#ffb547' },
  off: { name: 'Off track', color: '#ff6b78' },
}
// The latest check-in decides it; without one, overdue steps make it at risk.
export function health(plan) {
  const last = plan.checkins?.at(-1)
  if (last) return last.mood
  if ((plan.signs ?? []).some((g) => g.seen && !g.handled)) return 'risk'
  return plan.steps.some((s) => dueState(s) === 'overdue') ? 'risk' : null
}

// The due dates as calendar events, for any calendar app.
export function toCalendar(title, plan) {
  const esc = (t) => String(t).replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
  const d = (x) => x.replace(/-/g, '')
  const next = (x) => d(iso(new Date(new Date(`${x}T00:00:00`).getTime() + DAY + 3 * 3600 * 1000)))
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const events = plan.steps
    .filter((s) => !s.done)
    .map((s, i) => ['BEGIN:VEVENT', `UID:${d(plan.made)}-${i}-${s.id}@1000-realities.com`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d(s.by)}`, `DTEND;VALUE=DATE:${next(s.by)}`, `SUMMARY:${esc(`Due: ${s.text}`)}`, `DESCRIPTION:${esc(`${title} (1000 Realities)`)}`, 'END:VEVENT'].join('\r\n'))
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//1000 Realities//Plans//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n')
}

// "Mar 2027", or "12 Mar" when it is within the year.
export function shortDate(s) {
  const d = new Date(`${s}T00:00:00`)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString(undefined, sameYear ? { day: 'numeric', month: 'short' } : { month: 'short', year: 'numeric' })
}

export const progress = (list) => {
  const steps = list?.steps ?? []
  const done = steps.filter((s) => s.done).length
  const doing = steps.filter((s) => s.doing && !s.done).length
  return { done, doing, total: steps.length, next: steps.find((s) => !s.done) ?? null }
}
