import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ForceGraph3D from 'react-force-graph-3d'
import SpriteText from 'three-spritetext'
import * as THREE from 'three'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { boxChanged, boxOf, buildCompare, buildPossibilities, routeView, separate } from './layoutEngine.js'
import {
  ARCHETYPES,
  ARCHETYPE_ORDER,
  CLASS_ORDER,
  NODE_CLASSES,
  EVENTS,
  HORIZON,
  clampHorizon,
  ADVERSITY_KINDS,
  MILESTONE_KINDS,
  bottleneckEffects,
  trajectories,
  horizonLabel,
  timeLabel,
  causalWeb,
  REALITY_COUNTS,
  COUNT_RANGE,
  SLOW_COUNT,
  clampCount,
  grow,
  outcomes,
  pathTo,
  simulate,
  subtreeIds,
  setOutcomeNames,
  pruneTree,
  sensitivity,
  CRITERIA,
  GOOD_SCORE,
  lensShape,
} from './engine.js'
import AccountPanel from './AccountPanel.jsx'
import { EnvHeader, EnvSide, EnvTabs } from './EnvPage.jsx'
import { signOutAndClear } from './auth.js'
import { accountsAvailable, createEnvironment, deleteEnvironment, getEnvironment, listEnvironments, updateEnvironment, cleanName } from './cloud.js'
import { readStory, cleanReading, storyKey, STORY_MAX } from './reader.js'
import { hasAiConsent, setAiConsent } from './consent.js'
import { HERE, isNative, site } from './native.js'
import {
  DIRECTION_TRAITS,
  DIR_COLORS,
  ADVERSITY_MONTHS,
  MAX_ADVERSITY,
  adversityLevers,
  newAdversity,
  EFFECTS,
  MAX_DIRECTIONS,
  SCENARIO_TYPES,
  defaultScenario,
  defaultVars,
  directionLevers,
  weightsFor,
  newDirection,
  resolveWords,
  suggestDirections,
  suggestType,
  toLevers,
  valuesFor,
} from './variables.js'
import {
  BG,
  WEB_COLORS,
  X,
  Y,
  Z_MODES,
  buildTreeView,
  coneObject,
  directionLanes,
  LANE_GAP,
  LANE_IN,
  coneStats,
  dim,
  webNeighbourhood,
  webNodeColor,
} from './views.js'
import { buildGalaxy, buildLanes, buildRadial, buildRiver } from './layouts.js'
import { buildBraid, buildCoral, buildHourglass } from './shapes.js'
import { buildFractal, buildHex, buildHoneycomb } from './patterns.js'
import { STORY_TEXT, buildStorylines } from './storylines.js'
import { buildTerrain } from './terrain.js'
import { QUESTIONS, VIEW_QUESTION, answer } from './insights.js'
import { resolveGoal } from './plan.js'
import { emptyPlan, findItem, loadSavedItems, withKeys, makeItem, settingsKey, settingsOf, storeSavedItems } from './saved.js'
import SavedPanel from './SavedPanel.jsx'
import PlanCanvas from './PlanCanvas.jsx'
import Workspace, { Checklist } from './Workspace.jsx'
import { makeChecklist, progress, PLAN_TYPES, plansOf } from './checklist.js'

const STORAGE_KEY = '1000-realities:v1'
const LAYOUT_KEY = '1000-realities:layout:v1'
// Panel widths: defaults and the range each edge can be dragged across.
const LEFT = { def: 300, min: 220, max: 560 }
const RIGHT = { def: 330, min: 260, max: 620 }
const MIN_MAP = 320
// How much bigger the panels and text are drawn: 1 up to a 1440 × 900 window, then growing
// with the screen, up to twice the size.
const uiScale = (w, h) => Math.round(Math.max(1, Math.min(2, w / 1440, h / 900)) * 20) / 20
// Phones: the panels become sheets that slide up over the map, one at a time,
// and the map draws at most PHONE_MAX_COUNT realities to stay smooth.
// How a 1% better start has grown or shrunk by the end.
const edgeWord = (a) => `${a >= 1.6 ? 'snowballs' : a <= 0.8 ? 'washes out' : 'holds'} ×${a.toFixed(1)}`

// Frame the map inside the part of a phone screen the buttons and answer card leave clear.
function fitClear(fg, view, known) {
  const box = known ?? fg.getGraphBbox()
  if (!box) return
  const stage = fg.renderer().domElement.getBoundingClientRect()
  let top = stage.top
  document.querySelectorAll('.stage .topbar, .stage .isolate-bar').forEach((e) => { top = Math.max(top, e.getBoundingClientRect().bottom) })
  const under = document.querySelector('.stage .answer-card')?.getBoundingClientRect().top ?? stage.bottom - 50
  const clear = Math.max(160, under - top - 16)
  const dir = new THREE.Vector3(view.x, view.y, view.z).normalize()
  const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize()
  const up = dir.clone().cross(right)
  const mid = new THREE.Vector3(...['x', 'y', 'z'].map((k) => (box[k][0] + box[k][1]) / 2))
  const half = ['x', 'y', 'z'].map((k) => (box[k][1] - box[k][0]) / 2)
  const reach = (v) => Math.abs(v.x) * half[0] + Math.abs(v.y) * half[1] + Math.abs(v.z) * half[2]
  const tan = Math.tan((fg.camera().fov * Math.PI) / 360)
  const d = Math.max((reach(up) * stage.height) / (tan * clear), (reach(right) * stage.height) / (tan * stage.width * 0.95)) + reach(dir) * 0.5
  // Slide the view so the map's middle sits in the middle of the clear part.
  const off = ((top + under) / 2 - (stage.top + stage.height / 2)) * ((2 * d * tan) / stage.height)
  const t = mid.addScaledVector(up, off)
  fg.cameraPosition(t.clone().addScaledVector(dir, d), t, 700)
}

const PHONE_W = 720
const PHONE_MAX_COUNT = 1000

function loadLayout() {
  try {
    const l = JSON.parse(localStorage.getItem(LAYOUT_KEY))
    if (l) return { leftW: l.leftW ?? LEFT.def, rightW: l.rightW ?? RIGHT.def, showLeft: l.showLeft ?? true, showRight: l.showRight ?? true }
  } catch {
    /* defaults */
  }
  return { leftW: LEFT.def, rightW: RIGHT.def, showLeft: true, showRight: true }
}

const VIEWS = [
  ['possibilities', 'Possibilities', 'Every ending on a sphere: likely, steady ones near the core, long shots and wild swings on the outer shell', '3D maps'],
  ['compare', 'Compare', 'Your directions at opposite poles; each kind of ending sits nearest the one that makes it likelier', '3D maps'],
  ['strands', 'Strands', 'Similar realities bundled into one strand per archetype per step', '3D maps'],
  ['all', 'Every reality', 'All realities, faded by how unlikely they are', '3D maps'],
  ['cone', 'Cone', 'Cone of plausibility: best, most likely and worst cases over time', '3D maps'],
  ['mindmap', 'Mind map', 'Your futures clustered into a handful of storylines, with the odds on every branch', '3D maps'],
  ['terrain', 'Terrain', 'Your score as a landscape over the pressure each reality faced: plateaus you cope with, cliffs where it drops', '3D maps'],
  ['radial', 'Radial tree', 'Now at the centre, futures branching outward, rings for time', '3D maps'],
  ['galaxy', 'Galaxy of outcomes', 'Endings grouped into constellations by outcome', '3D maps'],
  ['hexagon', 'Hexagon eye', 'A compound eye: similar endings packed into hex facets, six directions pulling against each other', '3D maps'],
  ['fractal', 'Fractal', 'One branching rule repeated at every scale; tipping points marked where the odds split hardest', '3D maps'],
  ['coral', 'Coral reef', 'Bundled where little changes, fracturing at hinge moments, dead-ending at collapse', '3D maps'],
  ['hourglass', 'Hourglass', 'Root drivers funnel into Now at the waist; futures flare out below by variance and theme', '3D maps'],
  ['honeycomb', 'Honeycomb', 'The calm view: every reality one cell, packed with no gaps; each outcome a wedge, likeliest at the centre', 'Diagrams'],
  ['braid', 'Braided river', 'Fine-grained runs: strands split apart and merge back into channels', 'Diagrams'],
  ['river', 'Flow river', 'How realities flow between outcomes over time', 'Diagrams'],
  ['lanes', 'Timeline lanes', 'One lane per outcome, with the events and traps that lead there', 'Diagrams'],
  ['web', 'Causal web', 'What drives what: variables, events, traps and outcomes', 'Diagrams'],
]
const VIEW_KEYS = VIEWS.map(([k]) => k)
// Labels that sit in the glowing scene: scale a colour down until its brightness is just
// under the bloom threshold, so every hue reads crisply instead of smearing (yellow and
// white would otherwise blow out while blue stays sharp).
const glowCache = new Map()
function underGlow(hex, target = 0.33) {
  const k = hex + target
  if (!glowCache.has(k)) {
    const c = new THREE.Color(hex)
    const lum = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b
    if (lum > target) c.multiplyScalar(target / lum)
    glowCache.set(k, `#${c.getHexString()}`)
  }
  return glowCache.get(k)
}
// Each variable section has its own colour for its switches, sliders and choices.
// Scenario types name their sections differently, so each name maps to the section it plays.
const EMERALD = '#22c55e', LIME = '#84d94c', AZURE = '#3b82f6', SKY = '#5aa9ff', SAGE = '#5fbf8f'
const GROUP_COLORS = {
  personal: EMERALD, you: EMERALD,
  engine: LIME, decision: LIME, bond: LIME, plan: LIME, path: LIME,
  arena: AZURE,
  chaos: SKY, world: SKY,
  mine: SAGE,
}
const AXES_VIEWS = ['strands', 'all', 'cone']
const DEPTH_VIEWS = ['strands', 'all', 'cone', 'radial']
const LAYOUTS = {
  radial: buildRadial, river: buildRiver, galaxy: buildGalaxy, lanes: buildLanes,
  possibilities: buildPossibilities, compare: buildCompare,
  hexagon: buildHex, honeycomb: buildHoneycomb, mindmap: buildStorylines, terrain: buildTerrain, fractal: buildFractal, coral: buildCoral, braid: buildBraid, hourglass: buildHourglass,
}
// Views drawn from fine-grained runs rather than the tree, and how many runs each uses.
const RUN_VIEWS = { braid: 700 }
// Views whose dots float freely in space: no two may overlap. The diagrams (honeycomb,
// river, lanes, braid) and the hex eye pack their shapes exactly, so they are left alone.
const COLLIDE_VIEWS = ['possibilities', 'compare', 'galaxy', 'radial', 'fractal', 'coral']
const ANIM_MS = 450

const pct = (p) => (p >= 0.1 ? `${(p * 100).toFixed(0)}%` : p >= 0.001 ? `${(p * 100).toFixed(1)}%` : `${(p * 100).toFixed(2)}%`)
const oneIn = (p) => (p > 0.5 ? 'more likely than not' : `about 1 in ${Math.round(1 / p).toLocaleString()}`)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const ENV_KEY = '1000-realities:env:v1'
// Names an environment gets before it has a scenario of its own.
const GENERIC_ENV = ['New environment', 'My first environment', 'My environment', 'Untitled environment']
const SMALL_WORDS = new Set('the and for with that this our your their from into about over than then them they have has had are was were will would should could can not but its it\'s who what when where which how why next last some more most very just also been being get got make made need want going'.split(' '))
// Whether a scenario name is a different scenario from the one an environment was saved with,
// rather than the same one reworded: most of the old name's words are gone.
function isNewScenario(before, now) {
  const words = (t) => ((t ?? '').toLowerCase().match(/[a-z0-9']+/g) ?? []).filter((w) => w.length > 2 && !SMALL_WORDS.has(w))
  const old = words(before)
  const cur = words(now)
  if (!old.length || !cur.length) return false
  const kept = old.filter((w) => cur.some((c) => c.startsWith(w) || w.startsWith(c))).length
  // Wrongly asking costs a click; wrongly saving over the old scenario loses it.
  return kept / old.length < 0.6
}
function loadEnvRef() {
  try {
    const e = JSON.parse(localStorage.getItem(ENV_KEY))
    return e?.id ? e : null
  } catch {
    return null
  }
}

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (saved?.vars) return { vars: { ...defaultVars(), ...saved.vars }, seed: saved.seed ?? 1, forks: saved.forks ?? {}, zMode: saved.zMode ?? 'fulfil', horizon: saved.horizon != null ? clampHorizon(saved.horizon) : HORIZON.def, view: VIEW_KEYS.includes(saved.view) ? saved.view : 'strands', question: saved.question ?? 'auto', scenario: { ...defaultScenario(), ...saved.scenario } }
  } catch {
    /* start fresh */
  }
  return { vars: defaultVars(), seed: 1, forks: {}, zMode: 'fulfil', horizon: HORIZON.def, view: 'strands', question: 'auto', scenario: defaultScenario() }
}

// If a node vanished (say a what-if was removed), fall back to its nearest surviving ancestor.
function nearest(tree, id) {
  while (id && !tree.nodes[id]) id = id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : null
  return id ?? tree.rootId
}

// user: null without an account, undefined while someone is still signing in.
// onSignIn: opens the sign-up screen over the map; 'save' when they got there by saving.
export default function App({ user, onSignIn }) {
  const initial = useMemo(loadSaved, [])
  const [vars, setVars] = useState(initial.vars)
  const [forks, setForks] = useState(initial.forks)
  const [seed, setSeed] = useState(initial.seed)
  const [zMode, setZMode] = useState(initial.zMode)
  const [horizon, setHorizon] = useState(initial.horizon)
  const [view, setView] = useState(initial.view)
  // The question being asked picks the view (the layout router); the Layout menu can still override it.
  const [question, setQuestion] = useState(initial.question)
  const [webFocus, setWebFocus] = useState(null)
  // What the scenario is about: its name, its type, and the user's own wording.
  const [scenario, setScenario] = useState(initial.scenario)
  const words = useMemo(() => resolveWords(scenario, EVENTS), [scenario])
  // The six endings take this kind of decision's own names, before anything draws them.
  useMemo(() => setOutcomeNames(words.type.outcomes, words.type.reflections), [words.type])
  // What matters to this person: scores every reality, so "ending well" is theirs.
  const weights = useMemo(() => weightsFor(scenario, words.type), [scenario, words.type])
  const metric = words.metric
  const milestones = useMemo(
    () => (scenario.milestones ?? []).filter((m) => m.at > 0 && m.at <= horizon).sort((a, b) => a.at - b.at),
    [scenario.milestones, horizon]
  )
  // What the simulation actually uses: follows the sliders after a brief pause.
  const [committed, setCommitted] = useState({ vars: initial.vars, forks: initial.forks, horizon: initial.horizon })
  const [focusId, setFocusId] = useState('r')
  const [selectedId, setSelectedId] = useState('r')
  const [editingFork, setEditingFork] = useState(null)
  const [showKinds, setShowKinds] = useState(false) // the key to the five kinds of step
  const [sprout, setSprout] = useState({ root: 'r', depth: 0 })
  const initialLayout = useMemo(loadLayout, [])
  // On a phone the map comes first: both sheets start closed.
  const [showVars, setShowVars] = useState(window.innerWidth < PHONE_W ? false : initialLayout.showLeft)
  const [showDetails, setShowDetails] = useState(window.innerWidth < PHONE_W ? false : initialLayout.showRight)
  const [moreOpen, setMoreOpen] = useState(false)
  // The answer card: open on bigger screens, folded to its headline on a phone.
  const [cardOpen, setCardOpen] = useState(window.innerWidth >= PHONE_W)
  const [leftW, setLeftW] = useState(initialLayout.leftW)
  const [rightW, setRightW] = useState(initialLayout.rightW)
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight })
  const phone = size.w < PHONE_W
  // On a big monitor everything around the map grows with the screen, so text and buttons
  // keep a comfortable size; the map itself always uses the real pixels.
  const ui = phone ? 1 : uiScale(size.w, size.h)
  const W = size.w / ui // the screen's width in the panels' own units
  useEffect(() => {
    document.documentElement.style.setProperty('--ui', String(ui))
  }, [ui])
  const drawCount = phone ? Math.min(scenario.count ?? 1000, PHONE_MAX_COUNT) : scenario.count ?? 1000
  const fgRef = useRef()
  const fitOnStop = useRef(true)

  useEffect(() => {
    const id = setTimeout(() => setCommitted({ vars, forks, horizon }), 60)
    return () => clearTimeout(id)
  }, [vars, forks, horizon])

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ vars, forks, seed, zMode, horizon, view, question, scenario })) } catch { /* storage unavailable */ }
  }, [vars, forks, seed, zMode, horizon, view, question, scenario])

  useEffect(() => {
    document.title = scenario.name.trim() ? `${scenario.name.trim()} · 1000 Realities` : '1000 Realities'
  }, [scenario.name])

  useEffect(() => {
    // Opening and closing sheets on a phone shouldn't change the desktop layout.
    if (phone) return
    try { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ leftW, rightW, showLeft: showVars, showRight: showDetails })) } catch { /* storage unavailable */ }
  }, [leftW, rightW, showVars, showDetails, phone])

  // A phone has room for one sheet at a time.
  const openVars = () => {
    setShowVars(true)
    if (phone) setShowDetails(false)
  }
  const openDetails = () => {
    setShowDetails(true)
    if (phone) setShowVars(false)
  }

  // Scrolling zooms toward the pointer, so what's under it stays under it as you zoom in.
  // The camera's own zoom only heads for the middle of the map; pinching on touch screens keeps it.
  useEffect(() => {
    const fg = fgRef.current
    const el = fg?.renderer().domElement
    const host = el?.parentElement
    if (!host) return
    const onWheel = (e) => {
      if (!e.deltaY) return
      e.preventDefault()
      e.stopPropagation() // the camera's own wheel zoom never sees it
      const cam = fg.camera()
      const target = fg.controls().target
      const r = el.getBoundingClientRect()
      const ndc = new THREE.Vector3(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, 0.5)
      const ray = ndc.unproject(cam).sub(cam.position).normalize()
      // Where the pointer meets the plane through the point the camera turns around.
      const facing = target.clone().sub(cam.position).normalize()
      const along = ray.dot(facing)
      if (along < 1e-3) return
      const point = cam.position.clone().addScaledVector(ray, target.clone().sub(cam.position).dot(facing) / along)
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY
      let k = Math.exp(Math.max(-0.5, Math.min(0.5, dy * 0.0015)))
      const dist = cam.position.distanceTo(target)
      k = Math.max(4 / dist, Math.min(40000 / dist, k)) // never through the map, never lost in space
      cam.position.sub(point).multiplyScalar(k).add(point)
      target.sub(point).multiplyScalar(k).add(point)
      cam.lookAt(target)
    }
    host.addEventListener('wheel', onWheel, { capture: true, passive: false })
    return () => host.removeEventListener('wheel', onWheel, { capture: true })
  }, [])

  // Phones: fewer pixels to fill keeps the glow smooth and saves battery. Elsewhere the screen's own sharpness.
  useEffect(() => {
    const fg = fgRef.current
    if (!fg) return
    const dpr = window.devicePixelRatio || 1
    fg.renderer().setPixelRatio(phone ? Math.min(dpr, 1.5) : dpr)
  }, [phone])

  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // The simulation runs on levers; each scenario's own variables drive them.
  const fullTree = useMemo(() => {
    // Adversarial events ride along in every set of levers, so every branch and what-if feels them.
    const adv = adversityLevers(scenario.adversity)
    const lev = (vals) => ({ ...toLevers(words, valuesFor(words, vals)), __adv: adv, __w: weights })
    // A what-if is either slider values (saved before milestone 1) or an intervention: { __fork: 2, vars?, skip?, force?, resources?, constraint? }.
    const forkLevers = Object.fromEntries(Object.entries(committed.forks).map(([id, f]) => [id, f?.__fork ? { ...f, vars: f.vars ? lev(f.vars) : undefined } : lev(f)]))
    const base = lev(committed.vars)
    // The directions the user is weighing: each is a first branch with its own levers.
    const directions = (scenario.directions ?? [])
      .filter((d) => d.label.trim())
      .map((d) => ({ label: d.label.trim(), weight: d.lean ?? 50, levers: directionLevers(base, d.traits) }))
    return grow(base, seed, forkLevers, committed.horizon, words, milestones, { count: drawCount, directions })
  }, [committed, seed, words, milestones, scenario.directions, drawCount, scenario.adversity, weights])

  // Isolating: pick a set of realities in one layout (a storyline, a cliff, an ending)
  // and every layout and card shows only those, until you show all again. Each step
  // narrows the last; regrowing the tree clears it, since the realities are new.
  const [isolate, setIsolate] = useState(null)
  const live = isolate && isolate.base === fullTree ? isolate : null
  const tree = useMemo(() => (live ? pruneTree(fullTree, live.ids) : fullTree), [fullTree, live])
  const focusRef = useRef('r')
  const fullRef = useRef(fullTree)
  fullRef.current = fullTree
  const isolateSet = (ids, label) => {
    if (!ids?.length) return
    const base = fullRef.current
    // Each step keeps the one before it (and where you were in the tree), so Back can undo it.
    const from = focusRef.current
    setIsolate((cur) => {
      const prev = cur && cur.base === base ? cur : null
      return { base, ids, labels: [...(prev ? prev.labels : []), label], prev, prevFocus: from }
    })
    setFocusId('r')
    fitOnStop.current = true
  }
  const showAll = () => {
    setIsolate(null)
    fitOnStop.current = true
  }

  // ---------- saved realities and plans ----------
  // Everything saved keeps the settings that grew it, so it can be found again exactly.
  const [savedItems, setSavedItems] = useState(loadSavedItems)
  useEffect(() => storeSavedItems(savedItems), [savedItems])
  const [showSaved, setShowSaved] = useState(false)

  // ---------- account and saved environments ----------
  // The environment on the map is saved to the account as it changes, with a copy in this browser.
  const [env, setEnv] = useState(loadEnvRef) // { id, name, userId } of the environment on the map
  const [sync, setSync] = useState('idle')
  const [showAccount, setShowAccount] = useState(false)
  const [accountNotice, setAccountNotice] = useState('')
  // Saving is what an account is for. The item is kept in this browser either way, so backing out loses nothing.
  // In the iPhone app, offered once a visit, so it never gets in the way; the save bar and the account button are always there.
  const asked = useRef(false)
  const askToSave = () => {
    if (user !== null || !accountsAvailable || (isNative && asked.current)) return
    asked.current = true
    onSignIn('save')
  }
  // Signing out clears this device, so make sure the account has everything first.
  const leave = async (anyway) => {
    if (!anyway) {
      if (!env || newScenario) return 'unsaved'
      try {
        await updateEnvironment(env.id, { name: env.name, settings: withThumb(snapshot), saved: savedItems })
      } catch {
        return 'unsaved'
      }
    }
    await signOutAndClear()
  }
  useEffect(() => {
    try {
      if (env) localStorage.setItem(ENV_KEY, JSON.stringify(env))
      else localStorage.removeItem(ENV_KEY)
    } catch { /* storage unavailable */ }
  }, [env])
  const snapshot = useMemo(() => ({ vars, forks, seed, zMode, horizon, view, question, scenario }), [vars, forks, seed, zMode, horizon, view, question, scenario])
  const skipSave = useRef(false)
  const thumbRef = useRef(null)
  const captureThumb = () => {
    try {
      const fg = fgRef.current
      const r = fg?.renderer?.()
      if (!r) return thumbRef.current
      r.render(fg.scene(), fg.camera())
      const src = r.domElement
      const c = document.createElement('canvas')
      c.width = 360
      c.height = 200
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#070a12'
      ctx.fillRect(0, 0, c.width, c.height)
      // The middle of the map, where the model is, a little brighter so it reads small.
      const sw = src.width * 0.72
      const sh = Math.min(src.height * 0.8, (sw * c.height) / c.width)
      const sw2 = (sh * c.width) / c.height
      ctx.filter = 'brightness(1.6) saturate(1.25)'
      ctx.drawImage(src, (src.width - sw2) / 2, (src.height - sh) / 2 + src.height * 0.04, sw2, sh, 0, 0, c.width, c.height)
      ctx.filter = 'none'
      thumbRef.current = c.toDataURL('image/jpeg', 0.72)
    } catch { /* keep the last picture */ }
    return thumbRef.current
  }
  const withThumb = (settings) => ({ ...settings, thumb: captureThumb() })
  // Put an environment from the account on the map.
  const applyEnv = (row) => {
    const s = row.settings ?? {}
    const v = { ...defaultVars(), ...s.vars }
    const h = s.horizon != null ? clampHorizon(s.horizon) : HORIZON.def
    skipSave.current = true
    setVars(v)
    setForks(s.forks ?? {})
    setSeed(s.seed ?? 1)
    setZMode(s.zMode ?? 'fulfil')
    setHorizon(h)
    setView(VIEW_KEYS.includes(s.view) ? s.view : 'strands')
    setQuestion(s.question ?? 'auto')
    setScenario({ ...defaultScenario(), ...s.scenario })
    setCommitted({ vars: v, forks: s.forks ?? {}, horizon: h })
    setSavedItems(withKeys(row.saved))
    setIsolate(null)
    setFocusId('r')
    setSelectedId('r')
    setEnv({ id: row.id, name: row.name, userId: row.user_id, baseName: s.scenario?.name ?? '' })
    setSync('saved')
    thumbRef.current = s.thumb ?? null
  }
  const openEnv = (id) =>
    getEnvironment(id)
      .then((row) => {
        applyEnv(row)
        setAccountNotice('')
      })
      .catch(() => setAccountNotice("Couldn't open that environment. Try again."))
  const saveNewEnv = (name, saved = savedItems) =>
    createEnvironment({ name: cleanName(name || scenario.name || 'My environment'), settings: withThumb(snapshot), saved })
      .then((row) => {
        setEnv({ id: row.id, name: row.name, userId: user?.id, baseName: scenario.name ?? '' })
        setSync('saved')
        setAccountNotice('')
      })
      .catch(() => setAccountNotice("Couldn't save it to your account. Try again."))
  // Editing environments from the workspace. The one on the map is changed here too.
  const renameEnv = (id, name) => {
    const n = cleanName(name)
    if (!user) {
      setScenario((sc) => ({ ...sc, name: n }))
      return Promise.resolve()
    }
    if (id === env?.id) setEnv((e) => ({ ...e, name: n }))
    return updateEnvironment(id, { name: n })
  }
  const duplicateEnv = async (id) => {
    const src = id === env?.id ? { name: env.name, settings: withThumb(snapshot), saved: savedItems } : await getEnvironment(id)
    return createEnvironment({ name: `Copy of ${src.name}`.slice(0, 120), settings: src.settings, saved: src.saved ?? [] })
  }
  const removeEnv = (id) => {
    if (id === env?.id) {
      setEnv(null)
      setSync('idle')
    }
    return deleteEnvironment(id)
  }
  const startBlankEnv = () => {
    const blank = { vars: defaultVars(), forks: {}, seed: 1, zMode: 'fulfil', horizon: HORIZON.def, view: 'strands', question: 'auto', scenario: defaultScenario() }
    createEnvironment({ name: 'New environment', settings: blank, saved: [] })
      .then((row) => applyEnv({ ...row, settings: blank, saved: [] }))
      .catch(() => setAccountNotice("Couldn't start a new one. Try again."))
  }
  // On signing in: keep going with this environment if it's this account's;
  // the first time, or with work done before signing in, save what's on the map; otherwise let them choose.
  const settledFor = useRef(null) // the sign-in is reported more than once; settle each account only once
  useEffect(() => {
    if (user === undefined) return
    if (!user) {
      settledFor.current = null
      setSync('idle')
      return // env is kept: signing out clears the device, so this is an expired sign-in they'll come back to
    }
    if (settledFor.current === user.id) return
    settledFor.current = user.id
    if (env?.userId === user.id) return
    listEnvironments()
      .then((rows) => {
        const guestWork = !env && (savedItems.length > 0 || scenario.name?.trim() || scenario.story?.trim())
        if (!rows.length || guestWork) return saveNewEnv(scenario.name || (rows.length ? 'New environment' : 'My first environment'))
        setEnv(null)
        setAccountNotice('Welcome back. Open one of your environments below, or save what is on the map now as a new one.')
        setShowAccount(true)
      })
      .catch(() => {})
  }, [user])
  // A scenario typed over the one in this environment is a new scenario: don't save it over the
  // old one until the person says whether to keep it as a new environment or replace the old.
  const scName = (scenario.name ?? '').trim()
  const newScenario = Boolean(user && env?.id && isNewScenario(env.baseName, scName))
  // Environments remembered from before this check: take what's on the map as theirs.
  useEffect(() => {
    if (env && env.baseName === undefined) setEnv((e) => ({ ...e, baseName: scenario.name ?? '' }))
  }, [env])
  const pushEnv = (e) => {
    setSync('saving')
    // The environment's name follows its scenario, unless it was given a name of its own.
    const follows = !e.baseName?.trim() || GENERIC_ENV.includes(e.name) || e.name === cleanName(e.baseName)
    const name = follows && scName ? cleanName(scName) : e.name
    return updateEnvironment(e.id, { name, settings: withThumb(snapshot), saved: savedItems })
      .then(() => {
        setSync('saved')
        setEnv((x) => (x?.id === e.id ? { ...x, name, baseName: scenario.name ?? '' } : x))
      })
      .catch(() => setSync('error'))
  }
  // Save changes to the account after a short pause.
  useEffect(() => {
    if (!user || !env?.id || env.userId !== user.id) return
    if (skipSave.current) {
      skipSave.current = false
      return
    }
    if (newScenario) return setSync('pending')
    setSync('saving')
    const t = setTimeout(() => pushEnv(env), 1200)
    return () => clearTimeout(t)
  }, [snapshot, savedItems, env?.id, env?.name, user, newScenario])
  // The save bar under the inputs: where the scenario is kept, and a button to save it now.
  const saveBar = !accountsAvailable
    ? { state: 'local' }
    : !user
      ? { state: 'signed-out', onSignIn: () => onSignIn('save') }
      : !env?.id
        ? { state: 'unsaved', onSave: () => saveNewEnv(scenario.name || 'My environment'), onSignOut: leave }
        : newScenario
          ? { state: 'new', envName: env.name, onSave: () => saveNewEnv(scenario.name), onReplace: () => pushEnv({ ...env, baseName: '' }), onSignOut: leave }
          : { state: sync, envName: env.name, onSave: () => pushEnv(env), onSignOut: leave }
  const settings = useMemo(() => settingsOf({ vars: committed.vars, forks: committed.forks, seed, horizon: committed.horizon, scenario }), [committed, seed, scenario])
  const currentKey = useMemo(() => settingsKey(settings), [settings])
  // The engine levers for a set of slider values, as the map grows them (optionally for one direction).
  const levFor = useCallback(
    (vals, direction) => {
      const base = { ...toLevers(words, valuesFor(words, vals)), __adv: adversityLevers(scenario.adversity), __w: weights }
      if (direction == null) return base
      const d = (scenario.directions ?? []).filter((x) => x.label.trim())[direction]
      return d ? directionLevers(base, d.traits) : base
    },
    [words, scenario.adversity, scenario.directions, weights]
  )
  const goalTitle = (goal) => {
    const g = resolveGoal(fullTree, goal)
    if (!g) return 'Saved'
    if (goal.kind === 'reality') {
      const n = fullTree.nodes[goal.id]
      return n.children.length ? `${fullTree.labels[n.depth]}: ${n.event?.label ?? 'Now'}` : `${ARCHETYPES[n.archetype].name}: ${n.event.label}`
    }
    return g.title
  }
  const summarize = (goal) => {
    const g = resolveGoal(fullTree, goal)
    if (!g) return { ending: 'stall', count: 0, share: 0 }
    const n = goal.kind === 'reality' ? fullTree.nodes[goal.id] : null
    return {
      ending: g.ending,
      endingName: ARCHETYPES[g.ending]?.name,
      count: g.targets.length,
      share: n ? n.pathP : g.targets.reduce((a, x) => a + x.p, 0),
      score: n ? n.score : null,
      path: n ? pathTo(fullTree, n.id).slice(1).map((id) => fullTree.nodes[id].event.label) : [],
    }
  }
  const savedFor = (goal) => findItem(savedItems, goal, currentKey)
  const hasPlan = (it) => plansOf(it).length > 0 || (it?.plan && (Object.values(it.plan.steps).some((x) => x.action || x.by) || it.plan.checkpoints.length || Object.values(it.plan.risks).some(Boolean) || it.plan.notes || Object.keys(it.plan.levers).length))
  const saveGoal = (goal, plan = null) => {
    const it = { ...makeItem({ goal, settings, title: goalTitle(goal), summary: summarize(goal) }), plan }
    setSavedItems((list) => [it, ...list])
    return it.id
  }
  // A star toggles; something with a plan written in it is only removed from Saved itself.
  const toggleSave = (goal) => {
    const it = savedFor(goal)
    if (!it) {
      saveGoal(goal)
      return askToSave()
    }
    if (hasPlan(it)) return setShowSaved(true)
    setSavedItems((list) => list.filter((x) => x.id !== it.id))
  }
  const updateItem = (id, patch) => setSavedItems((list) => list.map((x) => (x.id === id ? { ...x, ...patch, updated: Date.now() } : x)))
  const removeItem = (id) => setSavedItems((list) => list.filter((x) => x.id !== id))
  // Pin a reality's checklist to the account: it joins Saved (or the star already there) and shows in the workspace.
  // Signed in with nothing open from the account, the map is saved as a new environment so the plan reaches the workspace.
  const pinPlan = (goal, plan) => {
    const field = PLAN_TYPES[plan.type ?? 'pursue'].field
    const it = savedFor(goal)
    const next = it
      ? savedItems.map((x) => (x.id === it.id ? { ...x, [field]: plan, pinned: true, updated: Date.now() } : x))
      : [{ ...makeItem({ goal, settings, title: goalTitle(goal), summary: summarize(goal) }), [field]: plan, pinned: true }, ...savedItems]
    setSavedItems(next)
    if (user && !env) saveNewEnv(scenario.name || 'My environment', next)
    askToSave()
  }

  // ---------- the account workspace ----------
  const [showWorkspace, setShowWorkspace] = useState(false)
  const [wsStart, setWsStart] = useState(null) // where the workspace opens: { page, plan }
  const openWorkspace = (start = null) => {
    setWsStart(start)
    setShowWorkspace(true)
  }
  // An environment's own page: its living model, with what's kept in it on the right.
  const [envView, setEnvView] = useState(false)
  const [envTab, setEnvTab] = useState('saved')
  const [picked, setPicked] = useState(null) // the saved reality or plan lit up on the map
  const openEnvPage = (id) => {
    setShowWorkspace(false)
    if (id !== env?.id) openEnv(id)
    setEnvView(true)
    setEnvTab('saved')
    setPicked(null)
    setShowVars(false)
    if (!phone) setShowDetails(true)
  }
  const pickItem = (it, type) => {
    const key = type ? `${it.id}:${type}` : it.id
    if (picked === key) return setPicked(null)
    setPicked(key)
    openOnMap(it)
  }
  useEffect(() => {
    if (!env) setEnvView(false)
  }, [env])
  const hasWorkspace = Boolean(user) || isNative // the iPhone app has it without an account too
  const afterOpen = useRef(null) // something to show once another environment is on the map

  // Put the map back to the settings something was saved with. Keeps the settings you had, to go back to.
  const [pending, setPending] = useState(null)
  const restoreSettings = (s) => {
    if (settingsKey(s) === currentKey) return null
    const prev = settings
    setVars(s.vars)
    setForks(s.forks)
    setSeed(s.seed)
    setHorizon(s.horizon)
    setScenario(s.scenario)
    setCommitted({ vars: s.vars, forks: s.forks, horizon: s.horizon })
    setIsolate(null)
    return prev
  }
  // Once the map has regrown from those settings, show the goal on it.
  const showGoal = (goal) => {
    if (goal.kind === 'reality') {
      if (!fullRef.current.nodes[goal.id]) return
      setIsolate(null)
      setFocusId('r')
      setSelectedId(goal.id)
      openDetails()
    } else {
      // Replaces whatever is isolated now, rather than narrowing it.
      const g = resolveGoal(fullRef.current, goal)
      if (!g) return
      setIsolate({ base: fullRef.current, ids: g.targets.map((n) => n.id), labels: [goal.kind === 'ending' ? `ends ${ARCHETYPES[goal.ending].name}` : goal.label] })
      setFocusId('r')
      fitOnStop.current = true
    }
  }
  useEffect(() => {
    if (pending && pending.key === currentKey) {
      setPending(null)
      pending.run()
    }
  })
  const openOnMap = (it) => {
    setShowSaved(false)
    restoreSettings(it.settings)
    setPending({ key: it.key, run: () => showGoal(it.goal) })
  }
  const openFromWorkspace = (envId, it) => {
    setShowWorkspace(false)
    if (!user || envId === env?.id) return openOnMap(it)
    afterOpen.current = { envId, it }
    openEnv(envId)
  }
  useEffect(() => {
    const a = afterOpen.current
    if (a && env?.id === a.envId) {
      afterOpen.current = null
      openOnMap(a.it)
    }
  }, [env?.id, currentKey])

  // The plan canvas: open over the map, for one goal under one set of settings.
  const [canvas, setCanvas] = useState(null)
  const canvasRef = useRef(null)
  canvasRef.current = canvas
  const openPlan = (goal, item = null) => {
    setShowSaved(false)
    const prev = item ? restoreSettings(item.settings) : null
    const key = item?.key ?? currentKey
    setCanvas({ goal, origin: goal, key, itemId: item?.id ?? findItem(savedItems, goal, key)?.id ?? null, prev, draft: null })
  }
  const canvasItem = canvas ? savedItems.find((x) => x.id === canvas.itemId) : null
  const canvasPlan = canvasItem?.plan ?? canvas?.draft ?? emptyPlan()
  const editPlan = (fn) => {
    const cur = canvasRef.current
    if (!cur) return
    if (cur.itemId) {
      setSavedItems((list) => list.map((x) => (x.id === cur.itemId ? { ...x, plan: fn(x.plan ?? emptyPlan()), updated: Date.now() } : x)))
      return
    }
    // The first thing written saves it.
    const id = saveGoal(cur.goal, fn(cur.draft ?? emptyPlan()))
    const next = { ...cur, itemId: id, draft: null }
    canvasRef.current = next
    setCanvas(next)
  }
  const canvasGoalOptions = canvas
    ? (() => {
        const o = canvas.origin
        if (o.kind !== 'reality' || !fullTree.nodes[o.id] || fullTree.nodes[o.id].children.length) return []
        const end = { kind: 'ending', ending: fullTree.nodes[o.id].archetype }
        return [
          { label: 'This reality', goal: o, on: canvas.goal.kind === 'reality' },
          { label: `Any ${ARCHETYPES[end.ending].name} ending`, goal: end, on: canvas.goal.kind === 'ending' },
        ]
      })()
    : []

  // The variables as root drivers for the hourglass, in their section colours.
  const drivers = useMemo(() => {
    const vals = valuesFor(words, committed.vars)
    return words.groups.map((g) => ({
      id: g.id, title: g.title, color: GROUP_COLORS[g.id] ?? '#b26bff',
      vars: g.vars.map((v) => ({ ...v, value: vals[v.key], choiceLabel: v.kind === 'choice' ? v.options.find((o) => o[0] === vals[v.key])?.[1] : null })),
    }))
  }, [words, committed])

  const focus = nearest(tree, focusId)
  focusRef.current = focus
  const selected = nearest(tree, selectedId)

  // Views framed to fit the space the buttons and answer card leave clear, labels and all.
  // The Mind map is a wide, flat diagram of labels, so it frames that way on a computer too.
  const snugView = (phone && ['mindmap', 'terrain', 'fractal', 'possibilities', 'compare'].includes(view)) || view === 'mindmap'
  // Frame the whole map (see onEngineStop). Reassigned every render so it sees the current view.
  const fitRef = useRef(() => {})
  fitRef.current = () => {
    // Cone view now has a dot per strand, so fitting the nodes frames the cone too,
    // whatever the width of the map.
    // Flat diagrams are read head-on.
    // zoomToFit always looks straight down the z axis. Layouts with their own
    // viewing angle fit first, then swing the camera round to that angle.
    const fg = fgRef.current
    // Strands carry their names to the right of the horizon, so leave room for them.
    const snug = snugView
    const pad = view === 'cone' ? 45 : view === 'strands' || view === 'mindmap' ? 150 : view === 'braid' ? 70 : 30
    const cam = treeData?.camera
    if (!fg) return
    // The fit measures objects where they were last drawn; bring every one up to date
    // first, or freshly added nodes still count as sitting at the origin.
    // Measure on the next drawn frame, once every node sits where it belongs.
    requestAnimationFrame(() => {
      fg.scene().updateMatrixWorld(true)
      if (snug) {
        fitClear(fg, cam ?? { x: 0, y: 0, z: 1 }, treeData?.box)
        return
      }
      if (!cam) {
        fg.zoomToFit(700, pad)
        return
      }
      fg.zoomToFit(0, pad)
      const t = fg.controls().target.clone()
      const d = fg.camera().position.distanceTo(t) * 1.35
      const dir = new THREE.Vector3(cam.x, cam.y, cam.z).normalize()
      fg.cameraPosition({ x: t.x + dir.x * d, y: t.y + dir.y * d, z: t.z + dir.z * d }, t, 700)
    })
  }

  // Frame a box without swinging the camera round: keep the direction you are looking
  // from, move the target to the box's centre and stand back just far enough to see it all.
  const lastBox = useRef(null)
  const frameBox = (box, ms) => {
    const fg = fgRef.current
    if (!fg || !box) return
    const cam = fg.camera()
    const target = fg.controls().target
    const dir = cam.position.clone().sub(target)
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1)
    dir.normalize()
    const vfov = THREE.MathUtils.degToRad(cam.fov) / 2
    const hfov = Math.atan(Math.tan(vfov) * cam.aspect)
    const d = (box.radius * 1.12) / Math.sin(Math.min(vfov, hfov))
    const c = box.center
    fg.cameraPosition({ x: c.x + dir.x * d, y: c.y + dir.y * d, z: c.z + dir.z * d }, c, ms)
  }

  // Sprouting: after a reroll or a new what-if, the branch grows out one step at a time.
  useEffect(() => {
    if (sprout.depth >= tree.steps.length - 1) {
      fitOnStop.current = true
      // Once the last step has glided into place, frame the grown map.
      const id = setTimeout(() => {
        if (!fitOnStop.current) return
        fitOnStop.current = false
        fitRef.current()
      }, ANIM_MS + 250)
      return () => clearTimeout(id)
    }
    const id = setTimeout(() => setSprout((s) => ({ ...s, depth: s.depth + 1 })), 160)
    return () => clearTimeout(id)
  }, [sprout])

  const visibleIds = useMemo(() => {
    const ids = focus === tree.rootId ? Object.keys(tree.nodes) : [...pathTo(tree, focus), ...subtreeIds(tree, focus).slice(1)]
    const sproutRoot = tree.nodes[sprout.root]
    if (!sproutRoot) return ids
    const prefix = sprout.root + '.'
    return ids.filter((id) => !(id.startsWith(prefix) && tree.nodes[id].depth > sprout.depth))
  }, [tree, focus, sprout])

  // ---------- what the map draws ----------

  // Fine-grained runs from the focused point, for the terrain, braid and hourglass.
  const traj = useMemo(() => {
    if (!RUN_VIEWS[view]) return null
    const f = tree.nodes[focus]
    const mix =
      f.depth === 0 && tree.directions.length
        ? f.children.map((c) => tree.nodes[c]).filter((c) => c.direction != null).map((c) => ({ levers: c.vars, w: c.p }))
        : null
    return trajectories({ levers: f.vars, mix, state: f.state, t0: f.t, horizon: tree.horizon, seed, runs: RUN_VIEWS[view], n: 36, milestones })
  }, [view, tree, focus, seed, milestones])

  // Which variables matter before the first milestone, and which still matter after it.
  const effects = useMemo(() => {
    if (view !== 'hourglass' || !milestones.length) return null
    return {
      milestone: milestones[0],
      rows: bottleneckEffects({
        values: valuesFor(words, committed.vars), varDefs: words.vars, toLevers: (x) => toLevers(words, x),
        horizon: committed.horizon, seed, milestone: milestones[0], milestones,
      }).slice(0, 6),
    }
  }, [view, milestones, words, committed, seed])

  // Mind map: the event whose causes and consequences are lit (click again to clear).
  const [mmFocus, setMmFocus] = useState(null)
  useEffect(() => setMmFocus(null), [view, focus, tree])
  // Fractal: does a 1% edge snowball or wash out? Tested from here, and from each next branch.
  const sens = useMemo(() => {
    if (view !== 'fractal') return null
    const f = tree.nodes[focus]
    if (!f.children.length) return null
    const run = (n, runs) => sensitivity({ levers: n.vars, state: n.state, t0: n.t, horizon: tree.horizon, seed, runs, n: 20, milestones })
    const kids = Object.fromEntries(f.children.slice(0, 8).map((c) => [c, run(tree.nodes[c], 80)]))
    return { here: run(f, 160), kids }
  }, [view, tree, focus, seed, milestones])
  // Strands: the strand the user clicked, lit from Now to its endings (click it again to clear).
  const [strandId, setStrandId] = useState(null)
  useEffect(() => setStrandId(null), [view, tree, focus])
  // While a set is isolated, Terrain draws it on the full map's ground and keeps the full map's cliff.
  const terrainFull = useMemo(
    () => (view === 'terrain' && live ? buildTerrain({ tree: fullTree, ids: Object.keys(fullTree.nodes), focus: fullTree.rootId, selected: null, phone }) : null),
    [view, live, fullTree, phone]
  )
  const treeData = useMemo(() => {
    if (view === 'web') return null
    const data = LAYOUTS[view]
      ? LAYOUTS[view]({ tree, ids: visibleIds, focus, selected, zMode, traj, metric, milestones, drivers, mmFocus, sens, phone, terrainFull })
      : buildTreeView({ tree, ids: visibleIds, focus, selected, zMode, mode: view, strand: view === 'strands' ? strandId : null })
    if (COLLIDE_VIEWS.includes(view)) separate(data.nodes)
    return data
  }, [tree, visibleIds, focus, selected, zMode, view, traj, metric, milestones, drivers, mmFocus, sens, phone, terrainFull, strandId])

  // Mind map links, read out in plain words.
  const mmLinkLabel = useCallback(
    (l) => {
      const names = treeData?.names ?? {}
      const ev = (id) => `<b>${esc(names[id] ?? id)}</b>`
      const times = (lift) => (lift >= 1 ? `${lift.toFixed(1)}× more likely` : `${(1 / lift).toFixed(1)}× less likely`)
      const col = l.sign > 0 ? '#5eead4' : '#fb7185'
      if (l.why === 'cause') {
        return `<div class="tip">Where ${ev(l.a)} happens, ${ev(l.b)} follows in ${pct(l.pA)} of realities,<br>vs ${pct(l.p0)} over the same stretch where it doesn't<br><span style="color:${col}">${times(l.lift)}</span></div>`
      }
      if (l.why === 'outcome') {
        return `<div class="tip">Realities with ${ev(l.a)} end as <b style="color:${ARCHETYPES[l.b].color}">${esc(ARCHETYPES[l.b].name)}</b> ${pct(l.pA)} of the time,<br>vs ${pct(l.p0)} without it<br><span style="color:${col}">${times(l.lift)}</span></div>`
      }
      if (l.why === 'direction') {
        return `<div class="tip">Going for <b>${esc(l.a)}</b>: ${ev(l.b)} happens in ${pct(l.pA)} of realities,<br>vs ${pct(l.p0)} for your other directions<br><span style="color:${col}">${times(l.lift)}</span></div>`
      }
      if (l.why === 'start') return `<div class="tip">${ev(l.b)} is one of the commonest early events (${pct(l.pA)} of realities)</div>`
      return ''
    },
    [treeData]
  )

  const web = useMemo(() => {
    const w = causalWeb(valuesFor(words, committed.vars), committed.horizon, words.vars.filter((v) => v.on), words, (x) => toLevers(words, x))
    return { nodes: w.nodes.map((n) => ({ ...n })), links: w.links.map((l) => ({ ...l })) }
  }, [committed, words])

  // What this layout found, in plain words.
  const card = useMemo(() => answer(view, { tree, focus, metric, web, data: treeData, sens }), [view, tree, focus, metric, web, treeData, sens])

  // ---------- hourglass interactions ----------
  // Hover an ending to trace its thread up through the waist to the drivers behind it;
  // click a first move at the waist to light only its futures; pick a time slice to compare one ring.
  const [hoverId, setHoverId] = useState(null)
  const [pivotId, setPivotId] = useState(null)
  const [sliceD, setSliceD] = useState(null)
  useEffect(() => {
    setPivotId(null)
    setSliceD(null)
    setHoverId(null)
  }, [view, focus, tree])
  const hgLit = useMemo(() => {
    if (view !== 'hourglass' || !treeData) return null
    const lit = new Set()
    if (hoverId && tree.nodes[hoverId]) {
      const path = pathTo(tree, hoverId).filter((id) => pathTo(tree, focus).length <= pathTo(tree, id).length)
      path.forEach((id) => lit.add(id))
      // The drivers behind the events on this thread, from the causal web.
      const evs = new Set(path.map((id) => tree.nodes[id].event?.id).filter(Boolean).map((e) => `ev-${e}`))
      for (const l of web.links) {
        const src = l.source?.id ?? l.source
        const tgt = l.target?.id ?? l.target
        if (evs.has(tgt) && String(src).startsWith('var-')) lit.add(`hg:var:${String(src).slice(4)}`)
      }
      return lit
    }
    if (sliceD != null) {
      for (const sl of treeData.slices?.[sliceD] ?? []) lit.add(sl.id)
      lit.add(focus)
      return lit
    }
    if (pivotId && tree.nodes[pivotId]) {
      subtreeIds(tree, pivotId).forEach((id) => lit.add(id))
      pathTo(tree, pivotId).forEach((id) => lit.add(id))
      treeData.nodes.filter((n) => n.kind === 'driver').forEach((n) => lit.add(n.id))
      return lit
    }
    return null
  }, [view, treeData, hoverId, sliceD, pivotId, tree, focus, web])
  const hgNodeColor = useCallback((g) => (hgLit && !hgLit.has(g.id) ? dim(g.color, 0.1) : g.color), [hgLit])
  const hgLinkColor = useCallback(
    (l) => {
      if (!hgLit) return l.color
      const a = l.source?.id ?? l.source
      const b = l.target?.id ?? l.target
      return hgLit.has(a) && hgLit.has(b) ? (hoverId ? '#ffffff' : l.color) : dim(l.color, 0.08)
    },
    [hgLit, hoverId]
  )

  const webLit = useMemo(() => (webFocus && web.nodes.some((n) => n.id === webFocus) ? webNeighbourhood(web, webFocus) : null), [web, webFocus])

  // Live morphing: each node glides from where it was to where it now belongs.
  // Where each node is drawn right now, even mid-glide, so a slider dragged again
  // before a glide ends turns the node smoothly toward its new place instead of jumping.
  const prevPos = useRef(new Map())
  const graphData = useMemo(() => {
    if (view === 'web') return web
    const nodes = treeData.nodes.map((nd) => {
      const o = { ...nd, fx: nd.x, fy: nd.y, fz: nd.z, tx: nd.x, ty: nd.y, tz: nd.z }
      const live = prevPos.current.get(nd.id)
      const prev = live ? { x: live.fx ?? live.x, y: live.fy ?? live.y, z: live.fz ?? live.z } : null
      // A node new to the map grows out of the reality it stands for, if that is on screen.
      const born = !prev && nd.spawn ? prevPos.current.get(nd.spawn) : null
      if (born) {
        o.from = { x: born.fx ?? born.x, y: born.fy ?? born.y, z: born.fz ?? born.z }
        o.x = o.fx = o.from.x
        o.y = o.fy = o.from.y
        o.z = o.fz = o.from.z
      } else if (prev && (prev.x !== nd.x || prev.y !== nd.y || prev.z !== nd.z)) {
        o.from = prev
        o.x = o.fx = prev.x
        o.y = o.fy = prev.y
        o.z = o.fz = prev.z
      }
      return o
    })
    return { nodes, links: treeData.links }
  }, [view, web, treeData])

  useEffect(() => {
    if (view === 'web') return
    const moving = graphData.nodes.filter((n) => n.from)
    prevPos.current = new Map(graphData.nodes.map((n) => [n.id, n]))
    // Keep the shape framed as it grows, shrinks or drifts, gliding the camera with the
    // nodes and keeping the angle you were looking from. A view change or a drill-in
    // does its own fit.
    const box = boxOf(graphData.nodes)
    if (!fitOnStop.current && lastBox.current && boxChanged(lastBox.current, box)) {
      // Views with their own snug framing reframe the same way, so a slider never loosens it.
      if (snugView) fitRef.current()
      else frameBox(box, ANIM_MS + 300)
    }
    lastBox.current = box
    if (!moving.length) return
    let raf
    const t0 = performance.now()
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ANIM_MS)
      const e = 1 - (1 - k) ** 3
      for (const n of moving) {
        n.fx = n.from.x + (n.tx - n.from.x) * e
        n.fy = n.from.y + (n.ty - n.from.y) * e
        n.fz = n.from.z + (n.tz - n.from.z) * e
      }
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    // Whatever interrupts the glide, every node ends exactly where it belongs.
    const snap = setTimeout(() => {
      for (const n of moving) {
        n.fx = n.tx
        n.fy = n.ty
        n.fz = n.tz
      }
    }, ANIM_MS + 120)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(snap)
      for (const n of moving) {
        n.fx = n.tx
        n.fy = n.ty
        n.fz = n.tz
      }
    }
  }, [graphData, view])

  // Switching view: refit the camera once the new layout settles.
  useEffect(() => {
    fitOnStop.current = true
  }, [view])

  // The layout router: asking a different question moves to the view that answers it.
  // On "Pick for me", gaining or losing a second direction switches between Compare and Possibilities.
  const canCompare = tree.directions.length >= 2
  const routed = useRef(canCompare)
  // A layout the user just chose (directly or from what the reader found) wins over the router.
  const pickedAt = useRef(-1e9)
  useEffect(() => {
    if (routed.current === canCompare) return
    routed.current = canCompare
    if (performance.now() - pickedAt.current < 3000) return
    if (question === 'auto') setView(routeView('auto', tree))
  }, [canCompare, question, tree])
  const askQuestion = (q) => {
    setQuestion(q)
    setView(routeView(q, tree))
  }

  // The cone of plausibility, drawn into the scene in Cone view.
  const cone = useMemo(
    () => (view === 'cone' ? coneStats({ tree, ids: visibleIds, zMode }) : null),
    [view, tree, visibleIds, zMode]
  )
  useEffect(() => {
    const fg = fgRef.current
    if (!fg || !cone) return
    const { group, lines } = coneObject(cone)
    lines.forEach((l) => {
      const s = new SpriteText(l.label)
      s.textHeight = 4.5
      s.color = `#${new THREE.Color(l.color).getHexString()}`
      s.position.set(l.at.x + 30, l.at.y, l.at.z)
      group.add(s)
    })
    const scene = fg.scene()
    scene.add(group)
    return () => scene.remove(group)
  }, [cone])

  // Rings, ribbons and lane lines for the extra layouts.
  useEffect(() => {
    const fg = fgRef.current
    if (!fg || !treeData?.decor) return
    const group = treeData.decor()
    const scene = fg.scene()
    scene.add(group)
    return () => scene.remove(group)
  }, [treeData])

  // Glow: a bloom pass makes the archetype colours burn. The causal web is a
  // reading view full of labels, so it glows more softly.
  const bloom = useRef(null)
  useEffect(() => {
    const fg = fgRef.current
    if (!fg || fg.__bloom) return
    fg.__bloom = true
    bloom.current = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.75, 0.4, 0.35)
    fg.postProcessingComposer().addPass(bloom.current)
  }, [])
  useEffect(() => {
    if (!bloom.current) return
    const soft = view === 'web' || view === 'lanes' || view === 'hexagon' || view === 'honeycomb' || view === 'mindmap' || view === 'terrain'
    bloom.current.strength = soft ? 0.22 : view === 'river' ? 0.45 : 0.75
    bloom.current.threshold = soft ? 0.6 : 0.35
  }, [view])

  // Axes and their labels, drawn into the scene.
  useEffect(() => {
    const fg = fgRef.current
    if (!fg || !AXES_VIEWS.includes(view)) return
    const group = new THREE.Group()
    const mat = new THREE.LineBasicMaterial({ color: 0x39425c, transparent: true, opacity: 0.8 })
    const line = (a, b) => group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), mat))
    const label = (text, pos, h = 5, color = '#7f8aa3') => {
      const s = new SpriteText(text)
      s.textHeight = h
      s.color = color
      s.position.copy(pos)
      group.add(s)
    }
    const lanes = view === 'cone' ? null : directionLanes(tree)
    // Strands stretch the upside scale to fill the height; the ticks stretch with it.
    const ys = treeData?.yScale ?? 1
    const yOf = (w, i) => (lanes ? lanes.mid(i) + Y(w) * LANE_IN * ys : Y(w) * ys)
    const y0 = lanes ? lanes.mid(lanes.k - 1) + Y(0.025) * LANE_IN * ys - 8 : Y(0.025) * ys - 8
    const z0 = -120
    const x0 = X(0, 1) - 14
    const V = (x, y, z) => new THREE.Vector3(x, y, z)
    const h = tree.horizon
    line(V(x0, y0, z0), V(X(h, h) + 20, y0, z0))
    tree.steps.forEach((t, i) => {
      line(V(X(t, h), y0, z0), V(X(t, h), y0 + 4, z0))
      label(tree.labels[i], V(X(t, h), y0 - 7, z0), 4.5)
    })
    label('Time →', V(X(h, h) + 34, y0, z0), 5, '#aab3c5')
    line(V(x0, y0, z0), V(x0, yOf(150, 0), z0))
    for (let i = 0; i < (lanes ? lanes.k : 1); i++) {
      ;[[0.1, '×0.1'], [1, '×1'], [10, '×10'], [100, '×100']].forEach(([w, txt]) => {
        if (lanes && (w === 0.1 || w === 100)) return
        line(V(x0, yOf(w, i), z0), V(x0 + 4, yOf(w, i), z0))
        label(txt, V(x0 - 10, yOf(w, i), z0), 4)
      })
      if (lanes) {
        const top = lanes.mid(i) + LANE_GAP / 2
        const ln = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([V(x0, top, z0), V(X(h, h) + 20, top, z0)]),
          new THREE.LineBasicMaterial({ color: 0x262e44, transparent: true, opacity: 0.6 })
        )
        if (i > 0) group.add(ln)
      }
    }
    label(`${metric} ↑`, V(x0, yOf(150, 0) + 10, z0), 5, '#aab3c5')
    line(V(x0, y0, z0), V(x0, y0, 120))
    label(Z_MODES[zMode].axis, V(x0, y0 - 7, 132), 5, '#aab3c5')
    const scene = fg.scene()
    scene.add(group)
    return () => scene.remove(group)
  }, [zMode, view, tree, metric, treeData?.yScale])

  // ---------- actions ----------

  const drillTo = useCallback((id) => {
    fitOnStop.current = true
    setFocusId(id)
    setSelectedId(id)
  }, [])

  const goUp = useCallback(() => {
    const parent = tree.nodes[focus]?.parent
    if (parent) drillTo(parent)
  }, [tree, focus, drillTo])

  // Back: undo the last step, whether that was isolating a set or drilling into a branch.
  const focusParent = tree.nodes[focus]?.parent
  const backTo = strandId && view === 'strands' ? 'the whole map' : live ? (live.prev ? live.prev.labels[live.prev.labels.length - 1] : 'all realities') : focusParent ? tree.labels[tree.nodes[focusParent].depth] : null
  const goBack = () => {
    if (strandId && view === 'strands') setStrandId(null)
    else if (live) {
      setIsolate(live.prev ?? null)
      setFocusId(live.prevFocus && fullTree.nodes[live.prevFocus] ? live.prevFocus : 'r')
      fitOnStop.current = true
    } else goUp()
  }
  const goBackRef = useRef(goBack)
  goBackRef.current = goBack

  const pickNode = useCallback(
    (g) => {
      if (view === 'web') {
        setWebFocus((f) => (f === g.id ? null : g.id))
        return
      }
      if (g.kind === 'driver' || g.kind === 'axis') return
      // A direction's pole: look at that direction alone.
      if (g.kind === 'pole') {
        if (g.dirId) drillTo(g.dirId)
        return
      }
      // A storyline or a cliff: isolate the realities in it, to follow into other layouts.
      if (g.kind === 'story') {
        if (g.seg.parent) isolateSet(g.seg.leaves, `storyline: ${g.seg.beats[0]?.lead.event?.label ?? 'this branch'}`)
        setSelectedId(g.pick)
        return
      }
      if (g.kind === 'cliff') {
        isolateSet(g.cliff.ids, 'fell off the cliff')
        return
      }
      if (g.kind?.startsWith('mm')) {
        setMmFocus((f) => (f === g.id ? null : g.id))
        return
      }
      // A first move at the hourglass waist: light only its futures (click again to clear).
      if (g.pivot) {
        setPivotId((p) => (p === g.id ? null : g.id))
        setSelectedId(g.id)
        return
      }
      // Bars, lanes and clusters stand for many realities: show the most likely one.
      if (g.pick) {
        setSelectedId(g.pick)
        return
      }
      // A strand: light up every reality that passes through it, and show its most likely one on the right.
      if (g.kind === 'bundle') {
        if (view === 'strands') setStrandId((s) => (s === g.id ? null : g.id))
        setSelectedId(g.b.top.id)
        return
      }
      const n = g.n
      if (n.id === selected && n.id !== focus && n.children.length) drillTo(n.id)
      else setSelectedId(n.id)
    },
    [selected, focus, drillTo, view]
  )
  // On a phone, tapping something on the map slides its details up.
  const onNodeClick = (g) => {
    pickNode(g)
    if (envView && g.kind === 'reality') setEnvTab('reality')
    // A storyline or cliff narrows the map itself, so leave the map in view.
    // So does a strand in Strands view: it lights up on the map itself.
    if (phone && !['driver', 'axis', 'story', 'cliff'].includes(g.kind) && !(view === 'strands' && g.kind === 'bundle')) openDetails()
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest('input, textarea, select')) return
      if (canvasRef.current) return
      if (e.key === 'Escape') goBackRef.current()
      if (e.key === 'Enter' && selected !== focus && tree.nodes[selected]?.children.length) drillTo(selected)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goUp, drillTo, selected, focus, tree])

  const reroll = () => {
    setSeed((s) => s + 1)
    setSprout({ root: 'r', depth: 0 })
  }

  const forkHere = (at = selected) => {
    const n = tree.nodes[at]
    setSelectedId(at)
    // A what-if starts from the settings in force at this point: the nearest what-if above it, or the base.
    const from = pathTo(tree, n.id).reverse().find((id) => forks[id])
    const start = valuesFor(words, (from && forkValues(forks[from])) || vars)
    setForks((f) => ({ ...f, [n.id]: start }))
    setCommitted((c) => ({ ...c, forks: { ...c.forks, [n.id]: start } }))
    setEditingFork(n.id)
    setShowVars(true)
    setSprout({ root: n.id, depth: n.depth })
    fitOnStop.current = true
    setFocusId(n.id)
  }

  const removeFork = (id) => {
    setForks((f) => {
      const next = { ...f }
      delete next[id]
      return next
    })
    if (editingFork === id) setEditingFork(null)
  }

  const onScenarioMilestones = (f) => setScenario((sc) => ({ ...sc, milestones: f(sc.milestones ?? []) }))

  // The variables panel edits the base settings, or the what-if being edited.
  const editingVars = valuesFor(words, (editingFork && forkValues(forks[editingFork])) || vars)
  const setVar = (key, value) => {
    if (editingFork && forks[editingFork]) {
      setForks((f) => ({ ...f, [editingFork]: f[editingFork].__fork ? { ...f[editingFork], vars: { ...valuesFor(words, f[editingFork].vars ?? vars), [key]: value } } : { ...f[editingFork], [key]: value } }))
    } else {
      setVars((v) => ({ ...v, [key]: value }))
    }
  }

  // ---------- 3D accessors ----------

  const nodeThreeObject = useCallback(
    (g) => {
      // Honeycomb: an invisible hexagon the size of the cell, so the whole cell is clickable.
      if (g.cell) {
        const hit = new THREE.Mesh(
          new THREE.CircleGeometry(g.cell, 6).rotateZ(Math.PI / 6),
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
        )
        hit.position.z = -0.4
        return hit
      }
      const sprite = (text, h, color, bg) => {
        const sp = new SpriteText(text)
        sp.textHeight = h
        sp.color = color
        sp.backgroundColor = bg ?? false
        sp.padding = 2
        sp.borderRadius = 3
        return sp
      }
      if (view === 'web') {
        const lit = !webLit || webLit.has(g.id)
        const sp = sprite(g.label, g.kind === 'variable' || g.kind === 'archetype' ? 4.5 : 3.6, lit ? '#c9d0de' : '#2f3548')
        sp.position.y = 6
        return sp
      }
      if (g.kind === 'bar') {
        const grp = new THREE.Group()
        grp.add(new THREE.Mesh(new THREE.BoxGeometry(g.w, g.h, 2), new THREE.MeshBasicMaterial({ color: g.color })))
        if (g.end || g.b.archetype === 'origin') {
          const name = g.b.archetype === 'origin' ? (g.b.depth === 0 ? 'Now' : 'Here') : `${ARCHETYPES[g.b.archetype].name} · ${Math.round(g.b.share * 100)}%`
          const sp = sprite(name, 4.2, g.b.archetype === 'origin' ? '#c9d0de' : dim(ARCHETYPES[g.b.archetype].color, 0.85))
          sp.position.x = g.end ? 8 + name.length * 1.15 : -14
          grp.add(sp)
        }
        return grp
      }
      if (g.kind === 'story') {
        const lines = g.end ? [...g.text, g.end] : g.text
        // On a phone the outline sets its own size; on a computer the family tree uses STORY_TEXT.
        const th = g.side ? 4 : STORY_TEXT
        const sp = sprite(lines.join('\n'), th, g.end || g.isEnd ? underGlow(g.color) : g.lit ? '#ffffff' : '#c9d0de', 'rgba(6,9,18,0.86)')
        sp.padding = g.side ? 2 : 3
        sp.borderRadius = 4
        sp.borderWidth = 0.4
        sp.borderColor = g.end || g.isEnd ? underGlow(g.color, 0.3) : g.lit ? 'rgba(255,255,255,0.5)' : 'rgba(80,92,120,0.6)'
        sp.material.depthTest = false
        sp.renderOrder = 9
        // Endings read to the right of their dot; forks sit above theirs.
        if (g.side) {
          sp.position.x = sp.scale.x / 2 + 5
          return sp
        }
        const wide = Math.max(...lines.map((l) => l.length)) * th * 0.56
        sp.position.x = !g.seg.parent ? -14 : g.end ? wide / 2 + 6 : 0
        sp.position.y = !g.seg.parent || g.end ? 0 : th * 0.7 + lines.length * th * 0.65
        return sp
      }
      if (g.kind === 'cliff') {
        const sp = sprite(phone ? `⚠ Cliff · ${g.cliff.count} fall · tap` : `⚠ Cliff · ${g.cliff.count} realities fall here · click to isolate`, phone ? 11 : 4.6, '#ffd0d5', 'rgba(60,8,16,0.9)')
        sp.padding = 3
        sp.borderRadius = 4
        sp.borderWidth = 0.5
        sp.borderColor = 'rgba(255,77,94,0.7)'
        sp.material.depthTest = false
        sp.renderOrder = 10
        sp.position.y = 8
        return sp
      }
      if (g.kind?.startsWith('mm')) {
        const ev = g.kind === 'mmEvent'
        const sp = sprite(g.label, ev ? 5 : 6, g.lit === false ? '#4a5266' : underGlow(ev ? '#e2e8f4' : g.color), 'rgba(6,9,18,0.72)')
        sp.padding = 1.5
        sp.position.y = 2.4 * Math.cbrt(g.val) + (ev ? 4 : 6)
        return sp
      }
      if (g.kind === 'combLabel') {
        const c = ARCHETYPES[g.archetype].color
        const sp = sprite(g.label, 6, underGlow(c), 'rgba(6,9,18,0.85)')
        sp.fontWeight = '600'
        sp.padding = 3
        sp.borderWidth = 0.5
        sp.borderRadius = 4
        sp.borderColor = underGlow(c, 0.22)
        return sp
      }
      if (g.kind === 'dirLane') {
        const c = DIR_COLORS[g.direction % DIR_COLORS.length]
        const sp = sprite(`▸ ${g.label}`, 6, underGlow(c), 'rgba(6,9,18,0.85)')
        sp.fontWeight = '600'
        sp.padding = 3
        sp.borderWidth = 0.5
        sp.borderRadius = 4
        sp.borderColor = underGlow(c, 0.22)
        sp.material.depthTest = false
        sp.renderOrder = 10
        return sp
      }
      if (g.kind === 'cluster') {
        // A dark pill behind the name keeps it readable under the bloom; the text sits
        // just under the glow threshold so it reads as a soft halo, not a smear.
        const c = ARCHETYPES[g.archetype].color
        const sp = sprite(g.label, phone && view === 'possibilities' ? 12 : 6.5, underGlow(c), 'rgba(6,9,18,0.85)')
        sp.fontWeight = '600'
        sp.padding = 3
        sp.borderWidth = 0.5
        sp.borderRadius = 4
        sp.borderColor = underGlow(c, 0.22)
        sp.material.depthTest = false
        sp.renderOrder = 10
        sp.position.y = g.labelY
        return sp
      }
      if (g.kind === 'pole') {
        const grp = new THREE.Group()
        const name = sprite(g.label, phone ? 13 : 7, underGlow(g.color), 'rgba(6,9,18,0.85)')
        name.fontWeight = '600'
        name.padding = 3
        name.borderWidth = 0.5
        name.borderRadius = 4
        name.borderColor = underGlow(g.color, 0.22)
        name.material.depthTest = false
        name.renderOrder = 10
        name.position.y = phone ? 24 : 16
        grp.add(name)
        if (g.summary) {
          const sub = sprite(g.summary, phone ? 9 : 4.2, '#aab3c5', 'rgba(6,9,18,0.7)')
          sub.position.y = phone ? -17 : -11
          grp.add(sub)
        }
        return grp
      }
      if (g.kind === 'cmpBin') return null
      if (g.kind === 'laneHead') {
        const sp = sprite(g.label, 4.4, dim(g.color, 0.9))
        sp.position.x = -8 - g.label.length * 1.2
        return sp
      }
      if (g.kind === 'lane') {
        if (!g.label) return null
        const sp = sprite(g.label, 3.6, g.trap ? '#ff8a95' : '#aab3c5')
        sp.position.y = g.trap ? 5 : -6
        return sp
      }
      if (g.kind === 'bundle') {
        // Name the strands where they end, at the horizon.
        if (view !== 'strands' || g.b.depth !== tree.steps.length - 1) return null
        const sp = sprite(`${ARCHETYPES[g.b.archetype].name} · ${Math.round(g.b.share * 100)}%`, 4.2, dim(ARCHETYPES[g.b.archetype].color, Math.max(0.6, g.bright)))
        sp.position.x = 34
        sp.position.y = g.labelDy ?? 0
        return sp
      }
      if (g.kind === 'channel' || g.kind === 'hex') return null
      if (g.kind === 'axis') return sprite(g.label, phone && (view === 'terrain' || view === 'compare') ? 10 : 5, g.dim ? '#7f8aa3' : '#aab3c5')
      if (g.kind === 'driver') {
        const sp = sprite(g.label, 3.2, dim(g.color, 0.85))
        sp.position.y = 5
        return sp
      }
      if (g.pivot) {
        const ev = g.n.event.label
        const sp = sprite(ev.length > 26 ? ev.slice(0, 25) + '…' : ev, 3.4, g.n.id === pivotId ? '#ffe9a8' : '#c9d0de', 'rgba(20,24,38,0.7)')
        sp.position.y = -7
        return sp
      }
      const n = g.n
      const isSel = n.id === selected
      const isFocus = n.id === focus
      if (n.depth === 1 && n.direction != null && !isSel && !isFocus && view !== 'strands' && view !== 'all') {
        const c = DIR_COLORS[n.direction % DIR_COLORS.length]
        // In the fractal the name shares its label with how far a 1% edge travels from here.
        const a = g.sens?.final
        const edge = a == null ? '' : phone ? `\n1% → ${a.toFixed(1)}%` : `\n1% edge ${edgeWord(a)}`
        const sp = sprite(`▸ ${tree.directions[n.direction]}${edge}`, phone && view === 'fractal' ? 11 : 4.6, underGlow(c), 'rgba(6,9,18,0.82)')
        sp.padding = 2
        sp.borderRadius = 3
        sp.material.depthTest = false
        sp.renderOrder = 9
        // In the radial map, push the name outward along its wedge so neighbours don't collide.
        const len = Math.hypot(g.x, g.y)
        if (view === 'radial' && len > 0) sp.position.set((g.x / len) * 16, (g.y / len) * 16, 0)
        else sp.position.y = 9
        return sp
      }
      if (g.sens && !isSel) {
        const a = g.sens.final
        const c = a >= 1.6 ? '#ffb057' : a <= 0.8 ? '#5eead4' : '#c9d0de'
        const sp = sprite(phone ? `${g.hinge ? '⚡ ' : ''}1% → ${a.toFixed(1)}%` : `${g.hinge ? '⚡ ' : ''}1% edge ${edgeWord(a)}`, phone ? 11 : 4.2, underGlow(c), 'rgba(6,9,18,0.88)')
        sp.padding = 2
        sp.borderRadius = 3
        sp.borderWidth = 0.4
        sp.borderColor = underGlow(c, 0.3)
        sp.material.depthTest = false
        sp.renderOrder = 9
        sp.position.y = 9
        return sp
      }
      if (g.hinge && !isSel) {
        const small = phone && view === 'fractal'
        const sp = sprite(small ? '⚡' : `⚡ ${g.hingeWord ?? 'Hinge'} · ${g.hinge.label}`, small ? 8 : 4.2, underGlow('#ffe2a0'), 'rgba(6,9,18,0.88)')
        sp.padding = 2
        sp.borderRadius = 3
        sp.borderWidth = 0.4
        sp.borderColor = underGlow('#ffc53d', 0.25)
        sp.material.depthTest = false
        sp.renderOrder = 9
        sp.position.y = 9
        return sp
      }
      if (!isSel && !isFocus && !n.forked) return null
      const text = n.forked && !isSel && !isFocus ? '◆ what-if' : n.depth === 0 ? 'Now' : `${tree.labels[n.depth]} · ${n.event.label}`
      const sp = sprite(text, isSel ? 5 : 4, isSel ? underGlow('#ffffff') : n.forked ? '#e3c8ff' : '#c9d0de', isSel ? 'rgba(6,9,18,0.88)' : null)
      // Lift the selected label clear of its glowing star and draw it on top, so the bloom doesn't swallow it.
      if (isSel) {
        sp.padding = 3
        sp.borderRadius = 4
        sp.material.depthTest = false
        sp.renderOrder = 10
      }
      sp.position.y = isSel ? 13 : 9
      return sp
    },
    [selected, focus, tree, view, webLit, pivotId, phone]
  )

  const nodeLabel = useCallback(
    (g) => {
      if (view === 'web') {
        const what = {
          variable: 'A variable you set. Green links raise an event\'s odds; red links lower them.',
          event: `An event. ${Math.round((g.weight ?? 0) * 100)}% chance at a typical step in this scenario.`,
          trap: g.active ? 'A delayed trap, ACTIVE with your current settings.' : 'A delayed trap, not active with your current settings.',
          state: 'A state that events push up or down.',
          archetype: 'An outcome archetype.',
        }[g.kind]
        return `<div class="tip"><b>${esc(g.label)}</b><br>${esc(what)}<br><span style="color:#7f8aa3">Click to trace what it drives and what drives it</span></div>`
      }
      if (g.kind === 'cluster' || g.kind === 'laneHead') {
        const a = ARCHETYPES[g.archetype]
        return `<div class="tip"><b style="color:${a.color}">${esc(a.name)}</b><br>${g.count.toLocaleString()} realities · ${pct(g.share)} of this map<br>
          <span style="color:#7f8aa3">Click to see its most likely reality</span></div>`
      }
      if (g.kind === 'lane') {
        const a = ARCHETYPES[g.lane]
        return `<div class="tip"><b>${esc(g.full)}</b> at ${esc(g.when)}<br>
          ${g.trap ? 'A delayed trap that springs' : 'Happens'} in ${pct(g.rel)} of <span style="color:${a.color}">${esc(a.name)}</span> realities<br>
          <span style="color:#7f8aa3">Click to see the most likely reality with it</span></div>`
      }
      if (g.kind === 'bar' && g.b.archetype === 'origin') return '<b>Where every reality begins</b>'
      if (g.kind === 'dirLane') {
        return `<div class="tip"><b style="color:${DIR_COLORS[g.direction % DIR_COLORS.length]}">${esc(g.label)}</b><br>Every reality in this band follows this direction<br><span style="color:#7f8aa3">Click to see it on the right</span></div>`
      }
      if (g.kind === 'story') {
        const sg = g.seg
        if (!sg.parent) return '<div class="tip"><b>Where every storyline starts</b></div>'
        const tail = sg.children.length ? `Splits into ${sg.children.length} storylines` : `Ends ${esc(ARCHETYPES[sg.top].name)} ${pct(sg.mix[sg.top])} of the time · ${pct(sg.good)} end well for you`
        return `<div class="tip"><b>${pct(sg.p)} of futures</b> follow this · ${sg.leaves.length.toLocaleString()} realities<br>${tail}<br><span style="color:#7f8aa3">Click to isolate them, then switch layouts to look closer</span></div>`
      }
      if (g.kind === 'cliff') {
        const c = g.cliff
        return `<div class="tip"><b style="color:#ff8a95">A cliff</b><br>${c.axis === 'x' ? `Past about ${c.pressure.toFixed(1)} outside shocks` : `Once stress peaks above about ${c.peak.toFixed(0)}`}, the score drops from ${c.top.toFixed(0)} to ${c.bottom.toFixed(0)}<br>${c.count} realities fall below the line here<br><span style="color:#7f8aa3">Click to isolate them</span></div>`
      }
      if (g.kind === 'mmNow') return '<div class="tip"><b>Now</b><br>Where every reality begins</div>'
      if (g.kind === 'mmDir') {
        return `<div class="tip"><b style="color:${g.color}">${esc(g.label)}</b><br>One of your directions. Its links show which events it makes more or less likely<br><span style="color:#7f8aa3">Click to light only its links</span></div>`
      }
      if (g.kind === 'mmOut') {
        return `<div class="tip"><b style="color:${g.color}">${esc(g.label)}</b><br>How ${pct(g.share)} of realities end<br><span style="color:#7f8aa3">Click to light the events that lead here</span></div>`
      }
      if (g.kind === 'mmEvent') {
        const ls = treeData?.links ?? []
        const nm = (x) => (typeof x === 'object' ? x.label : x)
        const into = ls.filter((l) => (l.target?.id ?? l.target) === g.id && l.why !== 'start').map((l) => nm(l.source))
        const outOf = ls.filter((l) => (l.source?.id ?? l.source) === g.id).map((l) => nm(l.target))
        return `<div class="tip"><b>${esc(g.label)}</b><br>Happens in ${pct(g.e.share)} of realities · usually around ${esc(timeLabel(g.e.tWhen))}<br>
          ${into.length ? `<span style="color:#7f8aa3">Shaped by:</span> ${into.slice(0, 4).map(esc).join(' · ')}<br>` : ''}
          ${outOf.length ? `<span style="color:#7f8aa3">Leads to:</span> ${outOf.slice(0, 5).map(esc).join(' · ')}<br>` : ''}
          <span style="color:#7f8aa3">Click to light only its causes and consequences</span></div>`
      }
      if (g.kind === 'driver') {
        return `<div class="tip"><b style="color:${g.color}">${esc(g.label)}</b> · ${esc(g.group)}<br>
          ${g.choice ? `Set to ${esc(g.choice)}` : `Set to ${g.value} of 100`}<br><span style="color:#7f8aa3">A root driver: it shapes which events happen below the waist</span></div>`
      }
      if (g.kind === 'axis') return ''
      if (g.kind === 'pole') {
        if (!g.dirId) return `<div class="tip"><b style="color:${g.color}">${esc(g.label)}</b><br>Endings nearer this pole lean toward ${esc(g.summary)}</div>`
        const rows = ARCHETYPE_ORDER.filter((a) => g.byArchetype[a])
          .map((a) => `<span style="color:${ARCHETYPES[a].color}">${ARCHETYPES[a].name} ${pct(g.byArchetype[a])}</span>`)
          .join('<br>')
        return `<div class="tip"><b style="color:${g.color}">${esc(g.label)}</b><br>${rows}<br><span style="color:#7f8aa3">Click to look at this direction alone</span></div>`
      }
      if (g.kind === 'cmpBin') {
        const a = ARCHETYPES[g.archetype]
        const lean = g.aff
          .map((x, i) => [x, i])
          .sort((x, y) => y[0] - x[0])
          .map(([x, i]) => `<span style="color:${DIR_COLORS[i % DIR_COLORS.length]}">${esc(tree.directions[i])} ${Math.round(x * 100)}%</span>`)
          .join(' · ')
        return `<div class="tip"><b style="color:${a.color}">${esc(a.name)}</b> · ${esc(metric)} about ×${g.wealth.toFixed(1)}<br>
          ${g.count.toLocaleString()} realities · ${pct(g.share)} of this map<br>Which direction it comes from (as if equally favoured): ${lean}<br>
          <span style="color:#7f8aa3">Click to see its most likely reality</span></div>`
      }
      if (g.kind === 'combLabel') return `<div class="tip"><b style="color:${ARCHETYPES[g.archetype].color}">${esc(g.label)}</b><br><span style="color:#7f8aa3">Click to see its most likely reality</span></div>`
      if (g.kind === 'hex') {
        const tot = Object.values(g.mix).reduce((a, b) => a + b, 0)
        const mixRows = ARCHETYPE_ORDER.filter((a) => g.mix[a])
          .sort((a, b) => g.mix[b] - g.mix[a])
          .slice(0, 3)
          .map((a) => `<span style="color:${ARCHETYPES[a].color}">${ARCHETYPES[a].name} ${pct(g.mix[a] / tot)}</span>`)
          .join(' · ')
        const dirRows = tree.directions.length
          ? '<br>' +
            Object.entries(g.dirs)
              .sort((a, b) => b[1] - a[1])
              .map(([d, p]) => `<span style="color:${DIR_COLORS[d % DIR_COLORS.length]}">${esc(tree.directions[d])} ${pct(p / tot)}</span>`)
              .join(' · ')
          : ''
        return `<div class="tip"><b>${g.count.toLocaleString()} similar ${g.count === 1 ? 'reality' : 'realities'}</b> · ${pct(g.share)} of this map<br>${mixRows}${dirRows}<br><span style="color:#7f8aa3">Typical: ${metric.toLowerCase()} ×${g.top.state.wealth.toFixed(1)}, fulfilment ${g.top.state.fulfil.toFixed(0)}, stress ${g.top.state.stress.toFixed(0)} · click to look here</span></div>`
      }
      if (g.kind === 'channel') {
        const a = ARCHETYPES[g.archetype]
        return `<div class="tip"><b>A channel</b> around ${esc(timeLabel(g.when))}<br>${pct(g.share)} of runs pass through here; most go on to <span style="color:${a.color}">${esc(a.name)}</span><br>
          <span style="color:#7f8aa3">Click to see a likely reality near here</span></div>`
      }
      if (g.kind === 'bundle' || g.kind === 'bar') {
        const a = ARCHETYPES[g.b.archetype]
        return `<div class="tip"><b style="color:${a.color}">${esc(a.name)}</b> at ${esc(tree.labels[g.b.depth])}<br>
          ${g.b.count.toLocaleString()} ${g.b.count === 1 ? 'reality' : 'realities'} · ${pct(g.b.share)} of this map<br>
          <span style="color:#7f8aa3">${view === 'strands' ? (g.id === strandId ? 'Click again to show the whole map' : 'Click to light up every reality that passes through here') : 'Click to see its most likely reality'}</span></div>`
      }
      const n = g.n
      const a = ARCHETYPES[n.archetype]
      if (n.depth === 0) return '<b>Now</b><br>Where every reality begins'
      const extra = g.pivot
        ? '<br><span style="color:#e3c8ff">A first move at the waist: click to light only the futures that follow it</span>'
        : g.hinge
        ? `<br><span style="color:#ffe2a0">⚡ A hinge: what happens next swings the odds of how this ends by ${Math.round(g.hinge.score * 100)} points</span>`
        : g.dead
          ? '<br><span style="color:#ff8a95">A dead end: this reality collapses and branches no further</span>'
          : ''
      return `<div class="tip"><b>${esc(tree.labels[n.depth])}</b> · ${esc(n.event.label)}<br>
        <span style="color:${a.color}">● ${esc(a.name)}</span><br>
        ${esc(words.metric)} ×${n.state.wealth.toFixed(1)} · Fulfilment ${n.state.fulfil.toFixed(0)} · Stress ${n.state.stress.toFixed(0)}<br>
        <span style="color:#ffe2a0">For you: ${n.score.toFixed(0)}/100</span>${n.strain ? ' · <span style="color:#ff8a95">⚠ running hot</span>' : ''}<br>
        This step: ${pct(n.stepP)} likely${extra}${n.notes.length ? `<br><span style="color:#ff8a95">⚠ ${esc(n.notes[0].label)}</span>` : ''}</div>`
    },
    [tree, view, words, metric, treeData]
  )

  const webNodeColorFn = useCallback((g) => (webLit && !webLit.has(g.id) ? dim(webNodeColor(g), 0.15) : webNodeColor(g)), [webLit])
  const webLinkLit = (l) => !webLit || (webLit.has(l.source.id ?? l.source) && webLit.has(l.target.id ?? l.target))
  const webLinkColor = (l) => {
    const c = l.trap ? WEB_COLORS.trapLink : l.sign > 0 ? WEB_COLORS.up : WEB_COLORS.down
    return webLinkLit(l) ? c : dim(c, 0.12)
  }

  // Panel widths actually used: never squeeze the map below MIN_MAP.
  const lw = phone ? 0 : showVars ? Math.min(leftW, Math.max(LEFT.min, W - MIN_MAP - (showDetails ? RIGHT.min : 0))) : 0
  const rw = phone ? 0 : showDetails ? Math.min(rightW, Math.max(RIGHT.min, W - MIN_MAP - lw)) : 0
  const graphW = Math.max(MIN_MAP, size.w - (lw + rw) * ui)
  const mapOnly = !showVars && !showDetails

  // Refit the camera when the map area changes size a lot (e.g. a panel opens or closes).
  const lastW = useRef(graphW)
  useEffect(() => {
    if (Math.abs(graphW - lastW.current) < 120) return
    lastW.current = graphW
    const id = setTimeout(() => fgRef.current?.zoomToFit(500, 30), 60)
    return () => clearTimeout(id)
  }, [graphW])

  const toggleMapOnly = () => {
    const show = mapOnly
    setShowVars(show)
    setShowDetails(show)
  }

  const accountChip = accountsAvailable ? (
            <button
              className={showAccount ? 'chip account on' : 'chip account'}
              onClick={() => { setShowSaved(false); setMoreOpen(false); user ? setShowAccount((o) => !o) : onSignIn('open') }}
              aria-expanded={showAccount}
              title={user ? `${env ? env.name : 'Not saved to your account'} · ${user.email}` : 'Keep your work in an account, on any device'}
            >
              {user ? (
                <>
                  <i className={`sync-dot ${env ? sync : 'off'}`} aria-hidden="true" />
                  {env ? env.name : 'Not saved'}
                </>
              ) : (
                'Sign up or log in'
              )}
            </button>
  ) : null

  return (
    <div className={`${phone ? 'app phone' : 'app'}${envView ? ' env-view' : ''}`} style={phone ? undefined : { gridTemplateColumns: `${lw * ui}px 1fr ${rw * ui}px` }}>
      {showVars ? (
        <VariablesPanel
          guest={user === null}
          weights={weights}
          view={view}
          onView={(v) => {
            pickedAt.current = performance.now()
            setView(v)
            if (phone) setShowVars(false)
          }}
          values={editingVars}
          onChange={setVar}
          groups={words.groups}
          words={words}
          scenario={scenario}
          onScenario={setScenario}
          realities={tree.leaves}
          phone={phone}
          editingFork={
            editingFork && forks[editingFork] && tree.nodes[editingFork]
              ? { ...tree.nodes[editingFork], label: tree.labels[tree.nodes[editingFork].depth] }
              : null
          }
          horizon={horizon}
          milestones={scenario.milestones ?? []}
          onMilestones={(f) => onScenarioMilestones(f)}
          onHorizon={(h) => {
            setHorizon(h)
            setSprout({ root: 'r', depth: 0 })
            fitOnStop.current = true
          }}
          onStopEditing={() => setEditingFork(null)}
          onHide={() => setShowVars(false)}
          onReset={() => setVars((v) => ({ ...v, ...defaultVars(), ...Object.fromEntries(words.vars.map((x) => [x.key, x.def])) }))}
          save={saveBar}
        />
      ) : (
        <div />
      )}

      <main className="stage">
        <ForceGraph3D
          ref={fgRef}
          width={graphW}
          height={size.h}
          graphData={graphData}
          backgroundColor={BG}
          showNavInfo={false}
          nodeId="id"
          nodeLabel={nodeLabel}
          nodeVal={(g) => (view === 'web' ? (g.kind === 'event' ? 1 + (g.weight ?? 0) * 60 : 3) : g.val)}
          nodeRelSize={2.4}
          nodeColor={view === 'web' ? webNodeColorFn : view === 'hourglass' ? hgNodeColor : (g) => g.color}
          nodeOpacity={0.95}
          nodeResolution={phone ? 8 : 12}
          nodeThreeObject={nodeThreeObject}
          nodeThreeObjectExtend
          linkColor={view === 'web' ? webLinkColor : view === 'hourglass' ? hgLinkColor : (l) => l.color}
          linkOpacity={view === 'web' ? 0.6 : 0.55}
          linkWidth={view === 'web' ? (l) => Math.min(3, 0.3 + l.strength * 14) : (l) => l.width}
          linkResolution={5}
          linkDirectionalParticles={view === 'web' ? (l) => (webLinkLit(l) && webLit ? 2 : 0) : 0}
          linkDirectionalArrowLength={0}
          linkDirectionalArrowRelPos={0.94}
          linkCurvature={view === 'compare' ? 0.28 : 0}
          linkLabel={undefined}
          linkDirectionalParticleWidth={1.4}
          dagMode={view === 'web' ? 'lr' : undefined}
          dagLevelDistance={view === 'web' ? 85 : undefined}
          enableNodeDrag={view === 'web'}
          onNodeClick={onNodeClick}
          onNodeHover={(g) => view === 'hourglass' && setHoverId(g?.kind === 'reality' ? g.id : null)}
          onBackgroundClick={() => (view === 'web' ? setWebFocus(null) : setSelectedId(focus))}
          d3AlphaDecay={view === 'web' ? 0.03 : 0.05}
          cooldownTicks={Infinity}
          cooldownTime={view === 'web' ? 4000 : 1200}
          onEngineStop={() => {
            if (!fitOnStop.current) return
            // Still growing out of Now: the end of the growing does the fit.
            if (sprout.depth < tree.steps.length - 1) return
            fitOnStop.current = false
            fitRef.current()
          }}
        />

        {envView && env && (
          <EnvHeader
            env={env}
            scenario={scenario}
            horizon={horizon}
            phone={phone}
            inputsOpen={showVars}
            lenses={scenario.composite?.groups ? <ReadAs scenario={scenario} onScenario={setScenario} compact /> : <div className="read-as compact"><small className="sc-sub">Kind of decision</small><span className="small">{words.type.name}</span></div>}
            onRename={(name) => renameEnv(env.id, name)}
            onHorizon={(h) => {
              setHorizon(h)
              setSprout({ root: 'r', depth: 0 })
              fitOnStop.current = true
            }}
            onScenario={setScenario}
            onInputs={() => (showVars ? setShowVars(false) : openVars())}
            onWorkspace={(page) => {
              setEnvView(false)
              openWorkspace({ page })
            }}
            onMap={() => setEnvView(false)}
          />
        )}
        <header className="topbar">
          {!showVars && !phone && !envView && (
            <button className="chip" onClick={openVars}>
              ☰ Variables
            </button>
          )}
          {backTo && (
            <button className="chip back" onClick={goBack} title={`Back to ${backTo} (Esc)`}>
              ← Back
            </button>
          )}
          {!phone && !envView && (
            <button className={showSaved ? 'chip star on' : 'chip star'} onClick={() => { setShowAccount(false); setShowSaved((o) => !o) }} aria-expanded={showSaved} title="Realities and sets you saved, and your plans">
              ★ Saved{savedItems.length ? ` · ${savedItems.length}` : ''}
            </button>
          )}
          {!phone && hasWorkspace && !envView && (
            <button className="chip workspace-chip" onClick={() => { setShowSaved(false); setShowAccount(false); openWorkspace() }} title="Your plans, saved realities and environments">
              ▦ Workspace
            </button>
          )}
          {!phone && accountChip}
          <nav className="trail" aria-label="Where you are in the tree">
            {pathTo(tree, focus).map((id, i) => (
              <span key={id}>
                {i > 0 && <span className="sep">›</span>}
                <button
                  className={id === focus ? 'crumb current' : 'crumb'}
                  title={tree.nodes[id].event?.label ?? 'Now'}
                  onClick={() => drillTo(id)}
                >
                  {tree.labels[tree.nodes[id].depth]}
                </button>
              </span>
            ))}
          </nav>
          {tree.directions.length > 0 && (
            <nav className="dir-chips" aria-label="Directions you are weighing">
              <button className={focus === tree.rootId ? 'on' : ''} onClick={() => drillTo(tree.rootId)} title="Every direction together">
                All
              </button>
              {tree.directions.map((d, i) => {
                const id = `${tree.rootId}.${i}`
                const on = pathTo(tree, focus).includes(id)
                return (
                  <button
                    key={id}
                    className={on ? 'on' : ''}
                    style={{ '--d': DIR_COLORS[i % DIR_COLORS.length] }}
                    onClick={() => drillTo(id)}
                    title={`Show only the realities that follow ${d}`}
                  >
                    <i />
                    <span>{d}</span>
                  </button>
                )
              })}
            </nav>
          )}
          <div className={phone && !moreOpen ? 'toggles folded' : 'toggles'} role={phone ? 'dialog' : undefined} aria-label={phone ? 'More' : undefined}>
            {phone && (
              <div className="more-head">
                <b>More</b>
                <button className="icon" onClick={() => setMoreOpen(false)} aria-label="Close">
                  ✕
                </button>
              </div>
            )}
            {phone && (
              <div className="more-row">
                {accountChip}
                <button className={showSaved ? 'chip star on' : 'chip star'} onClick={() => { setMoreOpen(false); setShowAccount(false); setShowSaved(true) }}>
                  ★ Saved{savedItems.length ? ` · ${savedItems.length}` : ''}
                </button>
              </div>
            )}
            <label className="chip select layout" title="Pick a question and the map switches to the layout that answers it">
              Asking:
              <select value={question === 'auto' ? 'auto' : (VIEW_QUESTION[view] ?? question)} onChange={(e) => askQuestion(e.target.value)}>
                <option value="auto">Pick for me</option>
                {Object.entries(QUESTIONS).map(([id, q]) => (
                  <option key={id} value={id}>
                    {q}
                  </option>
                ))}
              </select>
            </label>
            <label className="chip select layout" title={VIEWS.find(([k]) => k === view)?.[2]}>
              Layout:
              <select value={view} onChange={(e) => setView(e.target.value)}>
                {['3D maps', 'Diagrams'].map((grp) => (
                  <optgroup key={grp} label={grp}>
                    {VIEWS.filter((x) => x[3] === grp).map(([key, name]) => (
                      <option key={key} value={key}>
                        {name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <div className="chip seg" role="group" aria-label="Realities on the map" title="How many realities to grow and draw. Fewer is easier to read; 1,000 shows the full spread.">
              Realities:
              {REALITY_COUNTS.map((c) => (
                <button key={c} className={(scenario.count ?? 1000) === c ? 'on' : ''} disabled={Boolean(editingFork)} onClick={() => setScenario((sc) => ({ ...sc, count: c }))}>
                  {c.toLocaleString()}
                </button>
              ))}
              {!REALITY_COUNTS.includes(scenario.count ?? 1000) && (
                <button className="on" title="Your custom number. Change it under Realities on the map in the Variables panel.">
                  {(scenario.count ?? 1000).toLocaleString()}
                </button>
              )}
            </div>
            {DEPTH_VIEWS.includes(view) && (
              <label className="chip select" title="What the depth axis shows">
                Depth:
                <select value={zMode} onChange={(e) => setZMode(e.target.value)}>
                  {Object.entries(Z_MODES).map(([key, z]) => (
                    <option key={key} value={key}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button className="chip" onClick={reroll} title="Same variables, different luck">
              ↻ Reroll fate · world #{seed}
            </button>
            {!phone && (
              <button className="chip" onClick={toggleMapOnly} title={mapOnly ? 'Bring back both panels' : 'Hide both panels and give the map the whole window'}>
                {mapOnly ? '⤡ Show panels' : '⤢ Map only'}
              </button>
            )}
            {!showDetails && !mapOnly && !phone && (
              <button className="chip" onClick={openDetails}>
                Details ‹
              </button>
            )}
          </div>
        </header>

        {view === 'hourglass' && treeData?.slices && (
          <div className="slice-card">
            <div className="slice-head">
              <b>Time slice</b>
              <span>{sliceD == null ? 'All moments' : treeData.sliceLabels[sliceD]}</span>
            </div>
            <input
              type="range"
              min={0}
              max={Object.keys(treeData.slices).length}
              step={1}
              value={sliceD == null ? 0 : Object.keys(treeData.slices).map(Number).sort((a, b) => a - b).indexOf(sliceD) + 1}
              onChange={(e) => {
                const ds = Object.keys(treeData.slices).map(Number).sort((a, b) => a - b)
                const i = Number(e.target.value)
                setSliceD(i === 0 ? null : ds[i - 1])
              }}
              aria-label="Time slice"
            />
            {sliceD != null && (
              <svg viewBox="-110 -110 220 220" className="radar" role="img" aria-label={`Every reality at ${treeData.sliceLabels[sliceD]}, by theme and distance from the likely middle`}>
                {[0.33, 0.66, 1].map((r) => (
                  <circle key={r} r={r * 92} fill="none" stroke="#2c3350" />
                ))}
                {treeData.lenses.map((l) => (
                  <g key={l.id}>
                    <line x1={0} y1={0} x2={92 * Math.cos(l.angle - Math.PI / 4)} y2={92 * Math.sin(l.angle - Math.PI / 4)} stroke="#2c3350" />
                    <text x={102 * Math.cos(l.angle)} y={102 * Math.sin(l.angle) + 3} textAnchor="middle" className="radar-label">
                      {l.name}
                    </text>
                  </g>
                ))}
                {treeData.slices[sliceD].map((d) => (
                  <circle
                    key={d.id}
                    cx={d.fr * 92 * Math.cos(d.a)}
                    cy={d.fr * 92 * Math.sin(d.a)}
                    r={1 + d.rel * 3.5}
                    fill={d.color}
                    opacity={0.25 + 0.75 * d.rel}
                    onClick={() => setSelectedId(d.id)}
                    style={{ cursor: 'pointer' }}
                  />
                ))}
              </svg>
            )}
            <small>{sliceD == null ? 'Slide to isolate one ring and see it flat.' : 'Centre = the likely middle · rim = disruption. Click a dot.'}</small>
          </div>
        )}
        {effects && (
          <div className="effects-card">
            <h4>What matters before and after ◆ {effects.milestone.label || MILESTONE_KINDS[effects.milestone.kind]?.name}</h4>
            <div className="effects-key">
              <span><i className="before" /> before it</span>
              <span><i className="after" /> at the horizon</span>
            </div>
            {effects.rows.map((r) => (
              <div className="effects-row" key={r.key}>
                <span className="effects-name">{r.label}</span>
                <span className="effects-bars">
                  <i className="before" style={{ width: `${r.before * 100}%` }} />
                  <i className="after" style={{ width: `${r.after * 100}%` }} />
                </span>
              </div>
            ))}
            <small>A short purple bar with a long gold one: it matters later. Long purple, short gold: the milestone washes it out.</small>
          </div>
        )}
        {live && (
          <div className="isolate-bar" role="status">
            <span>
              Isolated: <b>{tree.leaves.toLocaleString()}</b> of {fullTree.leaves.toLocaleString()} realities · {live.labels.join(' › ')}
            </span>
            {(() => {
              const goal = { kind: 'set', ids: live.ids, label: live.labels.join(' › ') }
              const on = Boolean(savedFor(goal))
              return (
                <button className={on ? 'chip star on' : 'chip star'} onClick={() => toggleSave(goal)} title={on ? 'Saved' : 'Save these realities to come back to'}>
                  {on ? '★ Saved' : '☆ Save'}
                </button>
              )
            })()}
            <button className="chip" onClick={showAll}>
              Show all
            </button>
          </div>
        )}
        {card && (
          <section className={cardOpen ? 'answer-card' : 'answer-card folded'} aria-live="polite">
            <button className="answer-q" onClick={() => setCardOpen((o) => !o)} aria-expanded={cardOpen} title={cardOpen ? 'Fold the answer' : 'Open the answer'}>
              <span>{card.q}</span>
              <i>{cardOpen ? '–' : '+'}</i>
            </button>
            <p className="answer-head">{card.head}</p>
            {cardOpen && (
              <>
                {card.lines.map((l) => (
                  <p key={l} className="answer-line">{l}</p>
                ))}
                {focus !== tree.rootId && <p className="answer-scope">Within the branch you're in. Press Back or Esc to go back up.</p>}
                {card.isolate && (
                  <span className="answer-row">
                    <button className="chip answer-go isolate" onClick={() => isolateSet(card.isolate.ids, card.isolate.label)}>
                      {card.isolate.button ?? `Isolate these ${card.isolate.ids.length.toLocaleString()}`} →
                    </button>
                    {(() => {
                      const goal = { kind: 'set', ids: card.isolate.ids, label: card.isolate.label }
                      const on = Boolean(savedFor(goal))
                      return (
                        <button className={on ? 'chip star on' : 'chip star'} onClick={() => toggleSave(goal)} title="Save these realities to come back to">
                          {on ? '★ Saved' : '☆ Save'}
                        </button>
                      )
                    })()}
                  </span>
                )}
                {card.target && tree.nodes[card.target.id] && (
                  <button
                    className="chip answer-go"
                    onClick={() => {
                      setSelectedId(card.target.id)
                      openDetails()
                    }}
                  >
                    {card.target.label} →
                  </button>
                )}
              </>
            )}
          </section>
        )}
        {view === 'web' ? (
          <div className="legend">
            {[
              [WEB_COLORS.variable, 'Your variables'],
              [WEB_COLORS.event, 'Events (size = odds)'],
              [WEB_COLORS.trap, 'Delayed traps (bright = active)'],
              [WEB_COLORS.state, 'States'],
            ].map(([c, t]) => (
              <span key={t}>
                <i style={{ background: c, boxShadow: `0 0 8px ${c}` }} />
                {t}
              </span>
            ))}
            <span className="hint">
              Green link = raises · red = lowers · purple = trap · click a node to trace its ripple effects
            </span>
          </div>
        ) : (
          <div className="legend">
            {showKinds && !phone && <ClassKey onClose={() => setShowKinds(false)} />}
            {ARCHETYPE_ORDER.map((a) => (
              <button
                key={a}
                className="legend-item"
                title={`Isolate the realities that end ${ARCHETYPES[a].name}`}
                onClick={() => isolateSet(Object.values(tree.nodes).filter((n) => !n.children.length && n.archetype === a).map((n) => n.id), `ends ${ARCHETYPES[a].name}`)}
              >
                <i style={{ background: ARCHETYPES[a].color, boxShadow: `0 0 8px ${ARCHETYPES[a].color}` }} />
                {ARCHETYPES[a].name}
              </button>
            ))}
            {!showKinds && !phone && (
              <button className="legend-item kinds" onClick={() => setShowKinds(true)} title="Each step is a decision, an action, an opportunity, an outside event or an emergent outcome">
                ◆ Kinds of step
              </button>
            )}
            <span className="hint">
              {view === 'possibilities'
                ? 'Each dot is one ending · near the core = likely and steady · outer shell = long shots and wild swings · each band is one kind of ending · click a dot or a name'
                : view === 'compare'
                ? treeData?.compare === 'directions'
                  ? 'Each star is a kind of ending · it sits nearest the direction that makes it likelier · height = upside · size = how common · click a pole to look at one direction'
                  : treeData?.fromDirection
                    ? 'Directions can only be compared from Now: go back up to see them side by side · meanwhile, the trade-off between upside and wellbeing'
                    : 'Add two or more directions to compare them head to head · meanwhile, the trade-off: left leans to upside, right to wellbeing, higher is better on both'
                : view === 'honeycomb'
                ? 'One cell per reality, no gaps · wedge size = how many realities end that way · brightness = how likely each is · likeliest at the centre · click a cell'
                : view === 'mindmap'
                ? 'Your futures clustered into storylines · % = share of futures on each branch · click a storyline to isolate it, then switch layouts to trace it'
                : view === 'terrain'
                ? 'Across = shocks from outside · into the map = how hot it ran · height and colour = score for you · gold frame = the ends-well line · click a cliff to isolate it'
                : view === 'hexagon'
                ? 'Each facet = similar endings · neighbours are near-identical realities · the facet you look at opens up · click a facet to look there'
                : view === 'fractal'
                  ? 'The same branching rule at every scale · drill into any branch and it looks like the whole · ⚡ tipping points split the odds hardest'
                  : view === 'coral'
                  ? 'Branches stay bundled when little changes · ⚡ hinges are where the odds snap · dark red tips are dead ends · click any reality'
                  : view === 'braid'
                    ? 'Each stream is a crowd of runs moving together · it splits when their luck diverges and merges when it converges · thicker = more runs · click a stream'
                    : view === 'hourglass'
                      ? 'Drivers above, Now at the waist, futures below · near the axis = likely, rim = disruption · angle = theme · hover an ending to trace it, click a first move to pivot'
                      : view === 'strands'
                ? strandId
                  ? 'Lit: every reality that passes through the dot you clicked, where it came from and where it goes · click the dot again, or another, to change'
                  : 'Strand thickness = share of realities · click a dot to light up every reality that passes through it'
                : view === 'radial'
                  ? 'Now at the centre · each ring is a point in time · wedge width and brightness = probability · click any reality'
                  : view === 'galaxy'
                    ? 'Each constellation is one kind of ending · bright stars are likely, faint outliers are rare · click a star or a name'
                    : view === 'river'
                      ? 'Band width = share of realities · follow a colour to see where it flows next · click a bar to see its most likely reality'
                      : view === 'lanes'
                        ? 'One lane per kind of ending · the events that most often lead there, with traps in red · click any event'
                        : view === 'cone'
                  ? 'The cone holds the middle 80% of realities at each step · gold = best case, blue = most likely, red = worst case · click a dot to see that reality'
                  : 'Brightness and thickness = probability · click twice to drill in · Esc to go up'}
            </span>
          </div>
        )}
      </main>

      {showDetails && envView && envTab !== 'reality' ? (
        <EnvSide
          tab={envTab}
          onTab={setEnvTab}
          items={savedItems}
          picked={picked}
          onPick={pickItem}
          onUpdate={updateItem}
          onRemove={removeItem}
          onRestore={(it, i) => setSavedItems((list) => [...list.slice(0, i), it, ...list.slice(i)])}
          onOpenPlan={(x) => {
            setEnvView(false)
            openWorkspace({ page: 'plans', plan: { envId: env.id, itemId: x.it.id, type: x.type } })
          }}
          onHide={() => setShowDetails(false)}
        />
      ) : showDetails && view === 'web' ? (
        <FactorPanel web={web} id={webFocus} onSelect={setWebFocus} onHide={() => setShowDetails(false)} />
      ) : showDetails ? (
      <RealityPanel
        composite={scenario.composite}
        sameTraits={(scenario.directions ?? []).every((d) => !Object.values(d.traits ?? {}).some((x) => x !== 50))}
        metric={words.metric}
        onHide={() => setShowDetails(false)}
        seed={seed}
        tree={tree}
        nodeId={selected}
        focusId={focus}
        onSelect={setSelectedId}
        onDrill={drillTo}
        onUp={goUp}
        onFork={forkHere}
        onEditFork={(id) => {
          setEditingFork(id)
          openVars()
        }}
        onRemoveFork={removeFork}
        phone={phone}
        savedGoal={(goal) => Boolean(savedFor(goal))}
        onSave={toggleSave}
        onPlan={(goal) => openPlan(goal)}
        planItem={(() => {
          const it = savedFor({ kind: 'reality', id: selected })
          return plansOf(it).length ? it : null
        })()}
        onPin={(plan) => pinPlan({ kind: 'reality', id: selected }, plan)}
        onUpdateItem={updateItem}
        onWorkspace={hasWorkspace ? () => setShowWorkspace(true) : null}
        top={envView ? <EnvTabs tab="reality" onTab={setEnvTab} counts={{ saved: savedItems.filter((x) => !plansOf(x).length).length, plans: savedItems.reduce((a, x) => a + plansOf(x).length, 0) }} /> : null}
      />
      ) : (
        <div />
      )}
        {showVars && !phone && (
          <Splitter
            side="left"
            at={lw * ui}
            width={lw}
            scale={ui}
            limits={{ min: LEFT.min, max: Math.min(LEFT.max, W - rw - MIN_MAP) }}
            onResize={setLeftW}
            onReset={() => setLeftW(LEFT.def)}
          />
        )}
        {showDetails && !phone && (
          <Splitter
            side="right"
            at={rw * ui}
            width={rw}
            scale={ui}
            limits={{ min: RIGHT.min, max: Math.min(RIGHT.max, W - lw - MIN_MAP) }}
            onResize={setRightW}
            onReset={() => setRightW(RIGHT.def)}
          />
        )}
      {showAccount && (
        <AccountPanel
          user={user}
          envId={env?.id}
          envName={env?.name ?? ''}
          sync={sync}
          notice={accountNotice}
          onSignOut={leave}
          onRename={(name) => setEnv((e) => (e ? { ...e, name } : e))}
          onOpen={openEnv}
          onSaveNew={saveNewEnv}
          onStartBlank={startBlankEnv}
          onDeleted={(id) => env?.id === id && setEnv(null)}
          onClose={() => setShowAccount(false)}
        />
      )}
      {phone && (
        <nav className="tabbar" aria-label="Main">
          {[
            ['map', '◎', 'Map', () => { setShowVars(false); setShowDetails(false); setMoreOpen(false); setShowSaved(false) }],
            ['inputs', '☰', 'Inputs', () => { setMoreOpen(false); setShowSaved(false); if (showVars) setShowVars(false); else openVars() }],
            ['reality', '◆', 'Reality', () => { setMoreOpen(false); setShowSaved(false); if (showDetails) setShowDetails(false); else openDetails() }],
            ...(hasWorkspace ? [['workspace', '▦', 'Workspace', () => { setMoreOpen(false); setShowSaved(false); openWorkspace() }]] : []),
            ['more', '⋯', 'More', () => { setShowVars(false); setShowDetails(false); setShowSaved(false); setMoreOpen((o) => !o) }],
          ].map(([id, icon, label, act]) => {
            const go = () => {
              if (id !== 'workspace') setShowWorkspace(false)
              act()
            }
            const on = id === (showWorkspace ? 'workspace' : moreOpen ? 'more' : showVars ? 'inputs' : showDetails ? 'reality' : showSaved ? 'more' : 'map')
            return (
              <button key={id} className={on ? 'tab on' : 'tab'} aria-current={on ? 'page' : undefined} onClick={go}>
                <span aria-hidden="true">{icon}</span>
                {label}
              </button>
            )
          })}
        </nav>
      )}
      {showWorkspace && (
        <Workspace
          phone={phone}
          // Without an account, the one environment is the map in this browser.
          env={user ? env : { id: 'local', name: scName || 'My map', type: scenario.type }}
          liveSaved={savedItems}
          user={user}
          start={wsStart}
          onOpenEnvPage={openEnvPage}
          onClose={() => setShowWorkspace(false)}
          onOpenEnv={(id) => {
            setShowWorkspace(false)
            openEnv(id)
          }}
          onOpenItem={openFromWorkspace}
          onUpdateItem={updateItem}
          onSetSaved={setSavedItems}
          onRenameEnv={renameEnv}
          onDuplicateEnv={duplicateEnv}
          onDeleteEnv={removeEnv}
          onNewEnv={() => {
            setShowWorkspace(false)
            startBlankEnv()
          }}
          onSignOut={leave}
          onSignIn={accountsAvailable ? () => { setShowWorkspace(false); onSignIn('save') } : null}
        />
      )}
      {showSaved && (
        <SavedPanel
          items={savedItems}
          currentKey={currentKey}
          phone={phone}
          onOpen={openOnMap}
          onPlan={(it) => openPlan(it.goal, it)}
          onRemove={removeItem}
          onUpdate={updateItem}
          onClose={() => setShowSaved(false)}
        />
      )}
      {canvas &&
        (phone ? (
          <div className="plan-canvas">
            <header className="plan-top">
              <button className="chip" onClick={() => setCanvas(null)}>← Back to the map</button>
            </header>
            <p className="plan-missing">Plans need a wider screen. Open this on a computer; it's waiting in Saved.</p>
          </div>
        ) : canvas.key !== currentKey ? (
          <div className="plan-canvas">
            <p className="plan-missing">Growing the map this was saved with…</p>
          </div>
        ) : (
          <PlanCanvas
            tree={fullTree}
            seed={seed}
            goal={canvas.goal}
            goalOptions={canvasGoalOptions}
            onGoal={(goal) => setCanvas((c) => ({ ...c, goal, itemId: findItem(savedItems, goal, c.key)?.id ?? null, draft: null }))}
            plan={canvasPlan}
            onPlan={editPlan}
            saved={Boolean(canvasItem)}
            onToggleSave={() => {
              if (canvasItem) {
                if (!hasPlan(canvasItem)) {
                  removeItem(canvasItem.id)
                  setCanvas((c) => ({ ...c, itemId: null }))
                }
              } else {
                const id = saveGoal(canvas.goal, canvas.draft)
                setCanvas((c) => ({ ...c, itemId: id }))
                askToSave()
              }
            }}
            words={words}
            values={valuesFor(words, committed.vars)}
            levFor={levFor}
            metric={words.metric}
            onClose={() => {
              // Plans save as they're typed; ask once the writing is done, not in the middle of it.
              if (canvasItem && hasPlan(canvasItem)) askToSave()
              setCanvas(null)
            }}
            onShowOnMap={(goal) => {
              setCanvas(null)
              showGoal(goal)
            }}
            notice={canvas.prev ? 'The map was put back to the settings you saved this with.' : null}
            onUndoNotice={
              canvas.prev
                ? () => {
                    const prev = canvas.prev
                    setCanvas(null)
                    restoreSettings(prev)
                  }
                : null
            }
          />
        ))}
    </div>
  )
}

// ---------- left: the variables ----------

const READINGS_KEY = '1000-realities:readings:v1'
function loadReading(key) {
  try {
    return JSON.parse(localStorage.getItem(READINGS_KEY))?.[key] ?? null
  } catch {
    return null
  }
}
function storeReading(key, reading) {
  try {
    const all = JSON.parse(localStorage.getItem(READINGS_KEY)) ?? {}
    all[key] = reading
    const keys = Object.keys(all)
    for (const k of keys.slice(0, Math.max(0, keys.length - 30))) delete all[k]
    localStorage.setItem(READINGS_KEY, JSON.stringify(all))
  } catch {
    /* private mode: just don't keep it */
  }
}

// The slider values a what-if carries: the whole what-if if saved before milestone 1, else its vars (or none).
const forkValues = (f) => (f?.__fork ? f.vars ?? null : f ?? null)

const READ_FAIL = {
  not_configured: "Reading with Claude isn't switched on yet, so this is what the free reader found.",
  daily_limit: "You've used today's readings with Claude. The free reader still works.",
  busy: 'Claude is busy right now. Try again in a minute; the free reader still works.',
}

// The scenario family library lives on the server; this asks it for a blend.
async function composeFamilies(body) {
  try {
    const r = await fetch(site('/api/compose'), { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    return r.ok ? await r.json() : null
  } catch {
    return null
  }
}
const familyKey = (c) => (c?.families ?? []).map((f) => `${f.id}:${f.w}`).join(',')
const familyNames = (c) => (c?.families ?? []).map((f) => f.name).join(' · ')

// The description box, what the free reader (or Claude) found in it, and
// buttons to use each finding.
function StoryReader({ scenario, onScenario, horizon, onHorizon, onMilestones, view, onView }) {
  // Read the name too: people often describe the whole situation there.
  const story = [scenario.name, scenario.story].map((x) => (x ?? '').trim()).filter(Boolean).join('. ').replace(/([.!?])\.\s/g, '$1 ')
  const key = storyKey(story)
  const free = useMemo(() => readStory(story), [story])
  const [claude, setClaude] = useState(null) // { key, reading }
  const [status, setStatus] = useState({ state: 'idle', note: '' })
  const raw = claude?.key === key ? claude.reading : loadReading(key)
  const read = useMemo(() => (raw ? cleanReading(raw) : null), [raw])
  const f = read ?? free
  const by = read ? 'Claude' : 'the free reader'
  // The free reader's families come from the server's library, a moment after typing stops.
  const [freeComp, setFreeComp] = useState(null) // { key, composite }
  useEffect(() => {
    if (read?.composite || story.trim().length < 12 || freeComp?.key === key) return
    const id = setTimeout(async () => {
      const body = await composeFamilies({ text: story })
      setFreeComp({ key, composite: body?.composite ?? null })
    }, 700)
    return () => clearTimeout(id)
  }, [key, read?.composite, story, freeComp?.key])
  const comp = read?.composite ?? (freeComp?.key === key ? freeComp.composite : null)
  const compNew = comp && familyKey(comp) !== familyKey(scenario.composite) ? comp : null
  const useComp = () => onScenario((sc) => ({ ...sc, composite: comp, weights: null }))

  const has = (list, label) => (list ?? []).some((x) => x.label?.trim().toLowerCase() === label.toLowerCase())
  const dirs = f.directions.filter((d) => !has(scenario.directions, d))
  const mils = f.milestones.filter((m) => !has(scenario.milestones, m.label))
  const advs = f.adversity.filter((a) => !has(scenario.adversity, a.label))
  const typeOk = f.type && SCENARIO_TYPES.some((t) => t.id === f.type) && f.type !== scenario.type ? SCENARIO_TYPES.find((t) => t.id === f.type) : null
  const hz = f.horizon && Math.abs(f.horizon - horizon) > 0.01 ? f.horizon : null
  const lay = f.layout && f.layout.view !== view ? f.layout : null
  // Claude's wording for the events, if it isn't on the map yet.
  const ev = f.events
  const evNew = ev && Object.entries(ev).some(([id, w]) => (scenario.custom?.events?.[id] ?? '') !== w.label || (scenario.offEvents ?? []).includes(id) !== w.off)
  const evOff = ev ? Object.values(ev).filter((w) => w.off).length : 0
  const any = dirs.length || mils.length || advs.length || typeOk || hz || lay || evNew || compNew
  const useEvents = () =>
    onScenario((sc) => ({
      ...sc,
      custom: {
        ...(sc.custom ?? {}),
        events: { ...(sc.custom?.events ?? {}), ...Object.fromEntries(Object.entries(ev).map(([id, w]) => [id, w.label])) },
        eventText: { ...(sc.custom?.eventText ?? {}), ...Object.fromEntries(Object.entries(ev).filter(([, w]) => w.text).map(([id, w]) => [id, w.text])) },
      },
      offEvents: Object.entries(ev).filter(([, w]) => w.off).map(([id]) => id),
    }))

  const addDir = (labels) =>
    onScenario((sc) => ({ ...sc, directions: [...(sc.directions ?? []), ...labels.map((l) => newDirection(l))].slice(0, MAX_DIRECTIONS) }))
  const addAdv = (list) =>
    onScenario((sc) => ({ ...sc, adversity: [...(sc.adversity ?? []), ...list.map((a) => ({ ...newAdversity(a.label), kind: a.kind, months: ADVERSITY_MONTHS.reduce((b, m) => (Math.abs(m - a.months) < Math.abs(b - a.months) ? m : b)) }))].slice(0, MAX_ADVERSITY) }))
  const addMil = (list, base = horizon) => {
    const far = Math.max(...list.map((m) => m.at))
    if (far > base) onHorizon(clampHorizon(far < 1 ? 1 : Math.ceil(far * 1.25)))
    onMilestones((ms) => [...ms, ...list.map((m, i) => ({ id: `m-${Date.now().toString(36)}${i}`, label: m.label, kind: m.kind, at: m.at }))])
  }
  const addAll = () => {
    if (typeOk) onScenario((sc) => ({ ...sc, type: typeOk.id, typePicked: true }))
    if (hz) onHorizon(clampHorizon(hz))
    if (dirs.length) addDir(dirs)
    if (advs.length) addAdv(advs)
    if (mils.length) addMil(mils, hz ?? horizon)
    if (lay) onView(lay.view)
    if (evNew) useEvents()
    if (compNew) useComp()
  }

  const [asking, setAsking] = useState(false) // showing the permission question
  const askClaude = () => (hasAiConsent() ? readWithClaude() : setAsking(true))
  const readWithClaude = async () => {
    setAsking(false)
    setStatus({ state: 'reading', note: '' })
    try {
      const r = await fetch(site('/api/read-scenario'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ story: story.slice(0, STORY_MAX) }) })
      const body = await r.json().catch(() => ({}))
      if (r.ok && body.reading) {
        storeReading(key, body.reading)
        setClaude({ key, reading: body.reading })
        setStatus({ state: 'idle', note: '' })
      } else {
        setStatus({ state: 'failed', note: READ_FAIL[body.error] ?? "Claude couldn't read it just now, so this is what the free reader found." })
      }
    } catch {
      setStatus({ state: 'failed', note: "Couldn't reach Claude, so this is what the free reader found." })
    }
  }

  const months = (y) => horizonLabel(y)
  return (
    <div className="story">
      <small className="sc-sub">Describe your situation <span className="muted">(optional, the more the better)</span></small>
      <textarea
        className="text"
        rows={3}
        maxLength={STORY_MAX}
        placeholder="Tell it about your situation, e.g. I'm torn between staying at my job or going freelance. My lease ends in March and I have 6 months of savings."
        aria-label="Describe your situation"
        value={scenario.story ?? ''}
        onChange={(e) => onScenario((sc) => ({ ...sc, story: e.target.value }))}
      />
      {story.trim().length >= 12 && (
        <div className="story-found">
          <div className="story-head">
            <small className="sc-sub">{any ? `What ${by} found` : f.directions.length + f.milestones.length + f.adversity.length ? `Everything ${by} found is on the map` : `${by === 'Claude' ? 'Claude' : 'The free reader'} found nothing to add yet`}</small>
            {read ? (
              <span className="muted tiny">read by Claude</span>
            ) : (
              <button className="chip" disabled={status.state === 'reading'} onClick={askClaude} title="Claude reads your description more carefully. Uses one of today's readings.">
                {status.state === 'reading' ? 'Reading…' : '✦ Read my scenario'}
              </button>
            )}
          </div>
          {asking && (
            <div className="ai-consent" role="dialog" aria-label="Send your description to Claude?">
              <p>
                <b>Send your description to Claude?</b> To read it, 1000 Realities sends the name and description above to
                Anthropic, the company that makes the Claude AI. Your email and the rest of your account aren't sent. Leave out
                names, health details and anything else you'd rather not share.{' '}
                <a href={site('/privacy')} target="_blank" rel="noreferrer">Privacy Policy</a>
              </p>
              <div className="ai-consent-actions">
                <button className="chip on" onClick={() => { setAiConsent(true); readWithClaude() }}>Allow and read</button>
                <button className="chip" onClick={() => setAsking(false)}>Not now</button>
              </div>
            </div>
          )}
          {status.note && <small className="note">{status.note}</small>}
          {lay && (
            <div className="found-row layout-fit">
              <span>
                Best layout: <b>{VIEWS.find(([k]) => k === lay.view)?.[1]}</b>, because {lay.reason}.
              </span>
              <button className="chip go" onClick={() => onView(lay.view)}>Open</button>
            </div>
          )}
          {dirs.length > 0 && (
            <div className="found-row">
              <span className="found-kind" title="Where your paths split">Options</span>
              {dirs.map((d) => (
                <button key={d} className="chip" onClick={() => addDir([d])}>+ {d}</button>
              ))}
            </div>
          )}
          {mils.length > 0 && (
            <div className="found-row">
              <span className="found-kind" title="Moments every path passes through">Fixed moments</span>
              {mils.map((m) => (
                <button key={m.label} className="chip" onClick={() => addMil([m])}>+ {m.label} · {months(m.at)}</button>
              ))}
            </div>
          )}
          {advs.length > 0 && (
            <div className="found-row">
              <span className="found-kind" title="Delays, blockers and risks">Pressures</span>
              {advs.map((a) => (
                <button key={a.label} className="chip" onClick={() => addAdv([a])}>+ {a.label}</button>
              ))}
            </div>
          )}
          {compNew && (
            <div className="found-row read-as-found">
              <span className="found-kind" title="The kinds of situation this is. Each brings its own endings, measures, variables and risks.">Read as</span>
              <button className="chip" onClick={useComp} title={compNew.families.map((x) => `${x.name} (${x.domain}) ${Math.round(x.w * 100)}%`).join('\n')}>
                + {familyNames(compNew)}
              </button>
            </div>
          )}
          {read && !read.composite && (
            <div className="found-row">
              <span className="found-kind">Lenses</span>
              <button className="chip" disabled={status.state === 'reading'} onClick={askClaude} title="This reading is from before Claude picked the kinds of situation and named the endings for it. Uses one of today's readings.">
                {status.state === 'reading' ? 'Reading…' : '✦ Read again to fit the endings to this scenario'}
              </button>
            </div>
          )}
          {(typeOk || hz) && (
            <div className="found-row">
              {typeOk && <button className="chip" onClick={() => onScenario((sc) => ({ ...sc, type: typeOk.id, typePicked: true }))}>Type: {typeOk.name}</button>}
              {hz && <button className="chip" onClick={() => onHorizon(clampHorizon(hz))}>Look {months(hz)} ahead</button>}
            </div>
          )}
          {evNew && (
            <div className="found-row">
              <span className="found-kind" title="What can happen along the way, said for this situation">Events</span>
              <button className="chip" onClick={useEvents} title={Object.values(ev).filter((w) => !w.off).slice(0, 6).map((w) => w.label).join(' · ')}>
                + Reword {Object.keys(ev).length - evOff} events for this scenario{evOff ? `, switch off ${evOff} that can't happen` : ''}
              </button>
            </div>
          )}
          {read && !ev && read.composite && (
            <div className="found-row">
              <span className="found-kind">Events</span>
              <button className="chip" disabled={status.state === 'reading'} onClick={askClaude} title="This reading is from before Claude reworded events. Uses one of today's readings.">
                {status.state === 'reading' ? 'Reading…' : '✦ Read again to reword the events'}
              </button>
            </div>
          )}
          {any ? <button className="chip go add-all" onClick={addAll}>Use all of these</button> : null}
        </div>
      )}
    </div>
  )
}

// The scenario families a scenario is read through. Remove one, add another, or go back
// to a basic type. Changing them asks the server to compose the blend again.
function ReadAs({ scenario, onScenario, compact }) {
  const c = scenario.composite
  const [all, setAll] = useState(null)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const recompose = async (families) => {
    setBusy(true)
    const body = await composeFamilies({ families })
    setBusy(false)
    if (!body?.composite) return
    const next = body.composite
    // Keep the endings fitted to this scenario while the lead family stays the same.
    if (next.families[0]?.id === c.families[0]?.id) Object.assign(next, { outcomes: c.outcomes, metric: c.metric })
    onScenario((sc) => ({ ...sc, composite: next, weights: null }))
  }
  const remove = (id) => recompose(c.families.filter((f) => f.id !== id).map((f) => ({ id: f.id, w: f.w })))
  const add = (id) => {
    setAdding(false)
    if (id) recompose([...c.families.map((f) => ({ id: f.id, w: f.w })), { id, w: 0.25 }])
  }
  const openAdd = async () => {
    setAdding(true)
    if (!all) setAll((await composeFamilies())?.families ?? [])
  }
  const domains = [...new Set((all ?? []).map((f) => f.domain))]
  return (
    <div className={compact ? 'read-as compact' : 'read-as'}>
      <small className="sc-sub">Read as</small>
      <div className="read-as-chips" role="group" aria-label="The kinds of situation this scenario is read as">
        {c.families.map((f) => (
          <span key={f.id} className="lens-chip" title={`${f.domain}. ${Math.round(f.w * 100)}% of how this scenario is read.`}>
            {f.name} <small>{Math.round(f.w * 100)}%</small>
            {c.families.length > 1 && (
              <button aria-label={`Stop reading it as ${f.name}`} disabled={busy} onClick={() => remove(f.id)}>×</button>
            )}
          </span>
        ))}
        {c.families.length < 4 && !adding && (
          <button className="chip" disabled={busy} onClick={openAdd}>+ Add a lens</button>
        )}
        {adding && (
          <select className="text" autoFocus aria-label="Add a lens" defaultValue="" onChange={(e) => add(e.target.value)} onBlur={() => setAdding(false)}>
            <option value="">{all ? 'Choose a kind of situation…' : 'Loading…'}</option>
            {domains.map((d) => (
              <optgroup key={d} label={d}>
                {all.filter((f) => f.domain === d && !c.families.some((x) => x.id === f.id)).map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        )}
      </div>
      {!compact && <small className="note">
        Each lens brings what usually matters, the variables that drive it, its own endings and its risk patterns, blended for this scenario.{' '}
        <button className="link small" onClick={() => onScenario((sc) => ({ ...sc, composite: null, weights: null }))}>Use a basic type instead</button>
      </small>}
    </div>
  )
}

const HORIZON_PRESETS = [[0.5, '6m'], [1, '1y'], [2, '2y'], [3, '3y'], [5, '5y'], [10, '10y'], [20, '20y']]

function CustomHorizon({ horizon, disabled, onHorizon }) {
  const [unit, setUnit] = useState(horizon < 1 ? 'months' : 'years')
  const [text, setText] = useState(String(unit === 'months' ? Math.round(horizon * 12) : Math.round(horizon * 10) / 10))
  const apply = (t, u) => {
    const x = Number(t)
    if (!(x > 0)) return
    onHorizon(clampHorizon(u === 'months' ? x / 12 : x))
  }
  return (
    <div className="custom-horizon">
      <input
        type="number"
        min={unit === 'months' ? 3 : 0.25}
        max={unit === 'months' ? 360 : 30}
        step={unit === 'months' ? 1 : 0.5}
        value={text}
        disabled={disabled}
        aria-label="Custom horizon"
        onChange={(e) => {
          setText(e.target.value)
          apply(e.target.value, unit)
        }}
      />
      <select value={unit} disabled={disabled} aria-label="Unit" onChange={(e) => {
        const u = e.target.value
        const t = u === 'months' ? String(Math.round(horizon * 12)) : String(Math.round(horizon * 10) / 10)
        setUnit(u)
        setText(t)
      }}>
        <option value="months">months</option>
        <option value="years">years</option>
      </select>
      <small className="muted">3 months to 30 years</small>
    </div>
  )
}

// The directions the user is weighing. Each one becomes a first branch of the tree.
// Recent events already causing delays, blockers or risks. Each one hits every
// reality from Now: how hard, and for how long, is the user's call.
function Adversity({ scenario, onScenario }) {
  const list = scenario.adversity ?? []
  const set = (id, patch) => onScenario((sc) => ({ ...sc, adversity: (sc.adversity ?? []).map((a) => (a.id === id ? { ...a, ...patch } : a)) }))
  const remove = (id) => onScenario((sc) => ({ ...sc, adversity: (sc.adversity ?? []).filter((a) => a.id !== id) }))
  const add = () => onScenario((sc) => ({ ...sc, adversity: [...(sc.adversity ?? []), newAdversity()].slice(0, MAX_ADVERSITY) }))
  const hard = (x) => (x < 25 ? 'A nuisance' : x < 50 ? 'Noticeable' : x < 75 ? 'Serious' : 'Severe')
  return (
    <div className="adversity">
      <small className="sc-sub">Adversarial events</small>
      <small className="note">Recent events causing delays, blockers or risks. They hit every reality from Now.</small>
      {list.map((a, i) => (
        <div className="adv-row" key={a.id}>
          <div className="dir-top">
            <i />
            <input
              className="text"
              type="text"
              value={a.label}
              placeholder="e.g. Visa paperwork stuck, a key client paused"
              aria-label={`Adversarial event ${i + 1}`}
              onChange={(e) => set(a.id, { label: e.target.value })}
            />
            <button className="icon" title="Remove this event" onClick={() => remove(a.id)}>
              ×
            </button>
          </div>
          <div className="adv-kinds" role="group" aria-label="What it does">
            {Object.entries(ADVERSITY_KINDS).map(([k, d]) => (
              <button key={k} className={a.kind === k ? 'on' : ''} title={d.text} onClick={() => set(a.id, { kind: k })}>
                {d.name}
              </button>
            ))}
          </div>
          <div className="var-head">
            <label>How hard it hits</label>
            <output>{hard(a.sev ?? 50)}</output>
          </div>
          <input type="range" min={0} max={100} step={1} value={a.sev ?? 50} onChange={(e) => set(a.id, { sev: Number(e.target.value) })} aria-label={`How hard ${a.label || 'this event'} hits`} />
          <div className="var-head">
            <label>{a.kind === 'risk' ? 'How long it hangs over you' : 'How long it lasts'}</label>
          </div>
          <div className="presets" role="group" aria-label="How long it lasts">
            {ADVERSITY_MONTHS.map((m) => (
              <button key={m} className={(a.months ?? 6) === m ? 'on' : ''} onClick={() => set(a.id, { months: m })}>
                {m < 12 ? `${m}mo` : `${m / 12}y`}
              </button>
            ))}
          </div>
        </div>
      ))}
      {list.length < MAX_ADVERSITY && (
        <button className="chip add-dir" onClick={add}>
          + Add an adversarial event
        </button>
      )}
      {list.some((a) => !a.label.trim()) && <small className="note">Name an event to include it in the realities.</small>}
    </div>
  )
}

function Directions({ scenario, onScenario }) {
  const list = scenario.directions ?? []
  const [open, setOpen] = useState(null)
  const set = (id, patch) => onScenario((sc) => ({ ...sc, directions: (sc.directions ?? []).map((d) => (d.id === id ? { ...d, ...patch } : d)) }))
  const remove = (id) => onScenario((sc) => ({ ...sc, directions: (sc.directions ?? []).filter((d) => d.id !== id) }))
  const add = (labels) =>
    onScenario((sc) => ({ ...sc, directions: [...(sc.directions ?? []), ...labels.map((l) => newDirection(l))].slice(0, MAX_DIRECTIONS) }))
  const have = new Set(list.map((d) => d.label.trim().toLowerCase()))
  const found = suggestDirections(scenario.name).filter((l) => !have.has(l.toLowerCase()))
  const total = list.reduce((a, d) => a + Math.max(1, d.lean ?? 50), 0)
  return (
    <div className="directions">
      <small className="sc-sub">Directions you're weighing <InputTag tag="priority" /></small>
      {found.length > 0 && list.length < MAX_DIRECTIONS && (
        <div className="dir-found">
          <span>From your description:</span>
          {found.map((l) => (
            <button key={l} className="chip" onClick={() => add([l])}>
              + {l}
            </button>
          ))}
          {found.length > 1 && (
            <button className="link" onClick={() => add(found)}>
              Add all
            </button>
          )}
        </div>
      )}
      {list.map((d, i) => {
        const c = DIR_COLORS[i % DIR_COLORS.length]
        return (
          <div className="dir-row var-group" key={d.id} style={{ '--g': c }}>
            <div className="dir-top">
              <i style={{ background: c }} />
              <input
                className="text"
                type="text"
                value={d.label}
                placeholder="Name this direction"
                aria-label={`Direction ${i + 1}`}
                onChange={(e) => set(d.id, { label: e.target.value })}
              />
              <button className="icon" title="Remove this direction" onClick={() => remove(d.id)}>
                ×
              </button>
            </div>
            <div className="var-head">
              <label>How much you lean toward it</label>
              <output>{Math.round((Math.max(1, d.lean ?? 50) / total) * 100)}%</output>
            </div>
            <input type="range" min={0} max={100} step={1} value={d.lean ?? 50} onChange={(e) => set(d.id, { lean: Number(e.target.value) })} aria-label={`Lean toward ${d.label}`} />
            <button className="link" onClick={() => setOpen(open === d.id ? null : d.id)}>
              {open === d.id ? 'Hide what it is like' : 'What is it like?'}
            </button>
            {open === d.id &&
              DIRECTION_TRAITS.map(([key, name, lo, hi]) => (
                <div className="dir-trait" key={key}>
                  <div className="var-head">
                    <label>{name}</label>
                    <output>{d.traits?.[key] ?? 50}</output>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={d.traits?.[key] ?? 50}
                    onChange={(e) => set(d.id, { traits: { ...d.traits, [key]: Number(e.target.value) } })}
                    aria-label={`${name} for ${d.label}`}
                  />
                  <div className="ends">
                    <span>{lo}</span>
                    <span>{hi}</span>
                  </div>
                </div>
              ))}
          </div>
        )
      })}
      {list.length < MAX_DIRECTIONS ? (
        <button className="chip add-dir" onClick={() => add([''])}>
          + Add a direction
        </button>
      ) : (
        <small className="note">Up to {MAX_DIRECTIONS} directions.</small>
      )}
      {list.length > 0 && <small className="note">Each direction is a first branch: every reality follows one of them.</small>}
    </div>
  )
}

// How each direction tends to end, side by side.
function DirectionCompare({ tree, onSelect, sameTraits }) {
  const rows = tree.nodes[tree.rootId].children
    .map((id) => tree.nodes[id])
    .filter((n) => n.direction != null)
    .map((n) => ({ n, o: outcomes(tree, n.id) }))
  return (
    <section className="dir-compare">
      <h3>Your directions</h3>
      {rows.map(({ n, o }) => {
        const top = ARCHETYPE_ORDER.reduce((a, b) => (o.share[b] > o.share[a] ? b : a))
        return (
          <button key={n.id} className="dir-cmp" onClick={() => onSelect(n.id)} style={{ '--d': DIR_COLORS[n.direction % DIR_COLORS.length] }}>
            <span className="dir-name">
              <i /> {tree.directions[n.direction]}
              <small>{pct(n.p)} lean · {o.count.toLocaleString()} realities</small>
            </span>
            <span className="dir-bar">
              {ARCHETYPE_ORDER.filter((a) => o.share[a] > 0).map((a) => (
                <span key={a} style={{ width: `${o.share[a] * 100}%`, background: ARCHETYPES[a].color }} title={`${ARCHETYPES[a].name}: ${pct(o.share[a])}`} />
              ))}
            </span>
            <small className="dir-top-arch">
              Most often <b style={{ color: ARCHETYPES[top].color }}>{ARCHETYPES[top].name}</b> ({pct(o.share[top])})
            </small>
          </button>
        )
      })}
      {sameTraits && (
        <small className="note warn">
          These directions only differ by luck so far. Open “What is it like?” under each one in the Variables panel to say how they differ.
        </small>
      )}
      <small className="muted">Shares of the realities on the map under each direction. Click one to look inside it.</small>
    </section>
  )
}

function VariablesPanel({ guest, weights, view, onView, values, onChange, groups, words, scenario, onScenario, realities, phone, editingFork, onStopEditing, onHide, onReset, horizon, onHorizon, milestones, onMilestones, save }) {
  // Evidence or assumption, per input; saved with the scenario. Hidden while editing a what-if, which is hypothetical anyway.
  const facts = scenario.facts ?? {}
  const tagOf = (k) => (facts[k] ? 'evidence' : 'assumption')
  const flipFact = (k) => onScenario((sc) => {
    const next = { ...(sc.facts ?? {}) }
    if (next[k]) delete next[k]
    else next[k] = true
    return { ...sc, facts: next }
  })
  const tag = (k) => (editingFork ? null : <InputTag tag={tagOf(k)} onToggle={() => flipFact(k)} />)
  // Custom: any horizon from 3 months to 30 years, typed in months or years.
  const [customHorizon, setCustomHorizon] = useState(false)
  const [editWords, setEditWords] = useState(false)
  // The custom reality count being typed, before Grow commits it (null when not editing).
  const [customCount, setCustomCount] = useState(null)
  const setCustom = (kind, key, patch) =>
    onScenario((sc) => {
      const prev = sc.custom?.[kind] ?? {}
      const next = kind === 'events' ? { ...prev, [key]: patch } : { ...prev, [key]: { ...(prev[key] ?? {}), ...patch } }
      return { ...sc, custom: { ...sc.custom, [kind]: next } }
    })
  const hasCustom = Object.keys(scenario.custom?.vars ?? {}).length + Object.keys(scenario.custom?.events ?? {}).length > 0
  const toggle = (key) => onScenario((sc) => ({ ...sc, off: { ...sc.off, [key]: !sc.off?.[key] } }))
  const setExtra = (key, patch) => onScenario((sc) => ({ ...sc, extra: (sc.extra ?? []).map((x) => (x.key === key ? { ...x, ...patch } : x)) }))
  const addExtra = () =>
    onScenario((sc) => ({
      ...sc,
      extra: [...(sc.extra ?? []), { key: `my-${Date.now().toString(36)}`, label: '', lo: 'Low', hi: 'High', effect: 'energy' }],
    }))
  const removeExtra = (key) => onScenario((sc) => ({ ...sc, extra: (sc.extra ?? []).filter((x) => x.key !== key) }))
  return (
    <aside className="panel left">
      <div className="panel-head">
        <h1 className="brand">1000 Realities</h1>
        <button className="icon" onClick={onHide} title="Hide variables">
          ‹
        </button>
      </div>
      {editingFork ? (
        <div className="banner fork">
          <b>Editing a what-if</b>
          <span>
            From {editingFork.label} · {editingFork.event?.label ?? 'Now'}. Changes reshape only this branch.
          </span>
          <button onClick={onStopEditing}>Back to base settings</button>
        </div>
      ) : (
        <p className="lede">Describe your scenario, then set your variables. Every change regrows the tree of realities.</p>
      )}
      {!editingFork && (
        <section className="scenario">
          <label htmlFor="sc-name" className="sc-title">
            Your scenario
          </label>
          <input
            id="sc-name"
            className="text"
            type="text"
            placeholder="Name it, e.g. Go freelance next spring"
            value={scenario.name}
            onChange={(e) => {
              const name = e.target.value
              // Until the user picks a type themselves, follow what they describe.
              const guess = suggestType(name)
              onScenario((sc) => ({ ...sc, name, type: !sc.typePicked && guess ? guess : sc.type }))
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !save?.onSave) return
              e.preventDefault()
              save.onSave()
            }}
          />
          <StoryReader scenario={scenario} onScenario={onScenario} horizon={horizon} onHorizon={onHorizon} onMilestones={onMilestones} view={view} onView={onView} />
          {scenario.composite?.groups && <ReadAs scenario={scenario} onScenario={onScenario} />}
          <div className="sc-actions">
            <button className={editWords ? 'chip on' : 'chip'} onClick={() => setEditWords((x) => !x)}>
              {editWords ? '✓ Done editing words' : '✎ Use my own words'}
            </button>
            {hasCustom && (
              <button className="link" onClick={() => onScenario((sc) => ({ ...sc, custom: { vars: {}, events: {} } }))}>
                Undo my wording
              </button>
            )}
          </div>
          {editWords && <small className="note">Rename any variable, its slider ends, or any event so they describe your situation.</small>}
          <Directions scenario={scenario} onScenario={onScenario} />
          <Adversity scenario={scenario} onScenario={onScenario} />
          {scenario.composite?.groups ? null : <>
          <small className="sc-sub">What kind of decision is it?</small>
          <div className="pills sc-types" role="group" aria-label="Scenario type">
            {SCENARIO_TYPES.map((t) => (
              <button
                key={t.id}
                className={scenario.type === t.id ? 'on' : ''}
                title={t.blurb}
                onClick={() => onScenario((sc) => ({ ...sc, type: t.id, typePicked: true }))}
              >
                {t.id === 'other' && scenario.type === 'other' && scenario.typeName?.trim() ? `Other: ${scenario.typeName.trim()}` : t.name}
              </button>
            ))}
          </div>
          {scenario.type === 'other' && (
            <input
              className="text"
              type="text"
              placeholder="What kind of decision is it? (optional)"
              aria-label="Name this kind of decision"
              value={scenario.typeName ?? ''}
              onChange={(e) => onScenario((sc) => ({ ...sc, typeName: e.target.value }))}
            />
          )}
          {(() => {
            const guess = suggestType(scenario.name)
            const t = SCENARIO_TYPES.find((x) => x.id === guess)
            return t && guess !== scenario.type ? (
              <div className="sc-guess">
                Sounds like <b>{t.name}</b>
                <button className="chip" onClick={() => onScenario((sc) => ({ ...sc, type: guess, typePicked: true }))}>
                  Switch
                </button>
              </div>
            ) : null
          })()}
          <small className="note">{words.type.blurb} The variables below change with the type. Switch off any that do not apply, or add your own at the bottom.</small>
          </>}
        </section>
      )}
      <WhatMatters words={words} weights={weights} custom={Boolean(scenario.weights)} onScenario={onScenario} hasDirections={(scenario.directions ?? []).some((d) => d.label.trim())} view={view} onView={onView} />
      <section className="count" title="How many realities to grow and draw. Fewer is easier to read; 1,000 shows the full spread.">
        <div className="var-head">
          <label>Realities on the map</label>
          <output>{realities.toLocaleString()}</output>
        </div>
        <div className="presets" role="group" aria-label="How many realities">
          {REALITY_COUNTS.map((c) => (
            <button key={c} className={(scenario.count ?? 1000) === c && !customCount ? 'on' : ''} disabled={Boolean(editingFork)} onClick={() => { setCustomCount(null); onScenario((sc) => ({ ...sc, count: c })) }}>
              {c.toLocaleString()}
            </button>
          ))}
          <button
            className={customCount != null || !REALITY_COUNTS.includes(scenario.count ?? 1000) ? 'on' : ''}
            disabled={Boolean(editingFork)}
            title={`Any number from ${COUNT_RANGE.min} to ${COUNT_RANGE.max.toLocaleString()}`}
            onClick={() => setCustomCount(String(scenario.count ?? 1000))}
          >
            Custom
          </button>
        </div>
        {(customCount != null || !REALITY_COUNTS.includes(scenario.count ?? 1000)) && (
          <form
            className="count-custom"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              const c = clampCount(customCount ?? scenario.count)
              setCustomCount(null)
              onScenario((sc) => ({ ...sc, count: c }))
            }}
          >
            <input
              className="text"
              type="number"
              inputMode="numeric"
              min={COUNT_RANGE.min}
              max={COUNT_RANGE.max}
              step={1}
              aria-label="How many realities"
              value={customCount ?? scenario.count ?? 1000}
              disabled={Boolean(editingFork)}
              onChange={(e) => setCustomCount(e.target.value)}
              autoFocus={customCount != null}
            />
            <button className="chip" type="submit" disabled={Boolean(editingFork) || customCount == null}>
              Grow
            </button>
          </form>
        )}
        {customCount != null && customCount !== '' && clampCount(customCount) !== Number(customCount) && (
          <small className="note">
            Pick a whole number from {COUNT_RANGE.min} to {COUNT_RANGE.max.toLocaleString()}. Grow uses {clampCount(customCount).toLocaleString()}.
          </small>
        )}
        {phone && (scenario.count ?? 1000) > PHONE_MAX_COUNT ? (
          <small className="note">On a phone the map draws at most {PHONE_MAX_COUNT.toLocaleString()} realities, so it stays smooth. Open it on a computer to see all {(scenario.count ?? 1000).toLocaleString()}.</small>
        ) : realities !== (scenario.count ?? 1000) && (
          <small className="note">
            You asked for {(scenario.count ?? 1000).toLocaleString()}; it lands at {realities.toLocaleString()}. The tree branches a whole number of ways at each step, so it gets as close as it can.
          </small>
        )}
        {!phone && (scenario.count ?? 1000) > SLOW_COUNT && (
          <small className="note">Above {SLOW_COUNT.toLocaleString()} the map may feel slower to turn. The odds barely change past 1,000.</small>
        )}
      </section>
      <section className="horizon" title="How far ahead to look. The tree always has five steps after Now; a longer horizon spaces them further apart.">
        <div className="var-head">
          <label htmlFor="v-horizon">Time Horizon</label>
          <output>{horizonLabel(horizon)}</output>
        </div>
        <input
          id="v-horizon"
          type="range"
          min={HORIZON.min}
          max={HORIZON.max}
          step={1}
          value={Math.max(HORIZON.min, horizon)}
          disabled={Boolean(editingFork)}
          onChange={(e) => onHorizon(Number(e.target.value))}
        />
        <div className="ends">
          <span>{horizonLabel(HORIZON.min)}</span>
          <span>{horizonLabel(HORIZON.max)}</span>
        </div>
        <div className="presets" role="group" aria-label="Quick horizons">
          {HORIZON_PRESETS.map(([h, name]) => (
            <button key={h} className={!customHorizon && horizon === h ? 'on' : ''} disabled={Boolean(editingFork)} onClick={() => { setCustomHorizon(false); onHorizon(h) }}>
              {name}
            </button>
          ))}
          <button className={customHorizon || !HORIZON_PRESETS.some(([h]) => h === horizon) ? 'on' : ''} disabled={Boolean(editingFork)} onClick={() => setCustomHorizon((o) => !o)} title="Any horizon from 3 months to 30 years">
            Custom
          </button>
        </div>
        {(customHorizon || !HORIZON_PRESETS.some(([h]) => h === horizon)) && (
          <CustomHorizon horizon={horizon} disabled={Boolean(editingFork)} onHorizon={onHorizon} />
        )}
        {editingFork && <small className="note">The horizon applies to the whole tree. Change it in the base settings.</small>}
      </section>
      {!editingFork && (
        <section className="milestones" title="Moments every reality passes through at the same time. They pinch the spread of futures, like the neck of an hourglass.">
          <div className="var-head">
            <label>Milestones</label>
            <small className="muted">every reality passes through</small>
          </div>
          {milestones.map((m) => (
            <div className="milestone" key={m.id}>
              <div className="var-head">
                <input
                  className="text inline"
                  placeholder="e.g. Funding round, Graduation"
                  value={m.label}
                  onChange={(e) => onMilestones((ms) => ms.map((x) => (x.id === m.id ? { ...x, label: e.target.value } : x)))}
                />
                <output>{m.at > horizon ? 'beyond horizon' : timeLabel(m.at)}</output>
                {tag(`mil:${m.id}`)}
              </div>
              <input
                type="range"
                min={0.25}
                max={horizon}
                step={0.25}
                value={Math.min(m.at, horizon)}
                onChange={(e) => onMilestones((ms) => ms.map((x) => (x.id === m.id ? { ...x, at: Number(e.target.value) } : x)))}
              />
              <div className="milestone-foot">
                <select value={m.kind} onChange={(e) => onMilestones((ms) => ms.map((x) => (x.id === m.id ? { ...x, kind: e.target.value } : x)))}>
                  {Object.entries(MILESTONE_KINDS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <button className="link small" onClick={() => onMilestones((ms) => ms.filter((x) => x.id !== m.id))}>
                  Remove
                </button>
              </div>
            </div>
          ))}
          <button
            className="chip add"
            onClick={() => onMilestones((ms) => [...ms, { id: `m-${Date.now().toString(36)}`, label: '', kind: 'filter', at: Math.max(0.25, Math.round(horizon * 0.3 * 4) / 4) }])}
          >
            + Add a milestone
          </button>
        </section>
      )}
      {groups.map((g, gi) => (
        // Keyed by the decision type, so a new type's sections fade in one after another.
        <details key={`${words.type.id}:${g.id}`} open className="var-group" style={{ '--g': GROUP_COLORS[g.id] ?? '#b26bff', animationDelay: `${gi * 70}ms` }}>
          <summary>
            <span>{g.title}</span>
            <small>{g.subtitle}</small>
          </summary>
          {g.custom && (
            <>
              {g.vars.length === 0 && <p className="note">Something else shapes your future? Add it here and say what it does.</p>}
              {g.vars.map((v) => (
                <div className={v.on ? 'var mine' : 'var mine off'} key={v.key}>
                  <div className="var-head">
                    <button className={v.on ? 'switch on' : 'switch'} onClick={() => toggle(v.key)} title={v.on ? 'Switch off' : 'Switch on'} aria-label="On or off" />
                    <input className="text inline" placeholder="Name it, e.g. Partner's support" value={v.label === 'My variable' ? '' : v.label} onChange={(e) => setExtra(v.key, { label: e.target.value })} />
                    <output>{values[v.key] ?? 50}</output>
                    {v.on && tag(`var:${v.key}`)}
                  </div>
                  <label className="effect">
                    What it does:
                    <select value={v.effect} onChange={(e) => setExtra(v.key, { effect: e.target.value })}>
                      {EFFECTS.map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <input type="range" min={0} max={100} value={values[v.key] ?? 50} disabled={!v.on} onChange={(e) => onChange(v.key, Number(e.target.value))} />
                  <div className="ends edit">
                    <input className="text inline" value={v.lo} aria-label="Low end" onChange={(e) => setExtra(v.key, { lo: e.target.value })} />
                    <input className="text inline right" value={v.hi} aria-label="High end" onChange={(e) => setExtra(v.key, { hi: e.target.value })} />
                  </div>
                  {!editingFork && (
                    <button className="link small" onClick={() => removeExtra(v.key)}>
                      Remove
                    </button>
                  )}
                </div>
              ))}
              {!editingFork && (
                <button className="chip add" onClick={addExtra}>
                  + Add a variable
                </button>
              )}
            </>
          )}
          {!g.custom && g.vars.map((v) => (
            <div className={v.on ? 'var' : 'var off'} key={v.key} title={v.help}>
              <div className="var-head">
                {!editingFork && (
                  <button className={v.on ? 'switch on' : 'switch'} onClick={() => toggle(v.key)} title={v.on ? 'Not relevant? Switch it off' : 'Switch it back on'} aria-label="On or off" />
                )}
                {editWords && !editingFork ? (
                  <input className="text inline" value={v.label} aria-label="Variable name" onChange={(e) => setCustom('vars', v.key, { label: e.target.value })} />
                ) : (
                  <label htmlFor={`v-${v.key}`}>{v.label}</label>
                )}
                {v.kind !== 'choice' && <output>{values[v.key]}</output>}
                {v.on && tag(`var:${v.key}`)}
              </div>
              {v.kind === 'choice' ? (
                <div className="pills" role="group" aria-label={v.label}>
                  {v.options.map(([val, txt]) => (
                    <button key={val} disabled={!v.on} className={values[v.key] === val ? 'on' : ''} onClick={() => onChange(v.key, val)}>
                      {txt}
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <input
                    id={`v-${v.key}`}
                    type="range"
                    min={0}
                    max={100}
                    value={values[v.key]}
                    disabled={!v.on}
                    onChange={(e) => onChange(v.key, Number(e.target.value))}
                  />
                  {editWords && !editingFork ? (
                    <div className="ends edit">
                      <input className="text inline" value={v.lo} aria-label="Low end" onChange={(e) => setCustom('vars', v.key, { lo: e.target.value })} />
                      <input className="text inline right" value={v.hi} aria-label="High end" onChange={(e) => setCustom('vars', v.key, { hi: e.target.value })} />
                    </div>
                  ) : (
                    <div className="ends">
                      <span>{v.lo}</span>
                      <span>{v.hi}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </details>
      ))}
      {editWords && !editingFork && (
        <details open className="events-edit">
          <summary>
            <span>Events</span>
            <small>What can happen along the way</small>
          </summary>
          {EVENTS.map((e) => (
            <input
              key={e.id}
              className="text"
              title={words.events[e.id].text}
              value={words.events[e.id].label}
              aria-label="Event name"
              onChange={(ev) => setCustom('events', e.id, ev.target.value)}
            />
          ))}
        </details>
      )}
      {!editingFork && (
        <button className="link" onClick={onReset}>
          Reset variables to defaults
        </button>
      )}
      {guest && (
        <footer className="guest guest-links">
          <a className="link" href={site('/terms')} target="_blank" rel="noreferrer">User Agreement</a>
          <a className="link" href={site('/privacy')} target="_blank" rel="noreferrer">Privacy Policy</a>
          <a className="link" href={site('/support')} target="_blank" rel="noreferrer">Help</a>
        </footer>
      )}
      {save && <SaveBar save={save} scenario={scenario} />}
    </aside>
  )
}

// ---------- right: the selected reality ----------

// Pinned to the bottom of the inputs: where this scenario is kept, and a button to save it now.
function SaveBar({ save, scenario }) {
  const [flash, setFlash] = useState(false)
  const [ask, setAsk] = useState(false)
  // Sign out sits beside the save button; it asks first if the open map isn't saved.
  const signOut = save.onSignOut && (
    <button className="save-signout" onClick={async () => { if ((await save.onSignOut()) === 'unsaved') setAsk(true) }}>Sign out</button>
  )
  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(false), 1800)
    return () => clearTimeout(t)
  }, [flash])
  if (ask)
    return (
      <div className="save-bar new" role="alertdialog" aria-label="Sign out?">
        <span className="save-what">The map you have open isn't saved to your account. Signing out removes it from this device.</span>
        <div className="save-btns">
          <button className="primary" onClick={() => { setAsk(false); save.onSave() }}>✓ Save first</button>
          <button className="danger" onClick={() => save.onSignOut(true)}>Sign out anyway</button>
          <button onClick={() => setAsk(false)}>Stay signed in</button>
        </div>
      </div>
    )
  const name = (scenario.name ?? '').trim()
  const go = () => {
    save.onSave()
    setFlash(true)
  }
  const { state, envName } = save
  if (state === 'local') return <div className="save-bar"><span className="save-what">✓ Saved {HERE}</span></div>
  if (state === 'signed-out')
    return (
      <div className="save-bar">
        <span className="save-what">Saved {HERE} only</span>
        <button className="primary" onClick={save.onSignIn}>Sign up to save</button>
      </div>
    )
  if (state === 'new')
    return (
      <div className="save-bar new" role="status">
        <span className="save-what">
          <b>New scenario, not saved yet.</b> “{envName}” is unchanged in your account.
        </span>
        <div className="save-btns">
          <button className="primary" onClick={go}>✓ Save as a new environment</button>
          <button onClick={save.onReplace}>Replace “{envName}”</button>
          {signOut}
        </div>
      </div>
    )
  if (state === 'unsaved')
    return (
      <div className="save-bar">
        <span className="save-what">Not saved to your account yet</span>
        <div className="save-btns inline">
          <button className="primary" onClick={go}>✓ Save {name ? 'this scenario' : 'to my account'}</button>
          {signOut}
        </div>
      </div>
    )
  const label = state === 'saving' ? 'Saving…' : state === 'error' ? "Couldn't save. Check your connection." : `✓ Saved to “${envName}”`
  return (
    <div className={state === 'error' ? 'save-bar error' : 'save-bar'}>
      <span className="save-what one-line" title={label}>{label}</span>
      <div className="save-btns inline">
        <button className={state === 'error' ? 'primary' : ''} onClick={go} disabled={state === 'saving'}>
          {state === 'error' ? 'Try again' : flash ? '✓ Saved' : 'Save now'}
        </button>
        {signOut}
      </div>
    </div>
  )
}

// A draggable edge between the map and a panel. Drag it, use the arrow keys
// when it has focus, or double-click it to go back to the default width.
function Splitter({ side, at, width, scale = 1, limits, onResize, onReset }) {
  const clampW = (w) => Math.round(Math.max(limits.min, Math.min(limits.max, w)))
  const onPointerDown = (e) => {
    e.preventDefault()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const startX = e.clientX
    const startW = width
    document.body.classList.add('resizing')
    const move = (ev) => {
      const dx = (ev.clientX - startX) / scale
      onResize(clampW(side === 'left' ? startW + dx : startW - dx))
    }
    const up = () => {
      document.body.classList.remove('resizing')
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  const onKeyDown = (e) => {
    const step = e.shiftKey ? 60 : 20
    const grow = side === 'left' ? 'ArrowRight' : 'ArrowLeft'
    const shrink = side === 'left' ? 'ArrowLeft' : 'ArrowRight'
    if (e.key === grow) onResize(clampW(width + step))
    else if (e.key === shrink) onResize(clampW(width - step))
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <div
      className={`splitter ${side}`}
      style={{ [side]: at - 6 }}
      role="separator"
      aria-orientation="vertical"
      aria-label={side === 'left' ? 'Resize variables panel' : 'Resize details panel'}
      aria-valuenow={width}
      aria-valuemin={limits.min}
      aria-valuemax={limits.max}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={onReset}
    />
  )
}

function RealityPanel({ top, composite, sameTraits, metric, tree, seed, nodeId, focusId, onSelect, onDrill, onUp, onFork, onEditFork, onRemoveFork, onHide, phone, savedGoal, onSave, onPlan, planItem, onPin, onUpdateItem, onWorkspace }) {
  const n = tree.nodes[nodeId]
  const a = ARCHETYPES[n.archetype]
  const story = pathTo(tree, nodeId).slice(1).map((id) => tree.nodes[id])
  const isLeaf = n.children.length === 0
  const out = outcomes(tree, isLeaf ? focusId : nodeId)
  // Odds come from Monte Carlo: thousands of full timelines from this point.
  const [bigRun, setBigRun] = useState(false)
  useEffect(() => setBigRun(false), [nodeId, tree])
  const [kinds, setKinds] = useState(false) // the key to the five kinds of step, opened from the chip
  // The timeline as a plan: a Pursuit plan (make it happen) or a Defense plan (keep it from happening).
  // A draft until it's pinned, then the pinned copy.
  const [drafts, setDrafts] = useState({})
  const [planType, setPlanType] = useState(null) // the plan on show, or null for the timeline
  useEffect(() => {
    setDrafts({})
    setPlanType(null)
  }, [nodeId, tree])
  const pinnedOf = (t) => planItem?.[PLAN_TYPES[t].field] ?? null
  const planOf = (t) => pinnedOf(t) ?? drafts[t] ?? null
  const checklist = planType ? planOf(planType) : null
  const openPlanType = (t) => {
    if (!planOf(t)) setDrafts((d) => ({ ...d, [t]: makeChecklist(tree, story.map((x) => x.id), Date.now(), t) }))
    setPlanType(t)
  }
  // Bad endings are something to defend against; the rest are something to pursue.
  const suggested = ['collapse', 'stall'].includes(n.archetype) ? 'defend' : 'pursue'
  const toggleStep = (id) => {
    const flip = (c) => ({ ...c, steps: c.steps.map((s) => (s.id === id ? { ...s, done: !s.done } : s)) })
    if (pinnedOf(planType)) onUpdateItem(planItem.id, { [PLAN_TYPES[planType].field]: flip(pinnedOf(planType)) })
    else setDrafts((d) => ({ ...d, [planType]: flip(d[planType]) }))
  }
  // Overview sees the reality, Path influences it, Build designs for it.
  const [tab, setTab] = useState('overview')
  // A reality is saved as itself; a branch, as the realities that grow from it.
  const goal = n.depth === 0 ? null : isLeaf ? { kind: 'reality', id: nodeId } : { kind: 'set', ids: subtreeIds(tree, nodeId).filter((id) => !tree.nodes[id].children.length), label: `branch: ${tree.labels[n.depth]}, ${n.event.label}` }
  const saved = goal && savedGoal(goal)
  const [ownStep, setOwnStep] = useState('')
  // Your own action or milestone, added to the plan on show after its last step.
  const addOwnStep = () => {
    const text = ownStep.trim()
    if (!text || !checklist) return
    const last = checklist.steps.at(-1)
    const from = last?.by ?? new Date().toISOString().slice(0, 10)
    const by = new Date(new Date(`${from}T00:00:00`).getTime() + 30 * 864e5).toISOString().slice(0, 10)
    const add = (c) => ({ ...c, steps: [...c.steps, { id: `u-${Date.now().toString(36)}`, cls: 'action', verb: planType === 'defend' ? 'Prevent' : 'Do', text, event: '', when: '', from, by, done: false, mine: true }] })
    if (pinnedOf(planType)) onUpdateItem(planItem.id, { [PLAN_TYPES[planType].field]: add(pinnedOf(planType)) })
    else setDrafts((d) => ({ ...d, [planType]: add(d[planType]) }))
    setOwnStep('')
  }
  const mcFrom = isLeaf ? focusId : nodeId
  const mc = useMemo(() => (isLeaf ? null : simulate(tree, mcFrom, seed, bigRun ? 10000 : 2000)), [tree, mcFrom, seed, bigRun, isLeaf])

  return (
    <aside className="panel right reality">
      {top}
      <div className="panel-head">
        <div className="arch" style={{ '--c': a.color }}>
          <i />
          {a.name}
        </div>
        <button className="icon" onClick={onHide} title="Hide details">
          ›
        </button>
      </div>
      <h2>{n.depth === 0 ? 'Now' : `${tree.labels[n.depth]}: ${n.event.label}`}</h2>
      <div className="reality-sub">
        {n.cls && <ClassChip cls={n.cls} onClick={() => setKinds((k) => !k)} open={kinds} />}
        <span className="muted small">{horizonLabel(tree.horizon)} horizon</span>
        {goal && (
          <button className={saved ? 'chip star on' : 'chip star'} onClick={() => onSave(goal)} title={saved ? 'In Saved' : 'Save to come back to'}>
            {saved ? '★ Saved' : '☆ Save'}
          </button>
        )}
      </div>
      {kinds && <ClassKey onClose={() => setKinds(false)} />}
      {n.depth > 0 && <p className="reality-lede">{n.event.text}</p>}
      <div className="reality-tabs" role="tablist" aria-label="About this reality">
        {[['overview', 'Overview', 'What this reality is like'], ['path', 'Path', 'How it unfolds, and what you can change'], ['build', 'Build', 'A plan to pursue it or defend against it']].map(([id, label, hint]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} title={hint} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="reality-tab" role="tabpanel">
      {n.depth > 0 && (
        <p className="muted">
          This exact path: {oneIn(n.pathP)} · this step: {pct(n.stepP)} likely <InputTag tag="computed" />
        </p>
      )}
      {n.direction != null && tree.directions.length > 0 && (
        <p className="dir-tag" style={{ '--d': DIR_COLORS[n.direction % DIR_COLORS.length] }}>
          <i /> {tree.directions[n.direction]}
        </p>
      )}
      {n.depth === 0 && tree.directions.length > 0 && <DirectionCompare tree={tree} onSelect={onDrill} sameTraits={sameTraits} />}
      <div className="stats">
        <Stat label="For you" value={`${n.score.toFixed(0)} / 100`} bar={n.score} color="#ffc53d" />
        <Stat label={metric} value={`×${n.state.wealth.toFixed(1)}`} />
        <Stat label="Fulfilment" value={n.state.fulfil.toFixed(0)} bar={n.state.fulfil} color="#2fe0b0" />
        <Stat label="Stress" value={n.state.stress.toFixed(0)} bar={n.state.stress} color="#ff4d5e" />
        <Stat label="Energy" value={n.state.energy.toFixed(0)} bar={n.state.energy} color="#ffc53d" />
        <Stat label="Runway" value={`${Math.max(0, n.state.runway).toFixed(0)} mo`} />
        {[['trust', 'Trust', '#7aa2ff'], ['control', 'Control', '#c792ea'], ['standing', 'Standing', '#f78c6c']]
          .filter(([k]) => composite?.weights?.[k] > 0 && n.state[k] != null)
          .map(([k, generic, color]) => (
            <Stat key={k} label={composite.criteria?.[k] ?? generic} value={n.state[k].toFixed(0)} bar={n.state[k]} color={color} />
          ))}
      </div>
      {n.strain && (
        <p className="strain">
          ⚠ Running hot: stress {n.state.stress.toFixed(0)}, energy {n.state.energy.toFixed(0)}. Close to burnout, even though it shows as {ARCHETYPES[n.archetype].name}.
        </p>
      )}
      <blockquote>{a.reflection}</blockquote>
      {composite?.families?.length > 1 && n.depth > 0 && (
        <div className="lens-read">
          <small className="sc-sub">Through each lens</small>
          {composite.families.map((f) => {
            const k = lensShape(n.state, n.t, composite.lens.find((l) => l.id === f.id)?.rules ?? {})
            return (
              <p key={f.id}>
                <i style={{ background: ARCHETYPES[k].color }} /><span className="muted">{f.name}</span> <b>{f.outcomes[k]}</b>
              </p>
            )
          })}
        </div>
      )}
      {!isLeaf && <section>
        <h3>Odds at {horizonLabel(tree.horizon)} from here</h3>
        <p className="muted small">
          Monte Carlo: {mc.runs.toLocaleString()} simulated futures. Ranges are 90% confidence.
        </p>
        <div className="dist">
          {ARCHETYPE_ORDER.map((k) => (
            <div key={k} className="dist-row" title={`${pct(mc.share[k].lo)} to ${pct(mc.share[k].hi)}`}>
              <span className="dist-name">{ARCHETYPES[k].name}</span>
              <span className="dist-bar">
                <i style={{ width: `${mc.share[k].p * 100}%`, background: ARCHETYPES[k].color }} />
                <b style={{ left: `${mc.share[k].lo * 100}%`, width: `${(mc.share[k].hi - mc.share[k].lo) * 100}%` }} />
              </span>
              <span className="dist-val">{pct(mc.share[k].p)}</span>
            </div>
          ))}
        </div>
        <p className="muted small">
          {metric} at the horizon: ×{mc.wealth.p10.toFixed(1)} (bottom 10%) · ×{mc.wealth.p50.toFixed(1)} (median) · ×
          {mc.wealth.p90.toFixed(1)} (top 10%)
        </p>
        {!bigRun && (
          <button className="link" onClick={() => setBigRun(true)}>
            Run 10,000 for tighter ranges
          </button>
        )}
        {!isLeaf && <h3>Most likely endings from here ({out.count.toLocaleString()} realities)</h3>}
        {!isLeaf && <ul className="likely">
          {out.likely.map((l) => (
            <li key={l.id}>
              <button onClick={() => onSelect(l.id)}>
                <i style={{ background: ARCHETYPES[l.archetype].color }} />
                {l.event.label} <span className="muted">· ×{l.state.wealth.toFixed(1)}</span>
              </button>
            </li>
          ))}
        </ul>}
      </section>}
        </div>
      )}

      {tab === 'path' && (
        <div className="reality-tab" role="tabpanel">
          <p className="tab-intro muted">{story.length ? 'Each step that led here. Tap one to see it on the map, or fork a what-if to change what happens from there.' : 'Every reality starts here. Pick a branch on the map to follow it.'}</p>
      <div className="actions">
        {nodeId !== focusId && !isLeaf && (
          <button className="primary" onClick={() => onDrill(nodeId)}>
            Drill into this branch
          </button>
        )}
        {nodeId === focusId && n.parent && (
          <button className="primary" onClick={onUp}>
            Up a level
          </button>
        )}
        {!isLeaf && !n.forked && n.depth > 0 && (
          <button onClick={() => onFork(nodeId)}>◆ Fork a what-if from here</button>
        )}
        {n.forked && (
          <>
            <button onClick={() => onEditFork(nodeId)}>◆ Edit this what-if</button>
            <button className="danger" onClick={() => onRemoveFork(nodeId)}>
              Remove what-if
            </button>
          </>
        )}
      </div>
          {story.length > 0 && (
            <section>
            <h3>How this reality unfolded</h3>
          <ol className="story">
            {story.map((s) => (
              <li key={s.id}>
                <button className="step" onClick={() => onSelect(s.id)}>
                  <span className="when">{tree.labels[s.depth]}</span>
                  <span className="what" style={{ color: ARCHETYPES[s.archetype].color }}>
                    {s.event.label}
                  </span>
                  {s.cls && <ClassChip cls={s.cls} small />}
                  <span className="why">{s.event.text}</span>
                  {s.forked && <span className="trap fork">◆ What-if starts here</span>}
                  {s.notes.map((t) => (
                    <span className="trap" key={t.label}>
                      ⚠ {t.label}: {t.text}
                    </span>
                  ))}
                </button>
                {s.children.length > 0 && (
                  <button className="step-whatif" onClick={() => (s.forked ? onEditFork(s.id) : onFork(s.id))} title="Change your inputs from this point, and see how the realities after it regrow">
                    {s.forked ? '◆ Edit the what-if here' : '◆ What if, from here?'}
                  </button>
                )}
              </li>
            ))}
          </ol>
            </section>
          )}
        </div>
      )}

      {tab === 'build' && (
        <div className="reality-tab" role="tabpanel">
          {story.length === 0 ? (
            <p className="tab-intro muted">Pick a reality on the map to build a plan for it.</p>
          ) : !checklist ? (
            <>
              <h3>Shape your path</h3>
              <p className="tab-intro muted">Turn this reality into steps you control. Outside events may not unfold as modeled, so each plan says what to do either way.</p>
            <div className="plan-picks">
            {[suggested, suggested === 'pursue' ? 'defend' : 'pursue'].map((t) => {
              const pt = PLAN_TYPES[t]
              const pinned = pinnedOf(t)
              const p = pinned && progress(pinned)
              return (
                <button key={t} className={t === suggested ? `turn-plan ${t} suggested` : `turn-plan ${t}`} onClick={() => openPlanType(t)}>
                  <b>
                    {pt.icon} {pt.name}
                  </b>
                  <small>{pinned ? `Pinned · ${p.done} of ${p.total} done` : t === 'pursue' ? 'Make this reality happen' : 'Keep this reality from happening'}</small>
                </button>
              )
            })}
          </div>
            </>
          ) : (
            <>
      {checklist && (
        <section className={`plan-list ${planType}`}>
          <div className="plan-type-tabs" role="tablist" aria-label="Kind of plan">
            {Object.entries(PLAN_TYPES).map(([t, pt]) => (
              <button key={t} role="tab" aria-selected={planType === t} className={planType === t ? 'on' : ''} onClick={() => openPlanType(t)}>
                {pt.icon} {pt.short}
              </button>
            ))}
          </div>
          <div className="plan-list-head">
            <h3>{PLAN_TYPES[planType].name}</h3>
            <span className="muted small">
              {progress(checklist).done} of {checklist.steps.length} done
            </span>
          </div>
          <p className="muted small">
            {planType === 'defend'
              ? 'How to keep this reality from happening: what to do before each step could happen, and the warning signs to watch for.'
              : 'Each step of this reality, as something you can do.'}{' '}
            Dates count from {pinnedOf(planType) ? 'the day you made it' : 'today'} and follow the timeline.
          </p>
          <Checklist steps={checklist.steps} onToggle={toggleStep} />
          {checklist.signs?.length > 0 && (
            <div className="signs">
              <h4>Warning signs to watch for</h4>
              <ul>
                {checklist.signs.map((g) => (
                  <li key={g.id}>
                    <b>If:</b> {g.text}
                    <br />
                    <b>Then:</b> {g.response}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="plan-list-actions">
            {pinnedOf(planType) ? (
              <>
                <span className="pinned">📌 Pinned to your workspace</span>
                {onWorkspace && (
                  <button className="link" onClick={onWorkspace}>
                    Open workspace
                  </button>
                )}
              </>
            ) : (
              <>
                <button className="primary" onClick={() => onPin(checklist)}>
                  📌 Pin to my workspace
                </button>
              </>
            )}
            <button className="link" onClick={() => setPlanType(null)}>
              Choose another plan
            </button>
          </div>
        </section>
      )}
              <div className="own-step">
                <input className="text" value={ownStep} placeholder="Add your own action or milestone" aria-label="Add your own action or milestone" onChange={(e) => setOwnStep(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addOwnStep()} />
                <button onClick={addOwnStep} disabled={!ownStep.trim()} aria-label="Add">
                  +
                </button>
              </div>
            </>
          )}
          {!phone && goal && (
            <button className="link small canvas-link" onClick={() => onPlan(goal)}>
              Or open the full plan canvas →
            </button>
          )}
        </div>
      )}
    </aside>
  )
}

function FactorPanel({ web, id, onSelect, onHide }) {
  const node = web.nodes.find((n) => n.id === id)
  const byId = Object.fromEntries(web.nodes.map((n) => [n.id, n]))
  const end = (x) => x?.id ?? x
  const out = node ? web.links.filter((l) => end(l.source) === id).sort((a, b) => b.strength - a.strength) : []
  const inc = node ? web.links.filter((l) => end(l.target) === id).sort((a, b) => b.strength - a.strength) : []
  const row = (l, other) => {
    const o = byId[other]
    if (!o) return null
    return (
      <li key={`${end(l.source)}>${end(l.target)}`}>
        <button onClick={() => onSelect(o.id)}>
          <i style={{ background: webNodeColor(o) }} />
          <span className={l.trap ? 'eff trap' : l.sign > 0 ? 'eff up' : 'eff down'}>{l.trap ? '⚠' : l.sign > 0 ? '▲' : '▼'}</span>
          {o.label}
        </button>
      </li>
    )
  }
  return (
    <aside className="panel right">
      <div className="panel-head">
        <div className="arch" style={{ '--c': node ? webNodeColor(node) : '#7f8aa3' }}>
          <i />
          {node ? FACTOR_KIND[node.kind] : 'Causal web'}
        </div>
        <button className="icon" onClick={onHide} title="Hide details">
          ›
        </button>
      </div>
      {!node ? (
        <>
          <h2>What drives what</h2>
          <p className="muted">
            Click any node on the map to see what it pushes up or down, and what pushes on it. Your variables are on the left, events and traps in the
            middle, then the states they move, then the outcomes.
          </p>
        </>
      ) : (
        <>
          <h2>{node.label}</h2>
          {node.kind === 'event' && <p className="muted">{pct(node.weight ?? 0)} chance at a typical step in this scenario.</p>}
          {node.kind === 'trap' && (
            <p className="muted">{node.active ? 'ACTIVE with your current settings: it will spring later in some realities.' : 'Not active with your current settings.'}</p>
          )}
          {out.length > 0 && (
            <section>
              <h3>What it drives</h3>
              <ul className="likely factors">{out.map((l) => row(l, end(l.target)))}</ul>
            </section>
          )}
          {inc.length > 0 && (
            <section>
              <h3>What drives it</h3>
              <ul className="likely factors">{inc.map((l) => row(l, end(l.source)))}</ul>
            </section>
          )}
          <p className="muted small">▲ raises it · ▼ lowers it · ⚠ a delayed trap. Click any item to follow the chain.</p>
          <button className="link" onClick={() => onSelect(null)}>
            Clear selection
          </button>
        </>
      )}
    </aside>
  )
}

// ---------- what matters to you ----------
// Where each priority is best seen, and why.
const LOOK = {
  money: [['fractal', 'whether a small edge snowballs'], ['galaxy', 'the rare big wins'], ['cone', 'how far the upside runs']],
  fulfil: [['mindmap', 'the storylines that lead somewhere good'], ['hourglass', 'which first move leads there']],
  calm: [['terrain', 'where pressure tips you over a cliff'], ['lanes', 'what leads to burnout'], ['coral', 'the dead ends to avoid']],
  energy: [['coral', 'where futures break down'], ['lanes', 'what leads to burnout']],
  security: [['terrain', 'how much pressure your plan can take'], ['cone', 'how bad the downside gets'], ['coral', 'the dead ends to avoid']],
  trust: [['mindmap', 'the storylines where trust holds'], ['coral', 'where relationships break down']],
  control: [['hourglass', 'which first move keeps your options open'], ['terrain', 'where pressure takes control away']],
  standing: [['galaxy', 'the rare standout outcomes'], ['mindmap', 'the storylines that build your name']],
}
const VIEW_NAME = Object.fromEntries(VIEWS.map(([k, n]) => [k, n]))

function WhatMatters({ words, weights, custom, onScenario, hasDirections, view, onView }) {
  const total = CRITERIA.reduce((a, [k]) => a + weights[k], 0) || 1
  const ranked = [...CRITERIA].sort((a, b) => weights[b[0]] - weights[a[0]])
  const picks = []
  if (hasDirections) picks.push(['hourglass', 'which direction suits what matters to you'])
  for (const [k] of ranked.slice(0, 2)) for (const x of LOOK[k]) if (!picks.some((p) => p[0] === x[0])) picks.push(x)
  const set = (k, x) => onScenario((sc) => ({ ...sc, weights: { ...weights, [k]: x } }))
  return (
    <section className="values" title="Every reality gets a score out of 100 from these. A future ends well for you when it scores 60 or more.">
      <div className="var-head">
        <label>What matters to you</label>
        <small>{custom ? 'Your weights' : words.type.id === 'composite' ? 'Usual for situations like this' : `Usual for ${words.type.name.toLowerCase()}`}</small>
        <InputTag tag="priority" />
      </div>
      {CRITERIA.filter(([k]) => words.type.id === 'composite' || !['trust', 'control', 'standing'].includes(k) || weights[k] > 0).map(([k, generic]) => { const label = words.type.criteria?.[k] ?? generic; return (
        <div className="value-row" key={k}>
          <span>{k === 'money' ? words.metric : label}</span>
          <input type="range" min={0} max={100} step={5} value={weights[k]} onChange={(e) => set(k, Number(e.target.value))} aria-label={`How much ${k === 'money' ? words.metric : label} matters`} />
          <output>{Math.round((100 * weights[k]) / total)}%</output>
        </div>
      ) })}
      {custom && (
        <button className="link small" onClick={() => onScenario((sc) => ({ ...sc, weights: null }))}>
          Back to the usual weights
        </button>
      )}
      <div className="look">
        <span>Where to look</span>
        {picks.slice(0, 3).map(([k, why]) => (
          <button key={k} className={view === k ? 'chip on' : 'chip'} onClick={() => onView(k)} title={`${VIEW_NAME[k]}: ${why}`}>
            {VIEW_NAME[k]}
            <small>{why}</small>
          </button>
        ))}
      </div>
      <small className="note">A future ends well for you when it scores {GOOD_SCORE} or more out of 100 on these. The answer cards and Details use that score.</small>
    </section>
  )
}

// Where an input comes from. Evidence and assumption can be switched by the person;
// priority (what matters, the lean) and computed (odds, scores) are fixed.
const TAGS = {
  evidence: { name: 'evidence', text: 'A fact you entered or confirmed. Tap to mark it as an assumption again.' },
  assumption: { name: 'assumption', text: "A guess or a default you haven't confirmed. Tap to mark it as a fact." },
  priority: { name: 'priority', text: 'What matters to you, or how much you lean toward a direction.' },
  computed: { name: 'computed', text: 'Worked out by the simulation from your inputs, not from real-world data.' },
}
function InputTag({ tag, onToggle }) {
  const t = TAGS[tag]
  if (onToggle) return <button type="button" className={`in-tag ${tag}`} onClick={onToggle} title={t.text} aria-pressed={tag === 'evidence'}>{t.name}</button>
  return <span className={`in-tag ${tag}`} title={t.text}>{t.name}</span>
}

// What kind of step a node is: decision, action, opportunity, external event or emergent outcome.
function ClassChip({ cls, small, onClick, open }) {
  const c = NODE_CLASSES[cls]
  if (!c) return null
  if (onClick)
    return (
      <button type="button" className="cls-chip" onClick={onClick} aria-expanded={open} title={`${c.name}: ${c.text} Tap for all five kinds.`}>
        <b aria-hidden="true">{c.mark}</b> {c.name}
      </button>
    )
  return (
    <span className={small ? 'cls-chip small' : 'cls-chip'} title={`${c.name}: ${c.text}`}>
      <b aria-hidden="true">{c.mark}</b> {c.name}
    </span>
  )
}

// The five kinds of step, for the legend.
function ClassKey({ onClose }) {
  return (
    <div className="cls-key" role="note">
      {CLASS_ORDER.map((k) => (
        <span key={k} title={NODE_CLASSES[k].text}>
          <b aria-hidden="true">{NODE_CLASSES[k].mark}</b> {NODE_CLASSES[k].name}
        </span>
      ))}
      <button className="icon" onClick={onClose} title="Hide the kinds of step" aria-label="Hide the kinds of step">×</button>
    </div>
  )
}

function Stat({ label, value, bar, color }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {bar != null && (
        <span className="stat-bar">
          <i style={{ width: `${bar}%`, background: color }} />
        </span>
      )}
    </div>
  )
}
