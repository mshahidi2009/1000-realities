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
    metric: 'Wealth',
    vars: {},
    events: {},
  },
  {
    id: 'career',
    name: 'Career change',
    blurb: 'Switching role, field or employer, or going freelance.',
    metric: 'Earnings',
    titles: { personal: ['You', 'What you bring'], engine: ['Your Work', 'How you create value'], arena: ['The Field', 'Your field & rivals'], chaos: ['The Wider World', 'The economy & shocks'] },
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
    metric: 'Reach & income',
    titles: { personal: ['You', 'What you bring'], engine: ['The Work', 'How the work earns'], arena: ['Your Scene', 'Your scene & rivals'], chaos: ['The Wider World', 'The economy & shocks'] },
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
  // ----- scenario types with their own variables -----
  // Each variable drives one or more of the simulation's levers (see LEVERS).
  // Levers nothing drives switch off, and so do the events that need them:
  // with no competitors in a scenario there are no price wars.
  {
    id: 'life',
    name: 'A big life decision',
    blurb: 'A move, a leap, a new chapter: any big decision that is not about a market.',
    metric: 'Progress',
    groups: [
      { id: 'you', title: 'You', subtitle: 'What you bring', vars: [
        { key: 'runway', label: 'Buffer (Money & Time)', lo: 'None', hi: 'Plenty', def: 40, drives: [['runway', 1]],
          help: 'How long you can keep going before you are forced to settle.' },
        { key: 'energy', label: 'Energy & Health', lo: 'Depleted', hi: 'Abundant', def: 60, drives: [['energy', 1]],
          help: 'How much you have to give right now.' },
        { key: 'risk', label: 'Appetite for Change', lo: 'Play it safe', hi: 'Leap', def: 50, drives: [['risk', 1]],
          help: 'How big a swing you are willing to take.' },
        { key: 'social', label: 'Support Network', lo: 'On my own', hi: 'Well supported', def: 50, drives: [['social', 1]],
          help: 'People who back you and would catch you.' },
        { key: 'clarity', label: 'Clarity About What You Want', lo: 'Unsure', hi: 'Crystal clear', def: 50, drives: [['specialism', 0.8]],
          help: 'Clear wants make detours less likely; uncertainty opens the door to surprising pivots.' },
      ] },
      { id: 'decision', title: 'The Decision', subtitle: 'Its shape', vars: [
        { key: 'permanence', label: 'How Hard to Undo', lo: 'Easy to undo', hi: 'Permanent', def: 40, drives: [['lockin', 1]],
          help: 'Hard-to-undo choices compound quietly, but make changing course expensive.' },
        { key: 'speed', label: 'Pace of Change', lo: 'Gradual', hi: 'All at once', def: 50, drives: [['speed', 1]],
          help: 'Fast change moves you further, and strains you more.' },
        { key: 'gatekeeper', label: 'Depends on Someone Else’s Yes', lo: 'In my hands', hi: 'Out of my hands', def: 30, drives: [['platform', 1]],
          help: 'A visa, a landlord, an institution or a person whose decision you need.' },
        { key: 'help', label: 'Help & Resources', lo: 'Doing it alone', hi: 'Well resourced', def: 40, drives: [['leverage', 1]],
          help: 'Tools, services and paid help that multiply your effort.' },
      ] },
      { id: 'world', title: 'The World Around It', subtitle: 'What you do not control', vars: [
        { key: 'macro', label: 'Outside Conditions', lo: 'Tough', hi: 'Favourable', def: 50, drives: [['macro', 1]],
          help: 'The economy, the place, the season of life.' },
        { key: 'serendipity', label: 'Surprises & Luck', lo: 'Rare', hi: 'Frequent', def: 40, drives: [['serendipity', 1]],
          help: 'How often windfalls and shocks arrive out of nowhere.' },
      ] },
    ],
    events: {
      steady: { label: 'Settles in steadily', text: 'Nothing dramatic. Things simply get better.' },
      flagship: { label: 'A door opens that changes everything', text: 'One opportunity changes the trajectory.' },
      viral: { label: 'Sudden visibility', text: 'What you are doing gets noticed far beyond your circle.' },
      intro: { label: 'Someone vouches for you', text: 'A person opens a door you could not open alone.' },
      platform: { label: 'The gatekeeper changes their mind', text: 'The yes you depended on wobbles.' },
      compliance: { label: 'The rules change', text: 'New rules redraw what is allowed.' },
      pivot: { label: 'An unexpected new direction', text: 'You take what still works and point it somewhere new.' },
      capitalDry: { label: 'Money gets tight', text: 'Costs rise and support shrinks.' },
      easyMoney: { label: 'Resources suddenly flow', text: 'Money and help are easier to come by.' },
      keyLoss: { label: 'Someone important steps away', text: 'A key relationship changes or ends.' },
      moonWin: { label: 'The leap pays off', text: 'The bold choice lands.' },
      moonLoss: { label: 'The leap backfires', text: 'The bold choice does not land, and it costs you.' },
      compound: { label: 'Roots take hold', text: 'Small, consistent gains add up.' },
    },
    notes: { 'Lock-in bites back': 'Hard to undo, so changing course hurts', 'Gatekeeper squeeze': 'The gatekeeper squeezes', 'Fracture: the sprint catches up': 'Fracture: too much, too fast', 'Runway runs out: forced compromise': 'The buffer runs out: forced compromise' },
    traps: { 'trap-sprint': 'Too much, too fast', 'trap-gate': 'Gatekeeper squeeze', 'trap-runway': 'Forced compromise' },
  },
  {
    id: 'relationship',
    name: 'Relationship or family',
    blurb: 'Moving in, marriage, children, caring for someone, or ending a chapter.',
    metric: 'Shared momentum',
    groups: [
      { id: 'you', title: 'You', subtitle: 'What you bring', vars: [
        { key: 'runway', label: 'Financial Cushion', lo: 'None', hi: 'Plenty', def: 40, drives: [['runway', 1]],
          help: 'Money and time to absorb the unexpected.' },
        { key: 'energy', label: 'Energy & Health', lo: 'Depleted', hi: 'Abundant', def: 60, drives: [['energy', 1]],
          help: 'How much you have to give right now.' },
        { key: 'risk', label: 'Willingness to Take a Leap', lo: 'Cautious', hi: 'All in', def: 50, drives: [['risk', 1]],
          help: 'How big a change you are willing to make.' },
        { key: 'social', label: 'Friends & Family Support', lo: 'Thin', hi: 'Strong', def: 50, drives: [['social', 1]],
          help: 'People around you who help carry the load.' },
      ] },
      { id: 'bond', title: 'The Relationship', subtitle: 'Its foundations', vars: [
        { key: 'trust', label: 'Trust & Communication', lo: 'Fragile', hi: 'Rock solid', def: 60, drives: [['leverage', 1], ['social', 0.3]],
          help: 'Good communication multiplies everything else.' },
        { key: 'commitment', label: 'Shared Commitment', lo: 'Loose', hi: 'Deeply committed', def: 55, drives: [['lockin', 1]],
          help: 'Commitment compounds quietly, and makes leaving costly.' },
        { key: 'alignment', label: 'Shared Vision', lo: 'Different paths', hi: 'Same direction', def: 55, drives: [['specialism', 0.8]],
          help: 'Pulling the same way makes detours less likely.' },
        { key: 'speed', label: 'Pace of Change', lo: 'Gradual', hi: 'All at once', def: 45, drives: [['speed', 1]],
          help: 'How quickly the big changes happen.' },
      ] },
      { id: 'world', title: 'The World Around It', subtitle: 'What you do not control', vars: [
        { key: 'pressure', label: 'Outside Pressure', lo: 'Calm', hi: 'Heavy', def: 45, drives: [['macro', -1], ['energy', -0.3]],
          help: 'Work, money, family obligations and health pressing in from outside.' },
        { key: 'serendipity', label: 'Surprises & Luck', lo: 'Rare', hi: 'Frequent', def: 40, drives: [['serendipity', 1]],
          help: 'How often windfalls and shocks arrive out of nowhere.' },
      ] },
    ],
    events: {
      steady: { label: 'Settles into a good rhythm', text: 'Nothing dramatic. Life together simply gets better.' },
      flagship: { label: 'A milestone that changes everything', text: 'A move, a home, a new arrival: the trajectory shifts.' },
      viral: { label: 'A joyful windfall', text: 'Something good arrives out of nowhere.' },
      intro: { label: 'Someone steps in to help', text: 'Family or a friend opens a door or lightens the load.' },
      pivot: { label: 'You reinvent how you live together', text: 'You keep what works and change the shape of the rest.' },
      capitalDry: { label: 'Money gets tight', text: 'Costs rise and the cushion shrinks.' },
      easyMoney: { label: 'A financial tailwind', text: 'Money is easier for a while.' },
      keyLoss: { label: 'Someone important steps away', text: 'A key relationship changes or ends.' },
      moonWin: { label: 'The leap pays off', text: 'The big change brings you closer.' },
      moonLoss: { label: 'The leap strains everything', text: 'The big change costs more than expected.' },
      compound: { label: 'Trust quietly compounds', text: 'Small kindnesses add up.' },
      commitment: { label: 'A new commitment redraws the map', text: 'A promise, a move or a new person changes what matters.' },
    },
    notes: { 'Lock-in bites back': 'So committed that changing course hurts', 'Fracture: the sprint catches up': 'Fracture: too much, too fast', 'Runway runs out: forced compromise': 'The cushion runs out: forced compromise', 'The lone-wolf ceiling': 'Leaping without support' },
    traps: { 'trap-sprint': 'Too much, too fast', 'trap-lone': 'Leaping without support', 'trap-runway': 'Forced compromise' },
  },
  {
    id: 'health',
    name: 'Health & wellbeing',
    blurb: 'A new training plan, recovery, a lifestyle change or a treatment path.',
    metric: 'Health gains',
    groups: [
      { id: 'you', title: 'You', subtitle: 'Where you start', vars: [
        { key: 'energy', label: 'Starting Energy', lo: 'Depleted', hi: 'Abundant', def: 55, drives: [['energy', 1]],
          help: 'How much capacity you have today.' },
        { key: 'runway', label: 'Time & Money to Invest', lo: 'None', hi: 'Plenty', def: 40, drives: [['runway', 1]],
          help: 'What you can put into this before something gives.' },
        { key: 'risk', label: 'How Hard You Push', lo: 'Gentle', hi: 'Aggressive', def: 45, drives: [['risk', 1]],
          help: 'Aggressive plans can leap ahead, or set you back.' },
        { key: 'social', label: 'Support Around You', lo: 'Alone', hi: 'Surrounded', def: 50, drives: [['social', 1]],
          help: 'Partners, friends, coaches and community.' },
      ] },
      { id: 'plan', title: 'The Plan', subtitle: 'How you go about it', vars: [
        { key: 'habit', label: 'Consistency & Habits', lo: 'Stop-start', hi: 'Locked-in routine', def: 50, drives: [['lockin', 1]],
          help: 'Routines compound quietly, and are hard to change once set.' },
        { key: 'speed', label: 'Pace of Change', lo: 'Gradual', hi: 'Overnight', def: 45, drives: [['speed', 1]],
          help: 'Fast change on low energy is how people break.' },
        { key: 'expert', label: 'Expert Help & Tools', lo: 'None', hi: 'Excellent', def: 40, drives: [['leverage', 1]],
          help: 'Doctors, coaches, programmes and trackers that multiply your effort.' },
        { key: 'focus', label: 'Focus of the Plan', lo: 'Broad', hi: 'One clear target', def: 50, drives: [['specialism', 0.8]],
          help: 'A single target versus many small changes at once.' },
        { key: 'access', label: 'Depends on Access or Approval', lo: 'Fully mine', hi: 'Gatekept', def: 25, drives: [['platform', 1]],
          help: 'A treatment, an appointment or a waiting list.' },
      ] },
      { id: 'world', title: 'Life Around It', subtitle: 'What you do not control', vars: [
        { key: 'load', label: 'Life Load', lo: 'Light', hi: 'Heavy', def: 50, drives: [['macro', -1], ['energy', -0.3]],
          help: 'Work, care duties and stress competing for the same energy.' },
        { key: 'serendipity', label: 'Surprises & Luck', lo: 'Rare', hi: 'Frequent', def: 40, drives: [['serendipity', 1]],
          help: 'Illness, injury, or a lucky break.' },
      ] },
    ],
    events: {
      steady: { label: 'Steady improvement', text: 'Nothing dramatic. You simply get a little better.' },
      flagship: { label: 'Finds the coach or treatment that fits', text: 'One relationship changes the trajectory.' },
      viral: { label: 'A sudden breakthrough', text: 'Something clicks and progress jumps.' },
      intro: { label: 'Someone opens a door to better care', text: 'A recommendation gets you to the right person.' },
      platform: { label: 'Access is cut or delayed', text: 'The appointment, treatment or place falls through.' },
      compliance: { label: 'Guidance or coverage changes', text: 'New rules change what is available.' },
      pivot: { label: 'Switches to a different approach', text: 'What you tried is not working, so you change tack.' },
      capitalDry: { label: 'Money or time gets tight', text: 'Something else needs the resources.' },
      easyMoney: { label: 'Extra time and money free up', text: 'A window opens to invest more.' },
      health: { label: 'Injury or illness forces a pause', text: 'Your body sends the message your plan ignored.' },
      keyLoss: { label: 'A key supporter steps away', text: 'A partner, coach or friend is no longer there.' },
      moonWin: { label: 'The bold plan pays off', text: 'The ambitious goal lands.' },
      moonLoss: { label: 'The bold plan backfires', text: 'Pushing hard causes a setback.' },
      compound: { label: 'Habits quietly compound', text: 'Small, daily wins add up.' },
      recalibrate: { label: 'Steps back to recover', text: 'You trade a little momentum for a lot of recovery.' },
      commitment: { label: 'Life redraws the priorities', text: 'Family, work or a move changes what matters.' },
    },
    notes: { 'Lock-in bites back': 'The routine became a rut', 'Fracture: the sprint catches up': 'Overreach: the body catches up', 'Gatekeeper squeeze': 'Stuck waiting for access', 'Runway runs out: forced compromise': 'Out of time and money: forced compromise' },
    traps: { 'trap-sprint': 'Overreach', 'trap-gate': 'Stuck waiting for access', 'trap-runway': 'Forced compromise' },
  },
  {
    id: 'study',
    name: 'Study & learning',
    blurb: 'A degree, a bootcamp, a qualification, or teaching yourself a new field.',
    metric: 'Career value',
    groups: [
      { id: 'you', title: 'You', subtitle: 'What you bring', vars: [
        { key: 'runway', label: 'Funding & Time', lo: 'Stretched', hi: 'Fully funded', def: 45, drives: [['runway', 1]],
          help: 'How long you can study before money or time forces a choice.' },
        { key: 'energy', label: 'Energy & Focus', lo: 'Depleted', hi: 'Abundant', def: 60, drives: [['energy', 1]],
          help: 'Hours of real focus you can give it.' },
        { key: 'risk', label: 'Ambition', lo: 'Safe path', hi: 'Moonshot', def: 50, drives: [['risk', 1]],
          help: 'A safe, known path or a long-shot goal.' },
        { key: 'social', label: 'Mentors & Peers', lo: 'On my own', hi: 'Great cohort', def: 50, drives: [['social', 1]],
          help: 'People who teach you, push you and open doors.' },
      ] },
      { id: 'path', title: 'The Path', subtitle: 'How you learn', vars: [
        { key: 'specialism', label: 'Depth vs Breadth', lo: 'Broad', hi: 'Deep specialist', def: 55, drives: [['specialism', 1]],
          help: 'Deep expertise pays more, until the field shifts under it.' },
        { key: 'speed', label: 'Study Pace', lo: 'Part-time', hi: 'Intensive', def: 55, drives: [['speed', 1]],
          help: 'Fast pace moves you further, and burns more energy.' },
        { key: 'leverage', label: 'AI Tools & Resources', lo: 'Basic', hi: 'Cutting edge', def: 45, drives: [['leverage', 1]],
          help: 'Tools and resources that multiply how fast you learn.' },
        { key: 'commitment', label: 'Locked-in Commitment', lo: 'Easy to switch', hi: 'Fully committed', def: 50, drives: [['lockin', 1]],
          help: 'Fees, contracts and sunk costs that keep you on the path.' },
        { key: 'admission', label: 'Depends on Admission or Approval', lo: 'Open', hi: 'Gatekept', def: 35, drives: [['platform', 1]],
          help: 'Places, exams, accreditation or visas you need.' },
      ] },
      { id: 'world', title: 'The Field', subtitle: 'What you do not control', vars: [
        { key: 'timing', label: 'Field Timing', kind: 'choice', def: 'inflection', lever: 'timing',
          options: [['early', 'Emerging', 'early'], ['inflection', 'Booming', 'inflection'], ['mature', 'Crowded', 'mature']],
          help: 'An emerging field, a booming one, or a crowded one.' },
        { key: 'techShock', label: 'How Fast the Field Is Changing', lo: 'Stable', hi: 'Upended', def: 55, drives: [['techShock', 1]],
          help: 'Whether new tools could make what you learn obsolete, or turbo-charge it.' },
        { key: 'macro', label: 'Job Market at the End', lo: 'Hiring freeze', hi: 'Hiring boom', def: 50, drives: [['macro', 1]],
          help: 'Whether employers are hiring when you finish.' },
        { key: 'serendipity', label: 'Surprises & Luck', lo: 'Rare', hi: 'Frequent', def: 40, drives: [['serendipity', 1]],
          help: 'How often windfalls and shocks arrive out of nowhere.' },
      ] },
    ],
    events: {
      steady: { label: 'Steady progress', text: 'Nothing dramatic. You simply learn.' },
      flagship: { label: 'Lands a great placement or role', text: 'One opportunity changes the trajectory.' },
      viral: { label: 'Your project gets noticed', text: 'Something you made spreads beyond your class.' },
      intro: { label: 'A mentor opens a door', text: 'Someone vouches for you in a room you could not enter alone.' },
      platform: { label: 'Admission or approval falls through', text: 'The gate you depended on closes.' },
      compliance: { label: 'Accreditation rules change', text: 'New rules redraw what counts.' },
      aiBoost: { label: 'A new AI tool 10x-es your learning', text: 'What took a week now takes an afternoon.' },
      obsolete: { label: 'Your subject is commoditised', text: 'A shift makes what you learned cheap.' },
      pivot: { label: 'Switches to a different field', text: 'You take what still works and point it somewhere new.' },
      capitalDry: { label: 'Funding dries up', text: 'Grants and budgets freeze.' },
      easyMoney: { label: 'Funding opens up', text: 'Scholarships and sponsors are plentiful.' },
      keyLoss: { label: 'A mentor moves on', text: 'Someone who opened doors is no longer there.' },
      moonWin: { label: 'The long shot pays off', text: 'The ambitious goal lands.' },
      moonLoss: { label: 'The long shot misses', text: 'The ambitious goal does not land, and it costs you.' },
      compound: { label: 'Knowledge quietly compounds', text: 'Each thing you learn makes the next easier.' },
      inflection: { label: 'Your field takes off', text: 'Suddenly everyone needs what you were early to.' },
      squeeze: { label: 'Too many graduates, too few roles', text: 'The field is crowded and pay drops.' },
    },
    notes: { 'Lock-in bites back': 'Sunk costs make switching hurt', 'Fracture: the sprint catches up': 'Burnout: the pace catches up', 'Gatekeeper squeeze': 'Stuck at the gate' },
    traps: { 'trap-sprint': 'Study burnout', 'trap-gate': 'Stuck at the gate' },
  },
]

// Other: any decision the types above do not fit. It starts from general
// variables (the same shape as a big life decision); switch off what does not
// fit and add your own.
{
  const life = SCENARIO_TYPES.find((t) => t.id === 'life')
  SCENARIO_TYPES.push({
    ...life,
    id: 'other',
    name: 'Other',
    blurb: 'Anything else. It starts from general variables: switch off what does not fit and add your own.',
    groups: life.groups.map((g) => (g.id === 'decision' ? { ...g, title: 'The Situation', subtitle: 'Its shape' } : g)),
  })
}

// What each kind of decision usually cares about (the starting weights, which the
// user can change), and the words for the six endings. Weights: how the main
// measure grows, fulfilment, low stress, energy and health, security (runway).
const W = (money, fulfil, calm, energy, security) => ({ money, fulfil, calm, energy, security })
const N = (breakout, steady, freedom, pivot, stall, collapse) => ({ breakout, steady, freedom, pivot, stall, collapse })
const TYPE_VALUES = {
  business: [W(35, 15, 15, 10, 25), null],
  career: [W(30, 25, 20, 10, 15), N('Career Breakout', 'Steady Climb', 'Quiet Freedom', 'New Direction', 'Plateau', 'Burnout')],
  creative: [W(20, 40, 15, 15, 10), N('Breakthrough Work', 'Steady Body of Work', 'Creative Freedom', 'Reinvention', 'Stalled Out', 'Burnout')],
  life: [W(20, 20, 20, 20, 20), N('The Leap Pays Off', 'Steady Progress', 'Quiet Freedom', 'Unexpected Turn', 'Drift', 'Burnout')],
  relationship: [W(5, 40, 30, 15, 10), N('Thriving Together', 'Steady Partnership', 'Calm & Content', 'Reinvented', 'Drifting Apart', 'Breakdown')],
  health: [W(5, 20, 30, 40, 5), N('Peak Shape', 'Steady Gains', 'Feeling Good', 'New Routine', 'Plateau', 'Burnout / Setback')],
  study: [W(25, 30, 15, 10, 20), N('Door-Opening Win', 'Steady Advance', 'Fulfilling Path', 'Change of Course', 'Stalled', 'Burnout / Dropout')],
  other: [W(20, 20, 20, 20, 20), null],
}
for (const t of SCENARIO_TYPES) {
  const [weights, outcomes] = TYPE_VALUES[t.id] ?? TYPE_VALUES.other
  t.weights = weights
  t.outcomes = outcomes ?? {}
}
// The weights in force: the user's own, or the type's starting ones.
const NO_WEIGHTS = { money: 0, fulfil: 0, calm: 0, energy: 0, security: 0, trust: 0, control: 0, standing: 0 }
export const weightsFor = (scenario, type) => ({ ...NO_WEIGHTS, ...type.weights, ...(scenario?.weights ?? {}) })

// Guess the kind of decision from how the user describes it.
const TYPE_WORDS = [
  ['career', /\b(career|job|role|employer|freelanc|promot|resign|quit|hired|hiring|consult|lanes?)\w*/gi],
  ['business', /\b(start-?up|business|company|product|launch|founder|saas|customers?|revenue)\w*/gi],
  ['creative', /\b(art|artist|writing|novel|book|music|album|content|youtube|podcast|research|creator)\w*/gi],
  ['relationship', /\b(marri|partner|wedding|divorce|baby|child|kids|family|move in|caring)\w*/gi],
  ['health', /\b(health|fitness|training|marathon|weight|recovery|therapy|treatment|diet|sleep)\w*/gi],
  ['study', /\b(degree|study|studying|course|bootcamp|masters?|phd|mba|qualification|exam)\w*/gi],
  ['life', /\b(move to|moving to|relocat|emigrat|sabbatical|gap year|retire)\w*/gi],
]
export function suggestType(text = '') {
  let best = null
  let most = 0
  for (const [id, re] of TYPE_WORDS) {
    const n = (text.match(re) ?? []).length
    if (n > most) {
      most = n
      best = id
    }
  }
  return best
}

// ---------- levers ----------
// The engine works on these. When nothing in a scenario drives a lever it
// sits at its "off" value, and events that need it cannot happen.
export const LEVERS = {
  runway: 50, energy: 50, risk: 50, specialism: 50, leverage: 40, social: 50,
  edge: 50, pricing: 'none', lockin: 30, speed: 50,
  timing: 'none', competitor: 'none', platform: 0, moat: 0, moatType: 'none',
  macro: 50, techShock: 0, serendipity: 40,
}

// What your own variables can do, in plain words.
export const EFFECTS = [
  ['cushion', 'Gives me a cushion (money or time)', [['runway', 1]]],
  ['energy', 'Gives me energy', [['energy', 1]]],
  ['drain', 'Drains my energy', [['energy', -1]]],
  ['stakes', 'Raises the stakes', [['risk', 1]]],
  ['people', 'Puts people on my side', [['social', 1]]],
  ['pace', 'Speeds things up', [['speed', 1]]],
  ['ties', 'Ties me down', [['lockin', 1]]],
  ['gate', 'Depends on someone else’s yes', [['platform', 1]]],
  ['advantage', 'Gives me an advantage others lack', [['moat', 1]]],
  ['depth', 'Deepens my expertise', [['specialism', 1]]],
  ['tools', 'Multiplies my effort (tools, help)', [['leverage', 1]]],
  ['climate', 'Makes outside conditions better', [['macro', 1]]],
  ['headwind', 'Makes outside conditions worse', [['macro', -1]]],
  ['luck', 'Brings luck and surprises', [['serendipity', 1]]],
  ['shake', 'Shakes up the field', [['techShock', 1]]],
]
const EFFECT_DRIVES = Object.fromEntries(EFFECTS.map(([id, , d]) => [id, d]))

export const defaultScenario = () => ({ type: 'business', name: '', custom: { vars: {}, events: {} }, off: {}, extra: [], directions: [], adversity: [], count: 1000 })

// Adversarial events: recent things causing delays, blockers or risks.
export const MAX_ADVERSITY = 6
export const ADVERSITY_MONTHS = [1, 3, 6, 12, 24]
export const newAdversity = (label = '') => ({ id: `a${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, label, kind: 'delay', sev: 50, months: 6 })
// The engine's form: severity 0..1, and how long it lasts in years.
export const adversityLevers = (list = []) =>
  list.filter((a) => a.label.trim()).map((a) => ({ label: a.label.trim(), kind: a.kind, sev: (a.sev ?? 50) / 100, until: (a.months ?? 6) / 12 }))

// ---------- directions the user is weighing ----------
// Each direction is a first branch of the tree. Its traits shift the levers
// for everything that grows under it; its lean sets how thick that branch is.
export const DIRECTION_TRAITS = [
  ['fit', 'Fit with you', 'Draining', 'Energising', [['energy', 0.8], ['social', 0.2]]],
  ['headstart', 'Head start from your experience', 'Starting fresh', 'Big head start', [['specialism', 0.7], ['social', 0.5], ['edge', 0.3], ['runway', 0.3]]],
  ['upside', 'Upside vs safety', 'Safe and steady', 'Big swings', [['risk', 0.9], ['leverage', 0.5], ['serendipity', 0.3], ['runway', -0.3]]],
]
export const DIR_COLORS = ['#ff8fc8', '#a3e635', '#ffa45c', '#7dd3fc', '#c4b5fd']
export const MAX_DIRECTIONS = 5
export const newDirection = (label = '') => ({ id: `d${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, label, lean: 50, traits: {} })

export function directionLevers(base, traits = {}) {
  const off = new Set(base.__off ?? [])
  const out = { ...base }
  for (const [key, , , , drives] of DIRECTION_TRAITS) {
    const x = traits[key] ?? 50
    for (const [lever, w] of drives) {
      if (off.has(lever) || typeof out[lever] !== 'number') continue
      out[lever] = Math.max(0, Math.min(100, out[lever] + w * (x - 50)))
    }
  }
  return out
}

// Pull the options out of a description like "My direction is A, B or C".
export function suggestDirections(text) {
  if (!text) return []
  let t = text
  const m = t.match(/(?:directions?|options?|paths?|choices?)\s+(?:is|are|would be)\s*:?\s*(.+)/i) ?? t.match(/(?:considering|deciding between|choosing between|torn between|between|either)\s*:?\s*(.+)/i)
  if (m) t = m[1]
  else if (t.includes(':')) t = t.slice(t.lastIndexOf(':') + 1)
  else return []
  t = t.split(/[.?!](?:\s|$)/)[0]
  return t
    .split(/,|;|\/|\s+or\s+/i)
    .map((x) => x.trim().replace(/^(?:and|either|maybe|perhaps)\s+/i, '').replace(/\s+(?:full[- ]?time|part[- ]?time)$/i, '').trim())
    .filter((x) => x.length > 2 && x.split(/\s+/).length <= 7)
    .map((x) => x[0].toUpperCase() + x.slice(1))
    .slice(0, MAX_DIRECTIONS)
}

// Business-style variables drive the lever with their own name.
const withDrives = (v) =>
  v.drives || v.lever ? v : v.kind === 'choice' ? { ...v, lever: v.key, options: v.options.map(([k, txt]) => [k, txt, k]) } : { ...v, drives: [[v.key, 1]] }

// All the words and variables for one scenario: its type's set, then the
// user's own wording, switches and extra variables on top.
// A composite scenario: the blend of scenario families the server put together for it.
// It plays the part of a type, with its own variables, endings, measures and risks.
export function compositeType(c) {
  return {
    id: 'composite',
    name: c.families.map((f) => f.name).join(' · '),
    blurb: '',
    metric: c.metric ?? 'Value',
    groups: c.groups,
    events: c.events ?? {},
    weights: c.weights,
    outcomes: Object.fromEntries(Object.entries(c.outcomes ?? {}).map(([k, o]) => [k, o.name])),
    reflections: Object.fromEntries(Object.entries(c.outcomes ?? {}).map(([k, o]) => [k, o.text])),
    criteria: c.criteria ?? {},
    lens: c.lens,
    boost: c.boost ?? {},
    fixed: c.fixed ?? {},
    risks: c.risks ?? [],
    families: c.families,
    notes: {},
    traps: {},
  }
}

export function resolveWords(scenario, baseEvents) {
  const type = scenario?.composite?.groups ? compositeType(scenario.composite) : SCENARIO_TYPES.find((t) => t.id === scenario?.type) ?? SCENARIO_TYPES[0]
  const custom = scenario?.custom ?? {}
  const off = scenario?.off ?? {}
  const fit = (v) => {
    const base = withDrives(v)
    const out = { ...base, ...(type.vars?.[v.key] ?? {}), ...(custom.vars?.[v.key] ?? {}), on: !off[v.key] }
    if (out.kind === 'choice') out.options = out.options.map(([k, txt, lv]) => [k, txt, lv ?? k])
    return out
  }
  // Types that share the four core groups give them their own names.
  const base =
    type.groups ??
    GROUPS.map((g) => ({ ...g, title: type.titles?.[g.id]?.[0] ?? g.title, subtitle: type.titles?.[g.id]?.[1] ?? type.subtitles?.[g.id] ?? g.subtitle }))
  const groups = base.map((g) => ({ ...g, vars: g.vars.map(fit) }))
  const extra = (scenario?.extra ?? []).map((x) => ({
    key: x.key, label: x.label || 'My variable', lo: x.lo || 'Low', hi: x.hi || 'High', def: 50, custom: true,
    effect: x.effect, drives: EFFECT_DRIVES[x.effect] ?? [], on: !off[x.key], help: 'A variable you added.',
  }))
  groups.push({ id: 'mine', title: 'Your Own Variables', subtitle: 'Anything else that matters', vars: extra, custom: true })
  const events = {}
  for (const e of baseEvents) {
    const w = { label: e.label, text: e.text, ...(type.events[e.id] ?? {}) }
    if (custom.events?.[e.id]) w.label = custom.events[e.id]
    if (custom.eventText?.[e.id]) w.text = custom.eventText[e.id]
    events[e.id] = w
  }
  // Events that can't happen in this scenario.
  const offEvents = (scenario?.offEvents ?? []).filter((id) => events[id])
  const vars = groups.flatMap((g) => g.vars)
  return { type, groups, vars, events, offEvents, notes: type.notes ?? {}, traps: type.traps ?? {}, metric: type.metric ?? 'Wealth' }
}

// Every variable's value, falling back to its default.
export function valuesFor(words, values) {
  const out = { ...values }
  for (const v of words.vars) if (out[v.key] == null) out[v.key] = v.def
  return out
}

// Scenario values -> the engine's levers. Each lever starts at the middle and
// every active variable that drives it pushes it up or down.
export function toLevers(words, values) {
  const out = { ...LEVERS }
  const driven = new Set()
  const sum = {}
  for (const v of words.vars) {
    if (!v.on) continue
    const x = values?.[v.key] ?? v.def
    if (v.kind === 'choice') {
      const opt = v.options.find(([k]) => k === x) ?? v.options[0]
      out[v.lever] = opt[2]
      driven.add(v.lever)
      continue
    }
    for (const [lever, w] of v.drives ?? []) {
      sum[lever] = (sum[lever] ?? 0) + w * (x - 50)
      driven.add(lever)
    }
  }
  for (const [lever, s] of Object.entries(sum)) out[lever] = Math.max(0, Math.min(100, 50 + s))
  // A composite scenario: levers its families set outright, its lenses and its risk patterns.
  const t = words.type ?? {}
  for (const [lever, x] of Object.entries(t.fixed ?? {})) {
    if (driven.has(lever) || !(lever in LEVERS)) continue
    out[lever] = x
    driven.add(lever)
  }
  if (t.lens?.length) out.__lens = t.lens
  if (t.boost && Object.keys(t.boost).length) out.__boost = t.boost
  out.__off = Object.keys(LEVERS).filter((k) => !driven.has(k))
  if (words.offEvents?.length) out.__noEvents = words.offEvents
  return out
}
