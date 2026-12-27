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

export function makeChecklist(tree, ids, start = Date.now()) {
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
  return { made: iso(today), steps }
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
  return { done, total: steps.length, next: steps.find((s) => !s.done) ?? null }
}
