// The four variable groups that drive the simulation. Sliders run 0–100;
// choices pick one named option.

export const GROUPS = [
  {
    id: 'personal',
    title: 'Player Stats',
    subtitle: 'Personal & internal',
    vars: [
      { key: 'runway', label: 'Runway & Liquidity', lo: '0 months', hi: '24+ months', def: 40,
        help: 'Months of cash or buffer before forced compromises kick in.' },
      { key: 'energy', label: 'Energy & Bandwidth', lo: 'Depleted', hi: 'Abundant', def: 60,
        help: 'Cognitive capacity, health and focus hours. High ambition on low bandwidth breeds burnout branches.' },
      { key: 'risk', label: 'Risk Appetite', lo: 'Preserve', hi: 'Moonshot', def: 50,
        help: 'Conservative preservation versus asymmetric moonshot tolerance.' },
      { key: 'specialism', label: 'Skill Mix', lo: 'Generalist', hi: 'Deep specialist', def: 50,
        help: 'Adaptable generalist versus deep specialised expertise.' },
      { key: 'leverage', label: 'AI & Automation Leverage', lo: 'Manual', hi: 'Heavily automated', def: 40,
        help: 'How much automation and AI leverage you have behind you.' },
      { key: 'social', label: 'Social & Relationship Capital', lo: 'Thin', hi: 'Deep', def: 50,
        help: 'Network strength, reputation and key personal commitments.' },
    ],
  },
  {
    id: 'engine',
    title: 'The Engine',
    subtitle: 'Professional & business',
    vars: [
      { key: 'edge', label: 'Product vs Distribution Edge', lo: 'Product', hi: 'Distribution', def: 50,
        help: 'Winning through superior capability, or through audience, channels and relationships.' },
      { key: 'pricing', label: 'Pricing & Margin', kind: 'choice', def: 'recurring',
        options: [['volume', 'Volume / low margin'], ['ticket', 'High-ticket'], ['recurring', 'Recurring']],
        help: 'High-volume/low-margin, high-ticket/high-touch, or recurring/scalable.' },
      { key: 'lockin', label: 'Switching Costs & Lock-in', lo: 'Easy to leave', hi: 'Deeply locked in', def: 40,
        help: 'How painful it is for others to leave you, and for you to pivot away from them.' },
      { key: 'speed', label: 'Execution Speed', lo: 'Slow cycles', hi: 'Ship daily', def: 55,
        help: 'How fast you ship, test and iterate compared with the world around you.' },
    ],
  },
  {
    id: 'arena',
    title: 'The Arena',
    subtitle: 'Strategic & competitive',
    vars: [
      { key: 'timing', label: 'Market Timing', kind: 'choice', def: 'inflection',
        options: [['early', 'Early'], ['inflection', 'Inflection'], ['mature', 'Mature']],
        help: 'Nascent and education-heavy, a land-grab inflection point, or saturated with margin compression.' },
      { key: 'competitor', label: 'Competitor Response', kind: 'choice', def: 'copycat',
        options: [['passive', 'Passive'], ['price', 'Price-cutters'], ['copycat', 'Copycats']],
        help: 'Slow incumbents, aggressive price-cutters, or fast-following copycats.' },
      { key: 'platform', label: 'Regulatory & Platform Dependency', lo: 'Independent', hi: 'One gatekeeper', def: 45,
        help: 'Exposure to algorithm changes, compliance shifts, gatekeepers or single-vendor risk.' },
      { key: 'moat', label: 'Moat Strength', lo: 'None', hi: 'Fortress', def: 35,
        help: 'How much asymmetric advantage you hold.' },
      { key: 'moatType', label: 'Moat Type', kind: 'choice', def: 'brand',
        options: [['data', 'Data'], ['brand', 'Brand'], ['speed', 'Speed'], ['regulatory', 'Regulatory'], ['network', 'Network']],
        help: 'Each moat blunts a different kind of attack.' },
    ],
  },
  {
    id: 'chaos',
    title: 'Chaos Multipliers',
    subtitle: 'Macro & black swans',
    vars: [
      { key: 'macro', label: 'Macro & Cost of Capital', lo: 'Contraction', hi: 'Boom', def: 45,
        help: 'Tight budgets and expensive money, or a boom with easy money.' },
      { key: 'techShock', label: 'Tech Disruption Shock', lo: 'Calm', hi: 'Paradigm shift', def: 55,
        help: 'How likely a new tool or model makes a core skill 10x cheaper, or obsolete overnight.' },
      { key: 'serendipity', label: 'Serendipity / Tail Events', lo: 'Rare', hi: 'Frequent', def: 40,
        help: 'How often rare windfalls and sudden crises hit the timeline.' },
    ],
  },
]

export const ALL_VARS = GROUPS.flatMap((g) => g.vars)

export const defaultVars = () => Object.fromEntries(ALL_VARS.map((v) => [v.key, v.def]))

// ---------- scenarios ----------
// The maths underneath is the same for every scenario; a scenario type gives
// the variables, events and traps the words that fit the decision. The user
// can then rewrite any of them in their own words.

const opts = (key, names) => ({ options: GROUPS.flatMap((g) => g.vars).find((v) => v.key === key).options.map(([k], i) => [k, names[i]]) })

export const SCENARIO_TYPES = [
  {
    id: 'business',
    name: 'Starting a business',
    blurb: 'A company, product or service you are building.',
    vars: {},
    events: {},
  },
  {
    id: 'career',
    name: 'Career change',
    blurb: 'Switching role, field or employer, or going freelance.',
    groups: { engine: 'How you create value', arena: 'Your field & rivals' },
    vars: {
      runway: { label: 'Savings & Financial Buffer', help: 'Months you could live without new income before you must take whatever comes.' },
      social: { label: 'Network & Reputation', help: 'Who knows your work, vouches for you and would hire you.' },
      edge: { label: 'Craft vs Connections Edge', lo: 'Craft', hi: 'Connections', help: 'Winning on the quality of your work, or on who knows and recommends you.' },
      pricing: { label: 'How You Get Paid', help: 'Many small gigs, a few big contracts, or a salary or retainer.', ...opts('pricing', ['Many small gigs', 'Few big contracts', 'Salary / retainer']) },
      lockin: { label: 'Golden Handcuffs', lo: 'Free to leave', hi: 'Locked in', help: 'Pensions, vesting, visas or status that make leaving costly, and that keep others relying on you.' },
      speed: { label: 'Learning & Shipping Speed', lo: 'Slow', hi: 'Very fast', help: 'How fast you learn the new field and produce work in it.' },
      timing: { label: 'Field Timing', help: 'An emerging field, one that is booming, or one that is crowded.', ...opts('timing', ['Emerging', 'Booming', 'Crowded']) },
      competitor: { label: 'Competition for Roles', help: 'Few rivals, people undercutting on pay, or a wave of fast-trained newcomers.', ...opts('competitor', ['Few rivals', 'Undercutters', 'Newcomers']) },
      platform: { label: 'Dependence on One Employer', lo: 'Many options', hi: 'One gatekeeper', help: 'How much rides on one employer, client, licence body or platform.' },
      moat: { label: 'Career Moat', lo: 'Replaceable', hi: 'Irreplaceable', help: 'How hard you are to replace.' },
      moatType: { help: 'What makes you hard to replace.', ...opts('moatType', ['Rare knowledge', 'Reputation', 'Speed', 'Credentials', 'Network']) },
      macro: { label: 'Job Market & Economy', lo: 'Hiring freeze', hi: 'Hiring boom', help: 'Whether employers are cutting or hiring.' },
    },
    events: {
      flagship: { label: 'Lands a career-defining role', text: 'One opportunity changes the trajectory.' },
      viral: { label: 'Your work gets widely noticed', text: 'Something you did travels far beyond your circle.' },
      priceWar: { label: 'Pay rates in your field drop', text: 'Employers find cheaper ways to get the same work done.' },
      copycat: { label: 'A wave of newcomers floods your field', text: 'What took you years to learn, others now learn in months.' },
      incumbent: { label: 'A big employer reshapes your field', text: 'One large player changes how everyone else has to work.' },
      platform: { label: 'Your employer or gatekeeper changes the rules', text: 'The ground you built on moves overnight.' },
      compliance: { label: 'New licensing or rules land', text: 'New rules redraw who is allowed to do the work.' },
      pivot: { label: 'A surprising move into a new field', text: 'You take what still works and point it somewhere unexpected.' },
      capitalDry: { label: 'Hiring freezes across the field', text: 'Budgets freeze and openings disappear.' },
      easyMoney: { label: 'A hiring boom opens', text: 'Everyone is hiring and offers are generous.' },
      keyLoss: { label: 'A mentor or key ally moves on', text: 'Someone who opened doors for you is no longer there.' },
      moonWin: { label: 'The big leap pays off', text: 'The bold move lands.' },
      moonLoss: { label: 'The big leap backfires', text: 'The bold move does not land, and it costs you.' },
      compound: { label: 'Reputation quietly compounds', text: 'People keep coming back and referring others.' },
      inflection: { label: 'Your field suddenly takes off', text: 'Suddenly everyone needs what you were early to.' },
      squeeze: { label: 'Pay gets squeezed', text: 'The field matures and cost becomes the only story.' },
    },
    notes: { 'Lock-in bites back': 'The golden handcuffs tighten' },
  },
  {
    id: 'creative',
    name: 'Creative or independent work',
    blurb: 'Art, writing, music, content, research or any body of work of your own.',
    groups: { engine: 'How the work earns', arena: 'Your scene & rivals' },
    vars: {
      edge: { label: 'Craft vs Audience Edge', lo: 'Craft', hi: 'Audience', help: 'Winning on the work itself, or on reach and community.' },
      pricing: { label: 'How the Work Earns', help: 'Many cheap sales, commissions and patrons, or subscriptions and members.', ...opts('pricing', ['Many cheap sales', 'Commissions', 'Subscriptions']) },
      lockin: { label: 'Fan Loyalty & Exclusivity', lo: 'Casual fans', hi: 'Devoted', help: 'How attached your audience is, and how tied you are to them and their expectations.' },
      speed: { label: 'Output Pace', lo: 'Slow & rare', hi: 'Constant', help: 'How often you put new work into the world.' },
      timing: { label: 'Scene Timing', help: 'Underground, breaking out, or saturated.', ...opts('timing', ['Underground', 'Breaking out', 'Saturated']) },
      competitor: { label: 'Other Creators', help: 'Few others, free or cheap rivals, or imitators.', ...opts('competitor', ['Few others', 'Free / cheap', 'Imitators']) },
      platform: { label: 'Platform Dependence', lo: 'Own channels', hi: 'One platform', help: 'How much your reach depends on one platform, label, publisher or algorithm.' },
      moat: { label: 'Distinctiveness', lo: 'Generic', hi: 'Unmistakable', help: 'How hard your work is to mistake for anyone else’s.' },
      moatType: { help: 'What makes the work yours.', ...opts('moatType', ['Catalogue', 'Signature style', 'Speed', 'Rights & IP', 'Community']) },
      macro: { label: 'Economy & Spending', lo: 'Tight wallets', hi: 'Spending freely', help: 'Whether people have money to spend on work like yours.' },
    },
    events: {
      flagship: { label: 'Lands a big commission or deal', text: 'One deal changes the trajectory.' },
      viral: { label: 'A piece goes viral', text: 'Something you made escapes your circle and spreads.' },
      priceWar: { label: 'Free and cheap work floods the market', text: 'Good-enough work becomes free.' },
      copycat: { label: 'Imitators copy your style', text: 'What took you years to find, others copy in weeks.' },
      incumbent: { label: 'A big studio, label or publisher moves in', text: 'The giant notices your corner.' },
      compliance: { label: 'Copyright or platform rules shift', text: 'New rules redraw who gets paid.' },
      obsolete: { label: 'AI makes your style cheap to imitate', text: 'A paradigm shift makes your edge cheap.' },
      capitalDry: { label: 'Fans and buyers tighten spending', text: 'Budgets freeze and fewer people pay.' },
      easyMoney: { label: 'A wave of new money for creators', text: 'Funds, grants and buyers are suddenly plentiful.' },
      keyLoss: { label: 'A key collaborator walks away', text: 'A partner, agent or anchor relationship leaves.' },
      moonWin: { label: 'The big project lands', text: 'The ambitious piece finds its audience.' },
      moonLoss: { label: 'The big project flops', text: 'The ambitious piece misses, and it costs you.' },
      compound: { label: 'Your audience quietly compounds', text: 'People stay, return and bring others.' },
      inflection: { label: 'Your scene breaks into the mainstream', text: 'Suddenly everyone wants what you were early to.' },
      squeeze: { label: 'Prices for work like yours collapse', text: 'The scene saturates and price becomes the only story.' },
    },
    notes: { 'Lock-in bites back': 'Your audience boxes you in' },
  },
  {
    id: 'life',
    name: 'A big life decision',
    blurb: 'A move, a relationship, a study path, a project: anything else.',
    groups: { engine: 'How you move toward it', arena: 'The situation around you' },
    vars: {
      runway: { label: 'Buffer (Money & Time)', help: 'How long you can keep going before you are forced to settle.' },
      social: { label: 'Support Network', help: 'People who back you, and commitments you carry.' },
      edge: { label: 'Depth vs Reach', lo: 'Depth', hi: 'Reach', help: 'Going deep on quality, or wide on people and options.' },
      pricing: { label: 'How Rewards Arrive', help: 'Many small wins, a few big wins, or steady repeating ones.', ...opts('pricing', ['Many small wins', 'A few big wins', 'Steady, repeating']) },
      lockin: { label: 'Commitment & Ties', lo: 'Easy to change', hi: 'Deeply committed', help: 'How hard it is to undo, for you and for others relying on you.' },
      speed: { label: 'Pace of Action', lo: 'Slow & careful', hi: 'Fast', help: 'How fast you act, test and adjust.' },
      timing: { label: 'Timing', help: 'Early, right on time, or late.', ...opts('timing', ['Early', 'Right moment', 'Late']) },
      competitor: { label: 'Opposition', help: 'Little opposition, people undercutting you, or people copying you.', ...opts('competitor', ['Little', 'Undercutting', 'Copying']) },
      platform: { label: 'Dependence on One Gatekeeper', lo: 'Independent', hi: 'One gatekeeper', help: 'How much rides on one person, institution or system saying yes.' },
      moat: { label: 'Unfair Advantage', lo: 'None', hi: 'Strong', help: 'What you have that others cannot easily get.' },
      moatType: { label: 'Advantage Type', help: 'Each advantage protects against a different kind of setback.', ...opts('moatType', ['Knowledge', 'Reputation', 'Speed', 'Credentials', 'Network']) },
      macro: { label: 'The Wider Economy', lo: 'Contraction', hi: 'Boom', help: 'Whether money and opportunity are tight or plentiful.' },
    },
    events: {
      flagship: { label: 'A breakthrough opportunity', text: 'One opening changes the trajectory.' },
      viral: { label: 'Sudden visibility', text: 'What you are doing gets noticed far beyond your circle.' },
      priceWar: { label: 'Someone undercuts you', text: 'Another option looks cheaper or easier.' },
      copycat: { label: 'Others copy your path', text: 'What was rare becomes common.' },
      incumbent: { label: 'A powerful player steps in', text: 'Someone with more power notices.' },
      platform: { label: 'A gatekeeper changes the rules', text: 'The ground you built on moves overnight.' },
      compliance: { label: 'New rules apply', text: 'New rules redraw what is allowed.' },
      capitalDry: { label: 'Money gets tight', text: 'Budgets freeze and everything costs more.' },
      easyMoney: { label: 'Money gets easy', text: 'Resources are suddenly plentiful.' },
      moonWin: { label: 'The big bet pays off', text: 'The bold choice lands.' },
      moonLoss: { label: 'The big bet backfires', text: 'The bold choice does not land, and it costs you.' },
      compound: { label: 'Quiet compounding', text: 'Small, consistent gains add up.' },
      inflection: { label: 'The moment arrives', text: 'Suddenly the world wants what you were early to.' },
      squeeze: { label: 'Returns shrink', text: 'What used to pay off well now pays off less.' },
    },
  },
]

export const defaultScenario = () => ({ type: 'business', name: '', custom: { vars: {}, events: {} } })

// All the words for one scenario: its type's wording, then the user's own edits on top.
export function resolveWords(scenario, baseEvents) {
  const type = SCENARIO_TYPES.find((t) => t.id === scenario?.type) ?? SCENARIO_TYPES[0]
  const custom = scenario?.custom ?? {}
  const varOf = (v) => ({ ...v, ...(type.vars[v.key] ?? {}), ...(custom.vars?.[v.key] ?? {}) })
  const groups = GROUPS.map((g) => ({ ...g, subtitle: type.groups?.[g.id] ?? g.subtitle, vars: g.vars.map(varOf) }))
  const events = {}
  for (const e of baseEvents) {
    const w = { label: e.label, text: e.text, ...(type.events[e.id] ?? {}) }
    if (custom.events?.[e.id]) w.label = custom.events[e.id]
    events[e.id] = w
  }
  return { type, groups, vars: groups.flatMap((g) => g.vars), events, notes: type.notes ?? {} }
}

