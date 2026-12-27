// The scenario family library: 1000 Realities' knowledge of how kinds of situation
// tend to unfold. Server-side only (folders starting with _ are never served), so the
// browser only ever receives the blend composed for one scenario.
//
// Each family has:
//   signals   words that suggest it, for the free reader
//   weights   what usually matters in it (the evaluation criteria), out of 100
//   labels    what those measures mean in it
//   outcomes  its six endings, in shape order: big win, good and steady, good on your own
//             terms, changed course, stuck, broken. [name, what it means]
//   lens      how it judges a reality: [measure, '>=' | '<', 0..1] rules for the shapes
//   vars      its causal variables: [key, label, low end, high end, default, drives, help];
//             drives push the engine's levers. Shared keys (runway, energy, ...) are one
//             variable across families.
//   fixed     engine settings it implies (who the rivals are, the timing, ...)
//   events    how the engine's events show up in it: [label, what it means]
//   risks     its risk patterns: [event, how much likelier, warning sign, response, prevention]
//
// Measures: money (the main measure grows), fulfil, calm (low stress), energy,
// security (runway), trust (relationships), control (in your hands), standing (reputation).

const SHAPES = ['breakout', 'steady', 'freedom', 'pivot', 'stall', 'collapse']

const F = (f) => ({
  ...f,
  outcomes: Object.fromEntries(SHAPES.map((k, i) => [k, { name: f.outcomes[i][0], text: f.outcomes[i][1] }])),
  vars: f.vars.map(([key, label, lo, hi, def, drives, help]) => ({ key, label, lo, hi, def, drives, help })),
  risks: (f.risks ?? []).map(([event, boost, sign, response, prevent]) => ({ event, boost, sign, response, prevent })),
})

// Shared variables, worded per family where it matters.
const runway = (label = 'Financial buffer', help = 'Months you can keep going before you are forced into a worse option.') => ['runway', label, 'None', '2 years+', 40, [['runway', 1]], help]
const energy = (label = 'Energy & bandwidth', help = 'How much you have to give to this right now.') => ['energy', label, 'Depleted', 'Abundant', 60, [['energy', 1]], help]
const risk = (label = 'Appetite for risk', help = 'How big a swing you are willing to take.') => ['risk', label, 'Play it safe', 'Bold', 50, [['risk', 1]], help]
const social = (label = 'Support & relationships', help = 'People who back you and would help.') => ['social', label, 'On my own', 'Well supported', 50, [['social', 1]], help]
const macro = (label = 'Outside conditions', help = 'Whether the wider economy and climate help or hurt.') => ['macro', label, 'Headwinds', 'Tailwinds', 50, [['macro', 1]], help]

export const FAMILIES = [
  // ---------------- Personal strategy ----------------
  F({
    id: 'career', domain: 'Personal strategy', name: 'Career transitions',
    blurb: 'Changing role, field or employer, going freelance, or a promotion.',
    signals: ['career', 'job', 'role', 'promotion', 'employer', 'boss', 'resign', 'quit', 'hired', 'interview', 'freelanc', 'salary', 'profession', 'redundan', 'laid off'],
    metric: 'Earnings',
    weights: { money: 25, fulfil: 25, calm: 10, security: 15, standing: 15, control: 10 },
    labels: { standing: 'Professional reputation', control: 'Say over your work' },
    outcomes: [['Career breakout', 'A step change in role, pay and reputation.'], ['Steady climb', 'Each year a little further up.'], ['Work on your terms', 'Enough, doing work you choose.'], ['New direction', 'You end up in a different field than planned.'], ['Plateau', 'Stuck at the same level.'], ['Burnout or exit', 'The move costs more than it gives.']],
    lens: { collapse: [['security', '<', 0.24]], breakout: [['money', '>=', 0.9], ['standing', '>=', 0.72]], freedom: [['fulfil', '>=', 0.67], ['control', '>=', 0.67], ['calm', '>=', 0.52]], steady: [['money', '>=', 0.57]] },
    vars: [runway('Savings & buffer'), energy(), risk('Appetite for change'), ['social', 'Network & reputation', 'Unknown', 'Well known', 50, [['social', 1]], 'Who knows your work and would vouch for you.'], ['specialism', 'Depth of expertise', 'Generalist', 'Deep specialist', 50, [['specialism', 1], ['moat', 0.5]], 'How rare and deep your skills are.'], ['macro', 'Job market', 'Hiring freeze', 'Hiring boom', 50, [['macro', 1]], 'Whether employers in your field are hiring.']],
    fixed: { competitor: 'copycat', timing: 'inflection', moatType: 'network' },
    events: { flagship: ['Lands a career-defining role', 'One opportunity changes the trajectory.'], copycat: ['A wave of newcomers floods your field', 'What took you years, others learn in months.'], capitalDry: ['Hiring freezes across the field', 'Openings disappear for a while.'], keyLoss: ['A mentor or key ally moves on', 'Someone who opened doors is gone.'], compound: ['Reputation quietly compounds', 'People keep recommending you.'] },
    risks: [['capitalDry', 1.4, 'Fewer recruiters reply, and roles you would want stop appearing', 'Lean on your network for warm intros instead of applying cold', 'Keep six months of costs saved before you leave'], ['health', 1.3, 'You dread Mondays and sleep badly for weeks', 'Take real time off before deciding anything', 'Set a working-hours limit you protect'], ['obsolete', 1.3, 'Job ads for your skill ask for new tools you don’t use', 'Spend two weeks learning the tool everyone now asks for', 'Pick up one adjacent skill a year']],
  }),
  F({
    id: 'life', domain: 'Personal strategy', name: 'Life decisions & relocation',
    blurb: 'A move, a leap, a new chapter, or any big personal decision.',
    signals: ['move', 'moving', 'relocat', 'abroad', 'city', 'country', 'house', 'home', 'lease', 'mortgage', 'leap', 'chapter', 'sabbatical', 'retire', 'visa', 'emigrat'],
    metric: 'Progress',
    weights: { fulfil: 30, calm: 20, security: 20, energy: 10, trust: 10, money: 10 },
    labels: { trust: 'Ties to the people around you' },
    outcomes: [['The leap pays off', 'The change opens more than you hoped.'], ['Settled and growing', 'A good life, steadily better.'], ['Quiet contentment', 'Less, and happier with it.'], ['Unexpected turn', 'It led somewhere you did not plan.'], ['Drift', 'The change never quite takes hold.'], ['Overwhelmed', 'The upheaval wears you down.']],
    lens: { collapse: [['calm', '<', 0], ['security', '<', 0]], breakout: [['fulfil', '>=', 0.71], ['security', '>=', 0.46]], freedom: [['fulfil', '>=', 0.58], ['calm', '>=', 0.58]], steady: [['fulfil', '>=', 0.43], ['security', '>=', 0.33]] },
    vars: [runway('Buffer (money & time)'), energy('Energy & health'), risk('Appetite for change'), social('Support network'), ['lockin', 'How hard to undo', 'Easy to undo', 'Permanent', 40, [['lockin', 1]], 'Hard-to-undo choices compound, but make changing course expensive.'], ['platform', 'Depends on someone else’s yes', 'In my hands', 'Out of my hands', 30, [['platform', 1]], 'A visa, a landlord, an employer or a person whose decision you need.']],
    fixed: { timing: 'inflection' },
    events: { keyLoss: ['Someone close drifts away', 'Distance thins a relationship that mattered.'], platform: ['Paperwork or permission changes', 'A rule you relied on moves.'], commitment: ['A promise to someone reshapes plans', 'What you owe others changes the choice.'], compound: ['The new place starts to feel like home', 'Small routines add up.'] },
    risks: [['keyLoss', 1.4, 'You go weeks without a real conversation with anyone close', 'Schedule a weekly call with the two people who matter most', 'Plan visits before you go, not after'], ['capitalDry', 1.2, 'Costs keep coming in higher than you planned', 'Cut back to the essentials for a month and recount', 'Budget 25% over what you expect']],
  }),
  F({
    id: 'education', domain: 'Personal strategy', name: 'Education & learning',
    blurb: 'A degree, a course, retraining, exams or a new skill.',
    signals: ['study', 'degree', 'course', 'university', 'college', 'school', 'exam', 'phd', 'master', 'mba', 'bootcamp', 'learn', 'retrain', 'certif', 'thesis', 'scholarship', 'tuition'],
    metric: 'Progress',
    weights: { fulfil: 30, money: 20, security: 15, energy: 15, standing: 20 },
    labels: { standing: 'Credentials & recognition', money: 'Earning power it opens' },
    outcomes: [['Door-opening win', 'It opens doors you could not reach before.'], ['Steady advance', 'Each term moves you forward.'], ['Learning for its own sake', 'Fulfilling, whatever it leads to.'], ['Change of course', 'You end up studying or doing something else.'], ['Stalled', 'Progress slows to a stop.'], ['Dropout or burnout', 'It costs more than you can give.']],
    lens: { collapse: [['calm', '<', 0]], breakout: [['standing', '>=', 0.76], ['money', '>=', 0.69]], freedom: [['fulfil', '>=', 0.67], ['calm', '>=', 0.52]], steady: [['fulfil', '>=', 0.45]] },
    vars: [runway('Funding & savings'), energy('Time & energy to study'), ['specialism', 'Focus of the course', 'Broad', 'Narrow & deep', 50, [['specialism', 1], ['moat', 0.4]], 'Broad learning adapts; narrow learning compounds in one field.'], social('Mentors & study support'), ['speed', 'Pace', 'Part-time', 'Intensive', 50, [['speed', 1], ['energy', -0.3]], 'Faster finishes sooner and strains you more.'], macro('Demand for the skill')],
    fixed: { competitor: 'copycat', timing: 'inflection', moatType: 'regulatory' },
    events: { flagship: ['A standout result or offer', 'One result changes what is possible.'], obsolete: ['The field moves past the syllabus', 'What you are learning gets cheaper to know.'], compliance: ['Course or licensing rules change', 'The requirements move.'], health: ['Exam stress forces a pause', 'Your body asks for a break.'] },
    risks: [['health', 1.4, 'You skip sleep to keep up for more than two weeks', 'Drop to part-time for a term rather than dropping out', 'Plan the workload term by term, with slack'], ['capitalDry', 1.2, 'Fees or living costs outrun your funding', 'Ask about hardship funds and payment plans now', 'Line up funding for the whole course before starting']],
  }),
  F({
    id: 'autonomy', domain: 'Personal strategy', name: 'Personal autonomy & independence',
    blurb: 'Keeping control of your time, your work and your choices.',
    signals: ['independen', 'autonomy', 'freedom', 'control', 'own boss', 'my own terms', 'flexib', 'remote', 'equity', 'ownership', 'dilut', 'board seat', 'say over'],
    metric: 'Independence',
    weights: { control: 35, fulfil: 20, calm: 15, security: 15, money: 15 },
    labels: { control: 'How much stays in your hands' },
    outcomes: [['Independence with upside', 'You keep control and it pays.'], ['Secure independence', 'Your own terms, steadily.'], ['Free and enough', 'Your time is yours, and that is plenty.'], ['Traded freedom for a new path', 'You gave some control to go somewhere new.'], ['Boxed in', 'Your options quietly narrow.'], ['Lost control', 'Others now decide for you.']],
    lens: { collapse: [['control', '<', 0]], breakout: [['control', '>=', 0.52], ['money', '>=', 0.54]], freedom: [['control', '>=', 0.46], ['calm', '>=', 0.29]], steady: [['control', '>=', 0.08]] },
    vars: [runway('Your fallback'), ['platform', 'Dependence on others’ decisions', 'Independent', 'Dependent', 35, [['platform', 1]], 'Investors, a boss, a partner or a platform whose yes you need.'], ['lockin', 'Strings attached', 'None', 'Many', 35, [['lockin', 1]], 'Contracts, obligations and terms that tie you in.'], risk(), energy()],
    events: { easyMoney: ['Money arrives with strings', 'Funding or an offer that wants a say.'], platform: ['Someone else changes the terms', 'A decision you don’t control lands.'], recalibrate: ['You step back to protect your time', 'A little momentum traded for control.'] },
    risks: [['easyMoney', 1.3, 'An offer arrives with new approvals or reporting attached', 'Write down which decisions you keep, before you sign', 'Agree your non-negotiables before any negotiation'], ['platform', 1.4, 'A decision that was yours now needs someone’s sign-off', 'Name it and ask to restore the original terms', 'Keep a second option alive so no one gatekeeper decides']],
  }),
  F({
    id: 'health', domain: 'Personal strategy', name: 'Health & wellbeing',
    blurb: 'Fitness, recovery, a condition, habits or burnout.',
    signals: ['health', 'fitness', 'weight', 'diet', 'sleep', 'burnout', 'stress', 'anxiety', 'therapy', 'injury', 'recover', 'illness', 'condition', 'exercise', 'mental', 'wellbeing'],
    metric: 'Wellbeing',
    weights: { energy: 35, calm: 30, fulfil: 20, security: 5, money: 10 },
    outcomes: [['Peak shape', 'Stronger and better than before.'], ['Steady gains', 'Better, month by month.'], ['Feeling good', 'Balanced and well, without chasing more.'], ['New routine', 'A different approach that works for you.'], ['Plateau', 'Effort without much change.'], ['Setback', 'A relapse or injury takes you backwards.']],
    lens: { collapse: [['calm', '<', 0]], breakout: [['calm', '>=', 0.67], ['fulfil', '>=', 0.77]], freedom: [['calm', '>=', 0.74]], steady: [['fulfil', '>=', 0.43]] },
    vars: [energy('Current energy & health'), ['speed', 'Pace of change', 'Gentle', 'All at once', 45, [['speed', 1], ['energy', -0.3]], 'Faster change can mean faster gains, and more setbacks.'], social('Support around you'), runway('Time & money for it'), ['lockin', 'Habits locked in', 'Fragile', 'Automatic', 40, [['lockin', 1]], 'How automatic the new habits are.']],
    events: { health: ['A setback forces rest', 'Your body insists on a pause.'], compound: ['Habits quietly compound', 'Small days add up.'], recalibrate: ['You reset the plan', 'You slow down to keep going.'], flagship: ['A breakthrough in how you feel', 'Something finally clicks.'] },
    risks: [['health', 1.5, 'Pain or tiredness that doesn’t lift after rest days', 'See a professional before pushing on', 'Build rest weeks into the plan'], ['keyLoss', 1.2, 'Your training partner or support stops showing up', 'Find one replacement routine you can do alone', 'Have two sources of support, not one']],
  }),
  F({
    id: 'creative', domain: 'Personal strategy', name: 'Creative & independent work',
    blurb: 'Art, writing, music, content, research or a body of work of your own.',
    signals: ['art', 'write', 'writing', 'book', 'novel', 'music', 'album', 'film', 'content', 'creator', 'youtube', 'podcast', 'paint', 'design', 'portfolio', 'audience', 'publish'],
    metric: 'Reach & income',
    weights: { fulfil: 35, money: 20, standing: 20, calm: 10, control: 15 },
    labels: { standing: 'Recognition for the work', control: 'Creative control' },
    outcomes: [['Breakthrough work', 'The work finds a big audience.'], ['Steady body of work', 'A growing catalogue and a loyal audience.'], ['Creative freedom', 'Making what you want, and getting by.'], ['Reinvention', 'Your work becomes something new.'], ['Stalled out', 'Output slows and the audience drifts.'], ['Creative burnout', 'The pressure kills the work.']],
    lens: { collapse: [['calm', '<', 0.13]], breakout: [['standing', '>=', 0.83], ['money', '>=', 0.73]], freedom: [['fulfil', '>=', 0.59], ['control', '>=', 0.41]], steady: [['fulfil', '>=', 0.52]] },
    vars: [runway(), energy(), ['edge', 'Craft vs audience', 'Craft', 'Audience', 50, [['edge', 1]], 'Winning on the work itself, or on reach and community.'], ['platform', 'Platform dependence', 'Own channels', 'One platform', 50, [['platform', 1]], 'How much depends on one platform, label or algorithm.'], ['moat', 'Distinctiveness', 'Generic', 'Unmistakable', 45, [['moat', 1]], 'How hard your work is to mistake for anyone else’s.'], ['speed', 'Output pace', 'Rare', 'Constant', 50, [['speed', 1]], 'How often you put new work out.']],
    fixed: { competitor: 'copycat', timing: 'early', pricing: 'recurring', moatType: 'brand' },
    events: { viral: ['A piece goes viral', 'Something you made spreads far.'], copycat: ['Imitators copy your style', 'What took you years, others copy in weeks.'], platform: ['The algorithm changes', 'Reach drops overnight.'], obsolete: ['AI makes your style cheap to imitate', 'Your edge gets cheaper.'], compound: ['Your audience quietly grows', 'People stay and bring others.'] },
    risks: [['platform', 1.5, 'Views or sales on your main platform fall for three weeks running', 'Move your audience to a channel you own, like a mailing list', 'Never let one platform carry more than half your reach'], ['health', 1.2, 'You stop enjoying making the work', 'Make something just for yourself for a week', 'Keep one project with no audience pressure']],
  }),

  // ---------------- Entrepreneurship ----------------
  F({
    id: 'venture', domain: 'Entrepreneurship', name: 'Business formation',
    blurb: 'Starting or growing a company, product or service.',
    signals: ['startup', 'start a business', 'company', 'founder', 'launch', 'customers', 'revenue', 'product', 'market', 'side project', 'side hustle', 'business', 'agency', 'saas', 'shop'],
    metric: 'Business value',
    weights: { money: 35, security: 20, fulfil: 15, calm: 10, control: 10, standing: 10 },
    labels: { standing: 'Brand & reputation', control: 'Ownership & independence' },
    outcomes: [['Breakout company', 'The business takes off.'], ['Compounding business', 'Revenue renews and grows.'], ['Lifestyle business', 'Profitable, small and yours.'], ['Pivot', 'The business becomes something else.'], ['Treading water', 'It survives, but doesn’t grow.'], ['Shut down', 'The money or the founder runs out.']],
    lens: { collapse: [['security', '<', 0]], breakout: [['money', '>=', 0.97]], freedom: [['money', '>=', 0.58], ['calm', '>=', 0.58], ['control', '>=', 0.63]], steady: [['money', '>=', 0.49]] },
    vars: [runway('Runway & cash'), energy('Founder energy'), risk(), ['edge', 'Product vs distribution', 'Product', 'Distribution', 50, [['edge', 1]], 'Winning on a better product, or on reach and relationships.'], ['speed', 'Execution speed', 'Slow', 'Ship daily', 55, [['speed', 1]], 'How fast you ship and learn.'], ['moat', 'Defensibility', 'None', 'Fortress', 35, [['moat', 1]], 'How hard you are to copy.'], macro('Market & funding climate')],
    fixed: { competitor: 'copycat', timing: 'inflection', pricing: 'recurring', moatType: 'brand' },
    risks: [['capitalDry', 1.3, 'Runway drops below six months', 'Cut to the costs that keep customers, and call your best customers', 'Raise or reach profit before twelve months of runway are gone'], ['copycat', 1.3, 'A competitor launches the same offer for less', 'Double down on what they can’t copy: service, speed, relationships', 'Build one thing that takes time to copy'], ['health', 1.2, 'You work every weekend for a month', 'Take two full days off and cut one project', 'Decide your working hours before you need to']],
  }),
  F({
    id: 'model', domain: 'Entrepreneurship', name: 'Business model evolution',
    blurb: 'Changing what you sell, how you price it, or who you sell to.',
    signals: ['pricing', 'price', 'subscription', 'retainer', 'business model', 'productis', 'reposition', 'new offer', 'packag', 'recurring', 'margin', 'restructure services', 'billing'],
    metric: 'Margin & revenue',
    weights: { money: 35, security: 20, trust: 15, control: 15, calm: 15 },
    labels: { trust: 'Customer goodwill', money: 'Revenue and margin' },
    outcomes: [['Model transformed', 'The new model earns far more.'], ['Healthier model', 'Better margins, steadily.'], ['Simpler and profitable', 'Smaller, calmer and more profitable.'], ['Different business', 'You end up selling something else.'], ['Half-changed', 'The change stalls midway.'], ['Customers revolt', 'The change drives your customers away.']],
    lens: { collapse: [['trust', '<', 0.09], ['security', '<', 0.02]], breakout: [['money', '>=', 0.84], ['trust', '>=', 0.54]], freedom: [['money', '>=', 0.58], ['calm', '>=', 0.58]], steady: [['money', '>=', 0.51], ['trust', '>=', 0.33]] },
    vars: [runway('Cash to fund the change'), ['social', 'Customer relationships', 'Transactional', 'Loyal', 50, [['social', 1], ['lockin', 0.4]], 'How much customers trust you and would stay through a change.'], ['lockin', 'Switching costs', 'Easy to leave', 'Locked in', 40, [['lockin', 1]], 'How painful it is for customers to leave.'], ['speed', 'Speed of rollout', 'Gradual', 'All at once', 50, [['speed', 1]], 'Gradual changes are safer; fast ones learn sooner.'], ['moat', 'Value you can show', 'Hard to prove', 'Obvious', 45, [['moat', 1]], 'How clearly customers can see what they get for the price.']],
    fixed: { competitor: 'price', timing: 'mature', pricing: 'recurring', moatType: 'brand' },
    events: { priceWar: ['A rival undercuts your new price', 'Someone offers the old deal for less.'], squeeze: ['Customers push back on price', 'Price becomes the only conversation.'], compound: ['The new model renews itself', 'Customers renew on the new terms.'], keyLoss: ['A key customer leaves over the change', 'One account walks.'] },
    risks: [['priceWar', 1.4, 'Customers mention a cheaper competitor by name', 'Show the value side by side, and offer a lighter tier', 'Change the offer, not just the price'], ['keyLoss', 1.4, 'A big customer asks to keep the old terms', 'Offer a transition period on their terms', 'Talk to your top customers before announcing']],
  }),
  F({
    id: 'funding', domain: 'Entrepreneurship', name: 'Fundraising & investment',
    blurb: 'Raising money, taking investment, or choosing an investor.',
    signals: ['invest', 'investor', 'funding', 'raise', 'fundrais', 'vc', 'angel', 'seed', 'series a', 'valuation', 'term sheet', 'equity', 'dilution', 'loan', 'grant', 'accelerator'],
    metric: 'Company value',
    weights: { money: 30, control: 25, security: 20, trust: 15, calm: 10 },
    labels: { control: 'Founder control', trust: 'Investor relationship' },
    outcomes: [['Rocket fuel', 'The money turns into fast growth.'], ['Funded and growing', 'The capital buys steady progress.'], ['Bootstrapped and free', 'You keep control and grow at your own pace.'], ['Strategy reset', 'The money pushes you in a new direction.'], ['Burning, not growing', 'The money goes but growth doesn’t come.'], ['Lost the company', 'Control or cash runs out.']],
    lens: { collapse: [['control', '<', 0], ['security', '<', 0]], breakout: [['money', '>=', 0.73], ['control', '>=', 0.36]], freedom: [['control', '>=', 0.46], ['money', '>=', 0.29]], steady: [['money', '>=', 0.49], ['security', '>=', 0.24]] },
    vars: [runway('Runway without the money'), ['platform', 'How much the investor controls', 'Passive', 'Board control', 45, [['platform', 1]], 'Board seats, vetoes and approvals that come with the money.'], ['lockin', 'Terms & preferences', 'Clean', 'Heavy', 40, [['lockin', 1]], 'Liquidation preferences, ratchets and other strings.'], risk('Growth ambition'), macro('Funding climate'), ['social', 'Investor fit', 'Poor', 'Strong', 55, [['social', 1]], 'How well you and the investor share a view of the company.']],
    fixed: { competitor: 'copycat', timing: 'inflection', pricing: 'recurring', moatType: 'network' },
    events: { easyMoney: ['The round comes together fast', 'Capital is easy and terms are good.'], capitalDry: ['Investors pull back', 'The funding market freezes.'], platform: ['The board overrules you', 'A decision you would make is blocked.'], keyLoss: ['Your champion at the fund leaves', 'The partner who backed you moves on.'], moonLoss: ['The growth bet misses', 'The money goes into a plan that does not land.'] },
    risks: [['platform', 1.5, 'Board meetings start with decisions already made', 'Ask for decision rights in writing, and use your vote', 'Cap investor approvals to a short, written list'], ['capitalDry', 1.3, 'The next round slips by a quarter', 'Plan to profitability on the current money', 'Raise eighteen months of runway, not twelve'], ['moonLoss', 1.2, 'Spend grows faster than revenue for two quarters', 'Freeze hiring and cut the slowest bets', 'Tie each spend to a milestone']],
  }),

  // ---------------- Commercial strategy ----------------
  F({
    id: 'negotiation', domain: 'Commercial strategy', name: 'Negotiation & deal-making',
    blurb: 'Agreeing terms, prices or a deal with another party.',
    signals: ['negotiat', 'deal', 'terms', 'contract', 'offer', 'counteroffer', 'price increase', 'rate increase', 'raise our', 'propose', 'proposal', 'agreement', 'renewal', 'meeting', 'billing'],
    metric: 'Deal value',
    weights: { money: 25, trust: 30, control: 20, security: 15, calm: 10 },
    labels: { trust: 'Relationship with the other side', control: 'Your leverage', money: 'Value of the deal' },
    outcomes: [['Win-win expansion', 'Both sides get more than they came for.'], ['Fair agreement', 'Terms you can both live with.'], ['Walk away well', 'No deal, on good terms, with your options intact.'], ['Deal restructured', 'A different deal from the one you came for.'], ['Stalemate', 'Talks drag on with no decision.'], ['Deal collapses', 'No deal, and the relationship is damaged.']],
    lens: { collapse: [['trust', '<', 0]], breakout: [['money', '>=', 0.67], ['trust', '>=', 0.6]], freedom: [['control', '>=', 0.31], ['trust', '>=', 0.06], ['money', '<', 0.5]], steady: [['trust', '>=', 0.41], ['money', '>=', 0.41]] },
    vars: [['runway', 'Your walk-away alternative', 'Weak', 'Strong', 45, [['runway', 0.7], ['risk', -0.2]], 'How good your best option is if this deal fails.'], ['social', 'Relationship history', 'New or strained', 'Long and trusted', 55, [['social', 1]], 'How much goodwill there is between you.'], ['moat', 'Value you can prove', 'Hard to show', 'Clear and measured', 45, [['moat', 1]], 'How clearly you can show what the other side gets.'], ['platform', 'Their alternatives', 'Few', 'Many', 45, [['platform', 0.8]], 'How easily they could go elsewhere.'], ['risk', 'How hard you push', 'Accommodating', 'Hardball', 50, [['risk', 1]], 'Pushing harder wins more, or breaks the deal.'], macro('Their budget pressure')],
    fixed: { competitor: 'price', timing: 'mature', pricing: 'ticket', moatType: 'brand' },
    events: { flagship: ['They agree to a bigger scope', 'The deal grows beyond the original ask.'], priceWar: ['A rival undercuts your price', 'They hear the same offer for less.'], copycat: ['A cheaper alternative pitches them', 'Someone offers to do it for less.'], keyLoss: ['Your contact on their side leaves', 'The person who backed you moves on.'], squeeze: ['They push the price down', 'Price becomes the only topic.'], recalibrate: ['Both sides take a pause', 'A step back to find common ground.'], moonWin: ['The bold ask is accepted', 'They agree to your terms.'], moonLoss: ['The bold ask backfires', 'They walk over the terms.'] },
    risks: [['keyLoss', 1.5, 'Your contact stops replying, or brings in someone new', 'Ask for a meeting with the new decision-maker, framed around their goals', 'Build relationships with two or three people on their side'], ['priceWar', 1.4, 'They mention a competitor’s price', 'Compare value, not price, and offer a smaller option', 'Prepare a value case with numbers before the meeting'], ['moonLoss', 1.3, 'They go quiet after your proposal', 'Offer a phased increase or a trial period', 'Anchor high, but bring a fallback offer ready']],
  }),
  F({
    id: 'retention', domain: 'Commercial strategy', name: 'Client retention & account management',
    blurb: 'Keeping a client or customer, repairing a relationship, renewals.',
    signals: ['client', 'customer', 'account', 'not satisfied', 'unhappy', 'dissatisf', 'churn', 'renew', 'complain', 'retain', 'relationship', 'service', 'escalat', 'feedback'],
    metric: 'Account value',
    weights: { trust: 35, money: 25, security: 15, standing: 15, calm: 10 },
    labels: { trust: 'Client trust', standing: 'Your reputation with them', money: 'Account value' },
    outcomes: [['Strategic partner', 'The client grows with you and refers others.'], ['Retained and renewed', 'The account stays, on healthy terms.'], ['Smaller but healthy', 'A narrower scope you are both happy with.'], ['Relationship reset', 'You keep them, doing something different.'], ['Lukewarm', 'They stay, unhappy, and might leave.'], ['Client lost', 'They leave, and may say why.']],
    lens: { collapse: [['trust', '<', 0.31]], breakout: [['trust', '>=', 0.76], ['money', '>=', 0.66]], freedom: [['trust', '>=', 0.47], ['calm', '>=', 0.47], ['money', '<', 0.55]], steady: [['trust', '>=', 0.59]] },
    vars: [['social', 'Trust in the relationship', 'Damaged', 'Strong', 50, [['social', 1]], 'How much goodwill is left after what went wrong.'], ['moat', 'Quality of your delivery', 'Patchy', 'Excellent', 50, [['moat', 1], ['lockin', 0.3]], 'How well the work itself holds up.'], ['lockin', 'Cost for them to switch', 'Easy', 'Very hard', 45, [['lockin', 1]], 'How painful it would be to replace you.'], ['speed', 'How fast you respond', 'Slow', 'Same day', 55, [['speed', 1]], 'How quickly problems are seen and fixed.'], ['platform', 'Dependence on this account', 'One of many', 'Most of revenue', 45, [['platform', 1]], 'How much of your business rides on this client.'], macro('The client’s own budget')],
    fixed: { competitor: 'price', timing: 'mature', pricing: 'recurring', moatType: 'brand' },
    events: { flagship: ['The client expands the work', 'They give you more.'], intro: ['They refer you to a peer', 'A warm introduction to another buyer.'], copycat: ['A cheaper provider pitches them', 'They hear the same promise for less.'], keyLoss: ['Your champion at the client leaves', 'The person who backed you moves on.'], capitalDry: ['The client freezes budgets', 'Spending stops on their side.'], compound: ['Trust rebuilds month by month', 'Good delivery wins back confidence.'], squeeze: ['They squeeze your margin', 'Price becomes the story.'], obsolete: ['They bring the work in-house', 'They decide to do it themselves.'] },
    risks: [['keyLoss', 1.5, 'Your main contact stops joining calls', 'Ask for a review with their manager, focused on results', 'Meet two other stakeholders every quarter'], ['copycat', 1.4, 'They ask for a detailed breakdown of your costs', 'Lead with outcomes delivered and a plan for what’s next', 'Send a short results report every month'], ['capitalDry', 1.3, 'Invoices start getting paid later', 'Propose a smaller scope before they cut it for you', 'Agree a renewal date and scope early']],
  }),
  F({
    id: 'sales', domain: 'Commercial strategy', name: 'Sales & account expansion',
    blurb: 'Winning new customers, growing a pipeline, upselling.',
    signals: ['sales', 'sell', 'pipeline', 'lead', 'prospect', 'pitch', 'upsell', 'cross-sell', 'quota', 'deal flow', 'close', 'expand the account', 'new clients', 'win business'],
    metric: 'Revenue',
    weights: { money: 40, standing: 15, trust: 15, security: 15, calm: 15 },
    labels: { standing: 'Market reputation', trust: 'Customer relationships' },
    outcomes: [['Pipeline explodes', 'More business than you can handle.'], ['Growing book', 'A steady flow of new revenue.'], ['Selective and profitable', 'Fewer, better customers.'], ['New market', 'You end up selling to a different buyer.'], ['Pipeline dries up', 'Leads stop turning into sales.'], ['Revenue collapse', 'Sales fall below what keeps you going.']],
    lens: { collapse: [['security', '<', 0]], breakout: [['money', '>=', 0.9]], freedom: [['money', '>=', 0.55], ['calm', '>=', 0.6]], steady: [['money', '>=', 0.47]] },
    vars: [runway('Cash while deals close'), ['edge', 'Product vs relationships', 'Product sells itself', 'Relationship-led', 55, [['edge', 1]], 'Whether you win on the product or on who you know.'], social('Network & referrals'), ['speed', 'Sales cycle speed', 'Long cycles', 'Fast', 50, [['speed', 1]], 'How fast prospects decide.'], ['moat', 'Proof & case studies', 'None', 'Plenty', 40, [['moat', 1]], 'Evidence that what you sell works.'], macro('Buyer budgets')],
    fixed: { competitor: 'price', timing: 'inflection', pricing: 'ticket', moatType: 'brand' },
    events: { flagship: ['Lands a flagship customer', 'One logo changes how others see you.'], intro: ['A referral brings a warm lead', 'Someone vouches for you.'], priceWar: ['A rival discounts hard', 'Deals turn into price fights.'], capitalDry: ['Buyers freeze budgets', 'Deals slip to next quarter.'] },
    risks: [['capitalDry', 1.3, 'Two deals in a row slip to next quarter', 'Offer a smaller first step that fits this quarter', 'Keep three times the pipeline you need'], ['priceWar', 1.3, 'Prospects ask for a discount before seeing a demo', 'Qualify on the problem, not the price', 'Publish proof that shows your value']],
  }),

  // ---------------- Business operations ----------------
  F({
    id: 'delivery', domain: 'Business operations', name: 'Project delivery',
    blurb: 'Shipping a project on time, on budget and to the standard promised.',
    signals: ['project', 'deadline', 'deliver', 'deliverable', 'milestone', 'scope', 'budget', 'timeline', 'launch date', 'overrun', 'behind schedule', 'sprint', 'go-live', 'handover'],
    metric: 'Delivery',
    weights: { money: 20, trust: 25, calm: 20, standing: 20, energy: 15 },
    labels: { trust: 'Stakeholder confidence', standing: 'Track record', money: 'Value delivered' },
    outcomes: [['Delivered beyond scope', 'Early, under budget, and it shines.'], ['On time, on budget', 'Delivered as promised.'], ['Delivered, scope trimmed', 'A smaller version shipped calmly.'], ['Re-planned', 'The project became something else.'], ['Slipping', 'Deadlines keep moving.'], ['Project fails', 'It is cancelled or delivered broken.']],
    lens: { collapse: [['trust', '<', 0], ['calm', '<', 0]], breakout: [['standing', '>=', 0.54], ['trust', '>=', 0.52]], freedom: [['calm', '>=', 0.67], ['trust', '>=', 0.57]], steady: [['trust', '>=', 0], ['money', '>=', 0]] },
    vars: [['runway', 'Slack in the schedule', 'None', 'Plenty', 40, [['runway', 1]], 'Time and budget buffer before a slip shows.'], energy('Team capacity'), ['speed', 'Pace of delivery', 'Careful', 'Fast', 55, [['speed', 1]], 'Faster delivery, more risk of mistakes.'], ['specialism', 'Clarity of scope', 'Vague', 'Crystal clear', 50, [['specialism', 1]], 'How well everyone agrees on what done looks like.'], social('Stakeholder support'), ['platform', 'Dependencies on others', 'Self-contained', 'Many', 45, [['platform', 1]], 'Vendors, approvals and other teams you wait on.']],
    events: { platform: ['A dependency slips', 'Another team or vendor is late.'], keyLoss: ['A key team member leaves', 'Knowledge walks out the door.'], health: ['The team burns out', 'Overtime catches up.'], aiBoost: ['A tool speeds up the work', 'Something that took days takes hours.'], compliance: ['Requirements change midway', 'The goalposts move.'] },
    risks: [['platform', 1.4, 'A vendor misses its second check-in', 'Escalate now and plan the work around them', 'Get written dates from every dependency'], ['health', 1.3, 'The team works late most nights', 'Cut scope with the sponsor this week', 'Plan at 80% of capacity'], ['compliance', 1.3, 'New requests arrive without anything dropped', 'Trade every new request for something out', 'Agree a change process at kickoff']],
  }),
  F({
    id: 'resources', domain: 'Business operations', name: 'Resource allocation',
    blurb: 'Where to put limited people, time or money among competing priorities.',
    signals: ['priorit', 'allocat', 'headcount', 'resource', 'capacity', 'budget split', 'trade-off', 'tradeoff', 'focus', 'portfolio', 'which project', 'roadmap', 'bandwidth'],
    metric: 'Return',
    weights: { money: 35, calm: 15, security: 20, fulfil: 10, control: 20 },
    labels: { control: 'Focus and flexibility' },
    outcomes: [['Concentrated win', 'The big bet pays off.'], ['Balanced returns', 'A steady return across the portfolio.'], ['Lean and focused', 'Fewer things, done well, calmly.'], ['Reallocated', 'You moved resources to a new priority.'], ['Spread too thin', 'Everything progresses, nothing finishes.'], ['Overcommitted', 'Promises outrun what you have.']],
    lens: { collapse: [['security', '<', 0], ['calm', '<', 0]], breakout: [['money', '>=', 1]], freedom: [['calm', '>=', 0.71], ['control', '>=', 0.71]], steady: [['money', '>=', 0.47]] },
    vars: [runway('Reserves held back'), energy('People & capacity'), risk('Concentration'), ['speed', 'Speed of reallocating', 'Slow', 'Fast', 50, [['speed', 1]], 'How fast you can move people and money.'], ['lockin', 'Sunk commitments', 'Few', 'Many', 45, [['lockin', 1]], 'Commitments that are hard to unwind.']],
    events: { moonWin: ['The concentrated bet pays off', 'Focus wins.'], moonLoss: ['The concentrated bet misses', 'Too much rode on one thing.'], recalibrate: ['You rebalance priorities', 'A pause to choose again.'] },
    risks: [['moonLoss', 1.3, 'The top priority misses two milestones in a row', 'Decide a cut-off and shift resources if it’s missed', 'Set kill criteria for every bet up front'], ['health', 1.2, 'The same few people are on every project', 'Pause one project to free them', 'Cap how many projects one person carries']],
  }),
  F({
    id: 'transformation', domain: 'Business operations', name: 'Process transformation',
    blurb: 'Changing how work gets done: systems, processes, ways of working.',
    signals: ['process', 'transform', 'system', 'migration', 'erp', 'crm', 'workflow', 'automat', 'efficien', 'digital', 'reorgan', 'ways of working', 'implementation', 'rollout'],
    metric: 'Efficiency',
    weights: { money: 25, trust: 20, calm: 15, control: 15, standing: 10, energy: 15 },
    labels: { trust: 'Team buy-in' },
    outcomes: [['Step change', 'The new way of working transforms results.'], ['Adopted and improving', 'People use it, and it gets better.'], ['Simpler and calmer', 'Less change, but much less friction.'], ['Rethought', 'The change took a different form.'], ['Shelfware', 'The new process exists, nobody uses it.'], ['Change revolt', 'The change breaks things and people push back.']],
    lens: { collapse: [['trust', '<', 0]], breakout: [['money', '>=', 0.83], ['trust', '>=', 0.68]], freedom: [['calm', '>=', 0.69], ['trust', '>=', 0.59]], steady: [['trust', '>=', 0]] },
    vars: [social('Team buy-in'), energy('Change capacity'), ['speed', 'Pace of rollout', 'Phased', 'Big bang', 50, [['speed', 1]], 'Phased rollouts are safer; big bangs are faster.'], ['leverage', 'Automation potential', 'Low', 'High', 50, [['leverage', 1]], 'How much the change can be automated.'], ['lockin', 'Legacy entanglement', 'Clean', 'Deeply tangled', 50, [['lockin', 1]], 'How tied the old way is into everything else.'], ['techShock', 'Pace of tech change', 'Stable', 'Fast-moving', 45, [['techShock', 1]], 'How fast the tools themselves change.']],
    events: { aiBoost: ['Automation pays off', 'Work that took days takes minutes.'], keyLoss: ['The change champion leaves', 'The person driving it moves on.'], obsolete: ['The new system is outdated on arrival', 'Something better comes out.'], health: ['Change fatigue sets in', 'People tire of constant change.'] },
    risks: [['keyLoss', 1.4, 'Your champion stops coming to steering meetings', 'Name a second owner now', 'Have two sponsors, not one'], ['health', 1.3, 'People start working around the new process', 'Ask why and fix the top two complaints', 'Pilot with one team before rolling out']],
  }),

  // ---------------- Innovation ----------------
  F({
    id: 'launch', domain: 'Innovation', name: 'Product launches & R&D',
    blurb: 'Launching a new product, feature or research bet.',
    signals: ['launch', 'new product', 'feature', 'prototype', 'mvp', 'beta', 'r&d', 'research', 'invent', 'patent', 'release', 'go to market', 'product market fit'],
    metric: 'Adoption',
    weights: { money: 30, standing: 20, fulfil: 15, security: 20, calm: 15 },
    labels: { standing: 'Market buzz' },
    outcomes: [['Hit product', 'It finds its market fast.'], ['Steady adoption', 'Users grow month by month.'], ['Niche success', 'A small, loyal market that loves it.'], ['Pivoted product', 'It found a different use than planned.'], ['Quiet launch', 'It ships and nobody much notices.'], ['Failed launch', 'It flops and costs you.']],
    lens: { collapse: [['security', '<', 0]], breakout: [['money', '>=', 0.86], ['standing', '>=', 0.64]], freedom: [['fulfil', '>=', 0.67], ['money', '>=', 0.57]], steady: [['money', '>=', 0.53]] },
    vars: [runway('Budget for the launch'), risk('Ambition of the bet'), ['speed', 'Iteration speed', 'Slow', 'Weekly', 55, [['speed', 1]], 'How fast you learn from users.'], ['edge', 'Tech vs marketing', 'Technology', 'Marketing', 50, [['edge', 1]], 'Whether the launch wins on what it does or on reach.'], ['moat', 'Novelty', 'Me-too', 'Breakthrough', 45, [['moat', 1]], 'How new it really is.'], ['launchTiming', 'Market readiness', 'Too early', 'Ready and waiting', 50, [['serendipity', 0.3], ['macro', 0.3]], 'How ready the market is for it.']],
    fixed: { competitor: 'copycat', timing: 'early', pricing: 'recurring', moatType: 'speed' },
    events: { viral: ['The launch goes viral', 'It spreads beyond your users.'], copycat: ['A competitor ships a clone', 'Your idea, at their scale.'], inflection: ['The market catches up to the idea', 'Suddenly everyone wants it.'], moonLoss: ['The launch flops', 'It doesn’t land.'] },
    risks: [['copycat', 1.4, 'A bigger competitor announces something similar', 'Go deep on one group of users they’ll ignore', 'Launch to a niche first and own it'], ['moonLoss', 1.3, 'Sign-ups are under half the target after a month', 'Talk to ten users who left and fix the top reason', 'Set launch targets and a plan B before launch']],
  }),
  F({
    id: 'tech', domain: 'Innovation', name: 'Technology adoption',
    blurb: 'Adopting AI, a new platform or tooling, or being disrupted by it.',
    signals: ['ai', 'artificial intelligence', 'automation', 'platform', 'software', 'tool', 'technology', 'adopt', 'cloud', 'llm', 'chatgpt', 'claude', 'digital', 'disrupt'],
    metric: 'Productivity',
    weights: { money: 30, control: 20, standing: 15, calm: 15, energy: 20 },
    labels: { control: 'Independence from vendors' },
    outcomes: [['Leapfrog', 'The technology multiplies what you can do.'], ['Steady gains', 'Productivity rises step by step.'], ['Selective use', 'A few tools, used well, without dependence.'], ['Reinvented around it', 'The tech changes what you do.'], ['Pilot purgatory', 'Endless trials, no real change.'], ['Disrupted', 'The technology replaces your edge.']],
    lens: { collapse: [['standing', '<', 0]], breakout: [['money', '>=', 0.86]], freedom: [['control', '>=', 0.46], ['calm', '>=', 0.33]], steady: [['money', '>=', 0.25]] },
    vars: [['leverage', 'How much you use it', 'Barely', 'Deeply', 45, [['leverage', 1]], 'How much of the work runs on the new tech.'], ['techShock', 'Pace of change', 'Stable', 'Paradigm shift', 60, [['techShock', 1]], 'How fast the technology itself moves.'], ['platform', 'Vendor dependence', 'Many options', 'Locked to one', 45, [['platform', 1]], 'How much rides on one vendor.'], ['specialism', 'Depth of skill', 'Broad', 'Deep', 50, [['specialism', 1]], 'Deep skills compound, or get automated.'], runway('Budget to experiment')],
    fixed: { competitor: 'copycat', timing: 'inflection', moatType: 'data' },
    risks: [['obsolete', 1.4, 'Clients ask whether AI could do your work cheaper', 'Show what you do with the tools that they can’t', 'Build expertise in using the tools, not competing with them'], ['platform', 1.3, 'Your vendor changes pricing or terms', 'Price the switch to an alternative this month', 'Keep your data portable']],
  }),

  // ---------------- Organizational strategy ----------------
  F({
    id: 'leadership', domain: 'Organizational strategy', name: 'Leadership & restructuring',
    blurb: 'Leading a team, a reorg, hiring or letting go, organisational change.',
    signals: ['team', 'manager', 'lead', 'leadership', 'hire', 'hiring', 'fire', 'layoff', 'restructur', 'reorg', 'culture', 'morale', 'staff', 'employee', 'retention', 'succession', 'co-founder'],
    metric: 'Team performance',
    weights: { trust: 30, money: 20, calm: 15, standing: 15, control: 10, fulfil: 10 },
    labels: { trust: 'Team trust & morale', standing: 'Your standing as a leader' },
    outcomes: [['High-performing team', 'The team outgrows what you hoped.'], ['Stable and improving', 'A healthy team that gets better.'], ['Calm, capable team', 'Smaller ambitions, strong culture.'], ['Reshaped organisation', 'The team became something new.'], ['Stuck culture', 'Same problems, quarter after quarter.'], ['Exodus', 'Good people leave and trust breaks.']],
    lens: { collapse: [['trust', '<', 0]], breakout: [['trust', '>=', 0.72], ['money', '>=', 0.7]], freedom: [['trust', '>=', 0.63], ['calm', '>=', 0.58]], steady: [['trust', '>=', 0.35]] },
    vars: [social('Team trust'), energy('Your bandwidth as a leader'), ['speed', 'Pace of change', 'Gradual', 'Fast', 50, [['speed', 1]], 'Fast reorganisations move further and hurt more.'], ['lockin', 'Key-person dependence', 'Spread out', 'All on a few', 45, [['lockin', 0.6], ['platform', 0.5]], 'How much depends on a few people.'], runway('Budget for people'), macro('Hiring market')],
    events: { keyLoss: ['A key person resigns', 'Someone the team relies on leaves.'], flagship: ['A great hire joins', 'One person lifts the whole team.'], health: ['The team burns out', 'Morale drops under the load.'], commitment: ['A promise to the team reshapes plans', 'What you owe your people changes the choice.'], compound: ['Trust compounds', 'Each good decision makes the next easier.'] },
    risks: [['keyLoss', 1.5, 'A strong performer stops speaking up in meetings', 'Have a one-to-one this week about what they want next', 'Know what each key person needs to stay'], ['health', 1.3, 'Sick days and late replies rise across the team', 'Drop one deliverable and say why', 'Review workload every month']],
  }),

  // ---------------- Financial strategy ----------------
  F({
    id: 'capital', domain: 'Financial strategy', name: 'Capital allocation & cash flow',
    blurb: 'Cash flow, spending, debt, reserves and where the money goes.',
    signals: ['cash', 'cash flow', 'debt', 'loan', 'cost', 'costs', 'budget', 'margin', 'profit', 'expense', 'spend', 'overhead', 'payroll', 'invoice', 'financ', 'afford', 'budget-heavy'],
    metric: 'Cash position',
    weights: { security: 35, money: 30, calm: 15, control: 20 },
    labels: { security: 'Cash cushion', control: 'Financial flexibility' },
    outcomes: [['Cash machine', 'Strong cash and room to invest.'], ['Healthy cash flow', 'Money in steadily beats money out.'], ['Lean and solvent', 'Small, careful, and never short.'], ['Restructured finances', 'You changed how the money works.'], ['Tight month to month', 'Always just enough, never more.'], ['Cash crisis', 'You run out of money.']],
    lens: { collapse: [['security', '<', 0]], breakout: [['money', '>=', 0.66], ['security', '>=', 0.56]], freedom: [['security', '>=', 0.47], ['calm', '>=', 0.47]], steady: [['security', '>=', 0.23], ['money', '>=', 0.35]] },
    vars: [runway('Cash reserves'), ['lockin', 'Fixed costs', 'Mostly variable', 'Mostly fixed', 45, [['lockin', 1]], 'Fixed costs are cheaper when busy and dangerous when quiet.'], risk('Leverage & debt'), macro('Cost of money'), ['platform', 'Concentration of income', 'Many sources', 'One source', 45, [['platform', 1]], 'How much income depends on one payer.']],
    fixed: { timing: 'mature', pricing: 'recurring' },
    events: { capitalDry: ['Credit gets tight', 'Money is harder and dearer to borrow.'], easyMoney: ['Cheap money returns', 'Credit is easy for a while.'], squeeze: ['Margins get squeezed', 'Costs rise faster than prices.'], keyLoss: ['Your biggest payer leaves', 'A large share of income goes.'] },
    risks: [['capitalDry', 1.4, 'Cash on hand falls below three months of costs', 'Chase every invoice and pause spending that can wait', 'Keep three to six months of costs in reserve'], ['keyLoss', 1.3, 'Your biggest customer starts paying late', 'Talk to them about it this week', 'Keep any one payer below a third of income']],
  }),
  F({
    id: 'personalFinance', domain: 'Financial strategy', name: 'Personal finance & investing',
    blurb: 'Savings, investing, buying a home, retirement or a big purchase.',
    signals: ['savings', 'invest', 'stocks', 'pension', 'retire', 'mortgage', 'house', 'buy a home', 'property', 'portfolio', 'crypto', 'net worth', 'inheritance', 'rent or buy'],
    metric: 'Net worth',
    weights: { money: 35, security: 30, calm: 20, control: 15 },
    outcomes: [['Financial independence', 'Your money works harder than you do.'], ['Steady wealth building', 'Net worth grows year by year.'], ['Enough, and calm', 'No worries, without chasing more.'], ['Changed strategy', 'You shifted how you save or invest.'], ['Treading water', 'Savings barely move.'], ['Financial setback', 'A loss sets you back years.']],
    lens: { collapse: [['security', '<', 0]], breakout: [['money', '>=', 0.75], ['security', '>=', 0.53]], freedom: [['security', '>=', 0.51], ['calm', '>=', 0.56]], steady: [['money', '>=', 0.43]] },
    vars: [runway('Emergency fund'), risk('Investment risk'), ['lockin', 'Money tied up', 'Liquid', 'Locked away', 40, [['lockin', 1]], 'How much is in property, pensions or other hard-to-sell things.'], macro('Markets & rates'), ['speed', 'How much you save', 'Little', 'A lot', 50, [['speed', 0.6], ['runway', 0.3]], 'The share of income you put away.']],
    fixed: { timing: 'mature' },
    events: { moonWin: ['A big investment pays off', 'One bet multiplies.'], moonLoss: ['An investment crashes', 'A large loss.'], capitalDry: ['Rates rise', 'Borrowing costs more.'], compound: ['Compounding quietly works', 'Returns on returns.'] },
    risks: [['moonLoss', 1.3, 'One investment grows past a quarter of everything you own', 'Rebalance back to your plan', 'Write a target mix and rebalance yearly'], ['capitalDry', 1.2, 'Your mortgage or loan rate is due to reset', 'Price fixing now against the risk of higher rates', 'Keep debt payments under a third of income']],
  }),

  // ---------------- Market strategy ----------------
  F({
    id: 'market', domain: 'Market strategy', name: 'Competitive positioning & market entry',
    blurb: 'Entering a market, expanding, competing with rivals.',
    signals: ['competitor', 'competition', 'market share', 'positioning', 'expand', 'expansion', 'new market', 'enter', 'international', 'rival', 'differentiat', 'niche', 'incumbent', 'franchise'],
    metric: 'Market position',
    weights: { money: 30, standing: 25, security: 20, control: 15, calm: 10 },
    labels: { standing: 'Market position' },
    outcomes: [['Market leader', 'You take the lead in the market.'], ['Solid foothold', 'A durable, growing share.'], ['Defended niche', 'A corner of the market that is yours.'], ['Repositioned', 'You compete somewhere else.'], ['Stuck in the middle', 'Neither cheapest nor best.'], ['Pushed out', 'Rivals squeeze you out.']],
    lens: { collapse: [['standing', '<', 0], ['security', '<', 0]], breakout: [['standing', '>=', 0.76], ['money', '>=', 0.76]], freedom: [['standing', '>=', 0.5], ['calm', '>=', 0.55]], steady: [['money', '>=', 0.55]] },
    vars: [runway('Resources to compete'), ['edge', 'Product vs distribution', 'Product', 'Distribution', 50, [['edge', 1]], 'Where you win.'], ['moat', 'Defensibility', 'None', 'Strong', 40, [['moat', 1]], 'How hard you are to dislodge.'], ['speed', 'Speed vs rivals', 'Slower', 'Faster', 50, [['speed', 1]], 'How fast you move compared with competitors.'], risk('Aggressiveness'), macro('Market growth')],
    fixed: { competitor: 'price', timing: 'inflection', moatType: 'brand' },
    risks: [['incumbent', 1.4, 'The market leader cuts price in your segment', 'Avoid a price war: compete on service or speed', 'Pick a segment the leader doesn’t care about'], ['priceWar', 1.3, 'Win rates fall while deal sizes shrink', 'Drop the customers who only buy on price', 'Build a reason to buy that isn’t price']],
  }),

  // ---------------- Human dynamics ----------------
  F({
    id: 'stakeholders', domain: 'Human dynamics', name: 'Stakeholder management & conflict',
    blurb: 'Managing people with different interests, resolving a conflict, aligning a group.',
    signals: ['stakeholder', 'conflict', 'disagree', 'dispute', 'tension', 'align', 'politics', 'board', 'partner', 'co-founder', 'mediat', 'difficult conversation', 'trust', 'both sides', 'collaborat'],
    metric: 'Alignment',
    weights: { trust: 40, calm: 20, control: 15, standing: 15, fulfil: 10 },
    labels: { trust: 'Trust between the parties', standing: 'Your credibility' },
    outcomes: [['Aligned and energised', 'Everyone pulls the same way.'], ['Working agreement', 'Differences managed, work moving.'], ['Respectful distance', 'Less together, without the friction.'], ['New arrangement', 'A different set-up that suits everyone.'], ['Simmering', 'The tension stays under the surface.'], ['Open conflict', 'The relationship breaks down.']],
    lens: { collapse: [['trust', '<', 0]], breakout: [['trust', '>=', 0.69], ['standing', '>=', 0.51]], freedom: [['calm', '>=', 0.47], ['control', '>=', 0.47]], steady: [['trust', '>=', 0.5]] },
    vars: [social('Goodwill between you'), ['platform', 'Power imbalance', 'Even', 'Lopsided', 40, [['platform', 1]], 'How much one side can decide for the other.'], ['speed', 'How directly you address it', 'Avoid it', 'Head on', 50, [['speed', 0.6], ['risk', 0.4]], 'Direct conversations resolve faster, and can flare.'], energy('Patience left'), ['lockin', 'How bound together you are', 'Free to part', 'Tied together', 50, [['lockin', 1]], 'Contracts, shared ownership or history that keep you together.']],
    events: { keyLoss: ['A key ally withdraws', 'Someone on your side steps back.'], intro: ['A respected go-between steps in', 'Someone both sides trust helps.'], commitment: ['A shared commitment reframes things', 'A common goal changes the conversation.'], recalibrate: ['Everyone takes a breath', 'A pause cools things down.'] },
    risks: [['keyLoss', 1.4, 'Messages get shorter and copy in more people', 'Ask for a one-to-one conversation, not more email', 'Agree how disagreements get raised before they happen'], ['moonLoss', 1.3, 'Someone threatens to escalate or leave', 'Name what each side needs, then look for overlap', 'Settle small disagreements early']],
  }),
  F({
    id: 'relationships', domain: 'Human dynamics', name: 'Relationships & family',
    blurb: 'A partner, family, friendship or a relationship decision.',
    signals: ['partner', 'relationship', 'marriage', 'married', 'divorce', 'wife', 'husband', 'boyfriend', 'girlfriend', 'family', 'kids', 'children', 'parent', 'baby', 'friend', 'wedding', 'breakup'],
    metric: 'Closeness',
    weights: { trust: 35, fulfil: 30, calm: 20, energy: 10, security: 5 },
    labels: { trust: 'Closeness & trust' },
    outcomes: [['Thriving together', 'Closer and stronger than before.'], ['Steady partnership', 'A dependable, good relationship.'], ['Calm and content', 'Peaceful, if quieter.'], ['Reinvented', 'The relationship changes shape.'], ['Drifting apart', 'Distance grows quietly.'], ['Breakdown', 'The relationship breaks.']],
    lens: { collapse: [['trust', '<', 0]], breakout: [['trust', '>=', 0.84], ['fulfil', '>=', 0.74]], freedom: [['calm', '>=', 0.74], ['trust', '>=', 0.59]], steady: [['trust', '>=', 0.53]] },
    vars: [social('Trust & closeness'), energy('Time & energy for each other'), ['lockin', 'Commitments that bind', 'Few', 'Many', 50, [['lockin', 1]], 'Home, children, money and history you share.'], ['speed', 'How fast things change', 'Slowly', 'All at once', 45, [['speed', 1]], 'Big changes at once strain any relationship.'], runway('Money & stability')],
    events: { keyLoss: ['Someone important pulls away', 'A relationship cools.'], commitment: ['A commitment changes everything', 'A move, a child or a promise.'], health: ['Stress spills into the relationship', 'Pressure from outside lands at home.'], compound: ['Small moments add up', 'Everyday care compounds.'], recalibrate: ['You make time to talk', 'A pause to reconnect.'] },
    risks: [['keyLoss', 1.4, 'You stop sharing small news with each other', 'Plan an evening with no screens to talk', 'Keep one regular ritual that’s just yours'], ['health', 1.3, 'Arguments start over small things', 'Name the outside pressure and tackle it together', 'Agree how you’ll handle stressful seasons']],
  }),

  // ---------------- Risk and resilience ----------------
  F({
    id: 'crisis', domain: 'Risk and resilience', name: 'Crisis & contingency planning',
    blurb: 'A crisis, a shock from outside, or planning for one.',
    signals: ['crisis', 'emergency', 'disaster', 'shock', 'recession', 'pandemic', 'lawsuit', 'breach', 'outage', 'contingency', 'worst case', 'disrupt', 'downturn', 'collapse', 'survive', 'war', 'tariff'],
    metric: 'Resilience',
    weights: { security: 35, calm: 20, trust: 15, control: 20, money: 10 },
    labels: { security: 'Reserves to absorb the shock', control: 'Options still open' },
    outcomes: [['Stronger after the storm', 'The crisis left you better placed.'], ['Weathered it', 'Shaken, but intact and recovering.'], ['Smaller and safe', 'You cut back and came through calm.'], ['Remade by it', 'The crisis forced a new direction.'], ['Limping on', 'Still recovering, with little room.'], ['Overwhelmed', 'The shock was more than you could absorb.']],
    lens: { collapse: [['security', '<', 0], ['control', '<', 0]], breakout: [['security', '>=', 0.56], ['money', '>=', 0.61]], freedom: [['security', '>=', 0.42], ['calm', '>=', 0.47]], steady: [['security', '>=', 0.23]] },
    vars: [runway('Reserves'), energy('Stamina'), ['platform', 'Exposure to the shock', 'Sheltered', 'Exposed', 50, [['platform', 0.6], ['serendipity', 0.5]], 'How directly the shock reaches you.'], ['speed', 'Speed of response', 'Slow', 'Immediate', 55, [['speed', 1]], 'How fast you act once it hits.'], social('People you can call on'), macro('Wider conditions')],
    fixed: { timing: 'mature' },
    events: { capitalDry: ['The shock hits revenue', 'Income drops suddenly.'], keyLoss: ['A key supplier or partner fails', 'Someone you depend on goes down.'], recalibrate: ['You regroup', 'A deliberate pause to plan the next move.'], easyMoney: ['Relief support arrives', 'Help becomes available.'] },
    risks: [['capitalDry', 1.5, 'Two weeks of income well below normal', 'Activate the contingency plan: cut, defer, and talk to lenders early', 'Write a one-page plan for losing a third of income'], ['keyLoss', 1.4, 'A supplier or partner misses a commitment', 'Contact your backup option today', 'Have a backup for every critical supplier']],
  }),
]

export const FAMILY_BY_ID = Object.fromEntries(FAMILIES.map((f) => [f.id, f]))

// The names only, safe to show anyone (for "Read as" and adding a family by hand).
export const FAMILY_NAMES = FAMILIES.map(({ id, name, domain, blurb }) => ({ id, name, domain, blurb }))

// The decision types from before families, and the family each now starts from.
export const TYPE_FAMILY = { business: 'venture', career: 'career', creative: 'creative', life: 'life', relationship: 'relationships', health: 'health', study: 'education' }
