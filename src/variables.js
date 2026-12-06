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
