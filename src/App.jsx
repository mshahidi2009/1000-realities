import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ForceGraph3D from 'react-force-graph-3d'
import SpriteText from 'three-spritetext'
import * as THREE from 'three'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import {
  ARCHETYPES,
  ARCHETYPE_ORDER,
  HORIZON,
  horizonLabel,
  grow,
  outcomes,
  pathTo,
  subtreeIds,
} from './engine.js'
import { GROUPS, defaultVars } from './variables.js'

const STORAGE_KEY = '1000-realities:v1'
const LAYOUT_KEY = '1000-realities:layout:v1'
// Panel widths: defaults and the range each edge can be dragged across.
const LEFT = { def: 300, min: 220, max: 560 }
const RIGHT = { def: 330, min: 260, max: 620 }
const MIN_MAP = 320

function loadLayout() {
  try {
    const l = JSON.parse(localStorage.getItem(LAYOUT_KEY))
    if (l) return { leftW: l.leftW ?? LEFT.def, rightW: l.rightW ?? RIGHT.def, showLeft: l.showLeft ?? true, showRight: l.showRight ?? true }
  } catch {
    /* defaults */
  }
  return { leftW: LEFT.def, rightW: RIGHT.def, showLeft: true, showRight: true }
}

// ---------- where a reality sits in space ----------
// X: time · Y: material upside (log scale) · Z: fulfilment or stress load
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
// Time is spread on a log scale across the same width whatever the horizon.
const X = (t, h) => (Math.log2(1 + (t * 10) / h) / Math.log2(11)) * 270 - 135
const Y = (w) => clamp(Math.log10(w), -1.6, 2.2) * 78
const Z = (s, mode) => ((mode === 'stress' ? s.stress : s.fulfil) - 50) * 2.2
const jitter = (id, k) => {
  let h = k
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return ((h % 1000) / 1000) * 6
}

const pct = (p) => (p >= 0.1 ? `${(p * 100).toFixed(0)}%` : p >= 0.001 ? `${(p * 100).toFixed(1)}%` : `${(p * 100).toFixed(2)}%`)
const oneIn = (p) => (p > 0.5 ? 'more likely than not' : `about 1 in ${Math.round(1 / p).toLocaleString()}`)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (saved?.vars) return { vars: { ...defaultVars(), ...saved.vars }, seed: saved.seed ?? 1, forks: saved.forks ?? {}, zMode: saved.zMode ?? 'fulfil', horizon: saved.horizon ?? HORIZON.def }
  } catch {
    /* start fresh */
  }
  return { vars: defaultVars(), seed: 1, forks: {}, zMode: 'fulfil', horizon: HORIZON.def }
}

// If a node vanished (say a what-if was removed), fall back to its nearest surviving ancestor.
function nearest(tree, id) {
  while (id && !tree.nodes[id]) id = id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : null
  return id ?? tree.rootId
}

export default function App() {
  const initial = useMemo(loadSaved, [])
  const [vars, setVars] = useState(initial.vars)
  const [forks, setForks] = useState(initial.forks)
  const [seed, setSeed] = useState(initial.seed)
  const [zMode, setZMode] = useState(initial.zMode)
  const [horizon, setHorizon] = useState(initial.horizon)
  // What the simulation actually uses: settles 200 ms after the last slider move.
  const [committed, setCommitted] = useState({ vars: initial.vars, forks: initial.forks, horizon: initial.horizon })
  const [focusId, setFocusId] = useState('r')
  const [selectedId, setSelectedId] = useState('r')
  const [editingFork, setEditingFork] = useState(null)
  const [sprout, setSprout] = useState({ root: 'r', depth: 0 })
  const initialLayout = useMemo(loadLayout, [])
  const [showVars, setShowVars] = useState(initialLayout.showLeft)
  const [showDetails, setShowDetails] = useState(initialLayout.showRight)
  const [leftW, setLeftW] = useState(initialLayout.leftW)
  const [rightW, setRightW] = useState(initialLayout.rightW)
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight })
  const fgRef = useRef()
  const fitOnStop = useRef(true)

  useEffect(() => {
    const id = setTimeout(() => setCommitted({ vars, forks, horizon }), 200)
    return () => clearTimeout(id)
  }, [vars, forks, horizon])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ vars, forks, seed, zMode, horizon }))
  }, [vars, forks, seed, zMode, horizon])

  useEffect(() => {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ leftW, rightW, showLeft: showVars, showRight: showDetails }))
  }, [leftW, rightW, showVars, showDetails])

  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const tree = useMemo(() => grow(committed.vars, seed, committed.forks, committed.horizon), [committed, seed])

  const focus = nearest(tree, focusId)
  const selected = nearest(tree, selectedId)

  // Sprouting: after a reroll or a new what-if, the branch grows out one step at a time.
  useEffect(() => {
    if (sprout.depth >= tree.steps.length - 1) {
      fitOnStop.current = true
      return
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

  const pathSet = useMemo(() => new Set(pathTo(tree, selected)), [tree, selected])

  const graphData = useMemo(() => {
    const nodes = visibleIds.map((id) => {
      const n = tree.nodes[id]
      const x = X(n.t, tree.horizon)
      const y = Y(n.state.wealth) + jitter(id, 7) - 3
      const z = Z(n.state, zMode) + jitter(id, 13) - 3
      return { id, n, x, y, z, fx: x, fy: y, fz: z }
    })
    const shown = new Set(visibleIds)
    const links = visibleIds
      .filter((id) => tree.nodes[id].parent && shown.has(tree.nodes[id].parent))
      .map((id) => {
        const n = tree.nodes[id]
        return { source: n.parent, target: id, p: n.p, arche: n.archetype, onPath: pathSet.has(id) }
      })
    return { nodes, links }
  }, [tree, visibleIds, zMode, pathSet])

  // Glow: a bloom pass makes the archetype colours burn.
  useEffect(() => {
    const fg = fgRef.current
    if (!fg || fg.__bloom) return
    fg.__bloom = true
    fg.postProcessingComposer().addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.75, 0.4, 0.35))
  }, [])

  // Axes and their labels, drawn into the scene.
  useEffect(() => {
    const fg = fgRef.current
    if (!fg) return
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
    const y0 = Y(0.025) - 8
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
    line(V(x0, y0, z0), V(x0, Y(150), z0))
    ;[[0.1, '×0.1'], [1, '×1'], [10, '×10'], [100, '×100']].forEach(([w, txt]) => {
      line(V(x0, Y(w), z0), V(x0 + 4, Y(w), z0))
      label(txt, V(x0 - 10, Y(w), z0), 4)
    })
    label('Material upside ↑', V(x0, Y(150) + 10, z0), 5, '#aab3c5')
    line(V(x0, y0, z0), V(x0, y0, 120))
    label(zMode === 'stress' ? 'Stress load →' : 'Fulfilment & autonomy →', V(x0, y0 - 7, 132), 5, '#aab3c5')
    const scene = fg.scene()
    scene.add(group)
    return () => scene.remove(group)
  }, [zMode, tree.horizon, tree.steps, tree.labels])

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

  const onNodeClick = useCallback(
    (g) => {
      const n = g.n
      if (n.id === selected && n.id !== focus && n.children.length) drillTo(n.id)
      else setSelectedId(n.id)
    },
    [selected, focus, drillTo]
  )

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest('input, textarea, select')) return
      if (e.key === 'Escape') goUp()
      if (e.key === 'Enter' && selected !== focus && tree.nodes[selected]?.children.length) drillTo(selected)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goUp, drillTo, selected, focus, tree])

  const reroll = () => {
    setSeed((s) => s + 1)
    setSprout({ root: 'r', depth: 0 })
  }

  const forkHere = () => {
    const n = tree.nodes[selected]
    setForks((f) => ({ ...f, [n.id]: { ...n.vars } }))
    setCommitted((c) => ({ ...c, forks: { ...c.forks, [n.id]: { ...n.vars } } }))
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

  // The variables panel edits the base settings, or the what-if being edited.
  const editingVars = editingFork && forks[editingFork] ? forks[editingFork] : vars
  const setVar = (key, value) => {
    if (editingFork && forks[editingFork]) {
      setForks((f) => ({ ...f, [editingFork]: { ...f[editingFork], [key]: value } }))
    } else {
      setVars((v) => ({ ...v, [key]: value }))
    }
  }

  // ---------- 3D accessors ----------

  const nodeThreeObject = useCallback(
    (g) => {
      const n = g.n
      const isSel = n.id === selected
      const isFocus = n.id === focus
      if (!isSel && !isFocus && !n.forked) return null
      const text = n.forked && !isSel && !isFocus ? '◆ what-if' : n.depth === 0 ? 'Now' : `${tree.labels[n.depth]} · ${n.event.label}`
      const s = new SpriteText(text)
      s.textHeight = isSel ? 5 : 4
      s.color = isSel ? '#ffffff' : n.forked ? '#e3c8ff' : '#c9d0de'
      s.backgroundColor = isSel ? 'rgba(20,24,38,0.85)' : false
      s.padding = 2
      s.borderRadius = 3
      s.position.y = 9
      return s
    },
    [selected, focus, tree]
  )

  const nodeLabel = useCallback((g) => {
    const n = g.n
    const a = ARCHETYPES[n.archetype]
    if (n.depth === 0) return '<b>Now</b><br>Where every reality begins'
    return `<div class="tip"><b>${esc(tree.labels[n.depth])}</b> · ${esc(n.event.label)}<br>
      <span style="color:${a.color}">● ${esc(a.name)}</span><br>
      Wealth ×${n.state.wealth.toFixed(1)} · Fulfilment ${n.state.fulfil.toFixed(0)} · Stress ${n.state.stress.toFixed(0)}<br>
      Weight ${pct(n.p)}${n.notes.length ? `<br><span style="color:#ff8a95">⚠ ${esc(n.notes[0].label)}</span>` : ''}</div>`
  }, [tree])

  // Panel widths actually used: never squeeze the map below MIN_MAP.
  const lw = showVars ? Math.min(leftW, Math.max(LEFT.min, size.w - MIN_MAP - (showDetails ? RIGHT.min : 0))) : 0
  const rw = showDetails ? Math.min(rightW, Math.max(RIGHT.min, size.w - MIN_MAP - lw)) : 0
  const graphW = Math.max(MIN_MAP, size.w - lw - rw)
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

  return (
    <div className="app" style={{ gridTemplateColumns: `${lw}px 1fr ${rw}px` }}>
      {showVars ? (
        <VariablesPanel
          values={editingVars}
          onChange={setVar}
          editingFork={
            editingFork && forks[editingFork] && tree.nodes[editingFork]
              ? { ...tree.nodes[editingFork], label: tree.labels[tree.nodes[editingFork].depth] }
              : null
          }
          horizon={horizon}
          onHorizon={(h) => {
            setHorizon(h)
            setSprout({ root: 'r', depth: 0 })
            fitOnStop.current = true
          }}
          onStopEditing={() => setEditingFork(null)}
          onHide={() => setShowVars(false)}
          onReset={() => setVars(defaultVars())}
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
          backgroundColor="#05070d"
          showNavInfo={false}
          nodeId="id"
          nodeLabel={nodeLabel}
          nodeVal={(g) => (g.n.depth === 0 ? 4 : g.id === selected ? 6 : 0.5 + Math.min(5, Math.sqrt(g.n.p * 1024) * 0.9))}
          nodeRelSize={2.4}
          nodeColor={(g) => ARCHETYPES[g.n.archetype].color}
          nodeOpacity={0.95}
          nodeResolution={10}
          nodeThreeObject={nodeThreeObject}
          nodeThreeObjectExtend
          linkColor={(l) => (l.onPath ? '#ffffff' : ARCHETYPES[l.arche].color)}
          linkOpacity={0.4}
          linkWidth={(l) => (l.onPath ? 1.6 : clamp(Math.sqrt(l.p * 1024) * 0.35, 0.1, 2.6))}
          linkResolution={4}
          enableNodeDrag={false}
          onNodeClick={onNodeClick}
          onBackgroundClick={() => setSelectedId(focus)}
          d3AlphaDecay={0.2}
          cooldownTicks={10}
          onEngineStop={() => {
            if (fitOnStop.current) {
              fitOnStop.current = false
              fgRef.current?.zoomToFit(700, 30)
            }
          }}
        />

        <header className="topbar">
          {!showVars && (
            <button className="chip" onClick={() => setShowVars(true)}>
              ☰ Variables
            </button>
          )}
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
          <div className="toggles">
            <div className="seg" role="group" aria-label="Depth axis shows">
              <button className={zMode === 'fulfil' ? 'on' : ''} onClick={() => setZMode('fulfil')}>
                Fulfilment
              </button>
              <button className={zMode === 'stress' ? 'on' : ''} onClick={() => setZMode('stress')}>
                Stress
              </button>
            </div>
            <button className="chip" onClick={reroll} title="Same variables, different luck">
              ↻ Reroll fate · world #{seed}
            </button>
            <button className="chip" onClick={toggleMapOnly} title={mapOnly ? 'Bring back both panels' : 'Hide both panels and give the map the whole window'}>
              {mapOnly ? '⤡ Show panels' : '⤢ Map only'}
            </button>
            {!showDetails && !mapOnly && (
              <button className="chip" onClick={() => setShowDetails(true)}>
                Details ‹
              </button>
            )}
          </div>
        </header>

        <div className="legend">
          {ARCHETYPE_ORDER.map((a) => (
            <span key={a}>
              <i style={{ background: ARCHETYPES[a].color, boxShadow: `0 0 8px ${ARCHETYPES[a].color}` }} />
              {ARCHETYPES[a].name}
            </span>
          ))}
          <span className="hint">Branch thickness = probability · click twice to drill in · Esc to go up</span>
        </div>
      </main>

      {showDetails ? (
      <RealityPanel
        onHide={() => setShowDetails(false)}
        tree={tree}
        nodeId={selected}
        focusId={focus}
        onSelect={setSelectedId}
        onDrill={drillTo}
        onUp={goUp}
        onFork={forkHere}
        onEditFork={(id) => {
          setEditingFork(id)
          setShowVars(true)
        }}
        onRemoveFork={removeFork}
      />
      ) : (
        <div />
      )}
        {showVars && (
          <Splitter
            side="left"
            at={lw}
            width={lw}
            limits={{ min: LEFT.min, max: Math.min(LEFT.max, size.w - rw - MIN_MAP) }}
            onResize={setLeftW}
            onReset={() => setLeftW(LEFT.def)}
          />
        )}
        {showDetails && (
          <Splitter
            side="right"
            at={rw}
            width={rw}
            limits={{ min: RIGHT.min, max: Math.min(RIGHT.max, size.w - lw - MIN_MAP) }}
            onResize={setRightW}
            onReset={() => setRightW(RIGHT.def)}
          />
        )}
    </div>
  )
}

// ---------- left: the variables ----------

function VariablesPanel({ values, onChange, editingFork, onStopEditing, onHide, onReset, horizon, onHorizon }) {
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
        <p className="lede">Set your variables. Every change regrows the tree of realities.</p>
      )}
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
          value={horizon}
          disabled={Boolean(editingFork)}
          onChange={(e) => onHorizon(Number(e.target.value))}
        />
        <div className="ends">
          <span>{horizonLabel(HORIZON.min)}</span>
          <span>{horizonLabel(HORIZON.max)}</span>
        </div>
        <div className="presets" role="group" aria-label="Quick horizons">
          {[1, 2, 3, 5, 10, 20].map((h) => (
            <button key={h} className={horizon === h ? 'on' : ''} disabled={Boolean(editingFork)} onClick={() => onHorizon(h)}>
              {h}y
            </button>
          ))}
        </div>
        {editingFork && <small className="note">The horizon applies to the whole tree. Change it in the base settings.</small>}
      </section>
      {GROUPS.map((g) => (
        <details key={g.id} open>
          <summary>
            <span>{g.title}</span>
            <small>{g.subtitle}</small>
          </summary>
          {g.vars.map((v) => (
            <div className="var" key={v.key} title={v.help}>
              <div className="var-head">
                <label htmlFor={`v-${v.key}`}>{v.label}</label>
                {v.kind !== 'choice' && <output>{values[v.key]}</output>}
              </div>
              {v.kind === 'choice' ? (
                <div className="pills" role="group" aria-label={v.label}>
                  {v.options.map(([val, txt]) => (
                    <button key={val} className={values[v.key] === val ? 'on' : ''} onClick={() => onChange(v.key, val)}>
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
                    onChange={(e) => onChange(v.key, Number(e.target.value))}
                  />
                  <div className="ends">
                    <span>{v.lo}</span>
                    <span>{v.hi}</span>
                  </div>
                </>
              )}
            </div>
          ))}
        </details>
      ))}
      {!editingFork && (
        <button className="link" onClick={onReset}>
          Reset variables to defaults
        </button>
      )}
    </aside>
  )
}

// ---------- right: the selected reality ----------

// A draggable edge between the map and a panel. Drag it, use the arrow keys
// when it has focus, or double-click it to go back to the default width.
function Splitter({ side, at, width, limits, onResize, onReset }) {
  const clampW = (w) => Math.round(Math.max(limits.min, Math.min(limits.max, w)))
  const onPointerDown = (e) => {
    e.preventDefault()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const startX = e.clientX
    const startW = width
    document.body.classList.add('resizing')
    const move = (ev) => {
      const dx = ev.clientX - startX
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

function RealityPanel({ tree, nodeId, focusId, onSelect, onDrill, onUp, onFork, onEditFork, onRemoveFork, onHide }) {
  const n = tree.nodes[nodeId]
  const a = ARCHETYPES[n.archetype]
  const story = pathTo(tree, nodeId).slice(1).map((id) => tree.nodes[id])
  const out = outcomes(tree, n.children.length ? nodeId : focusId)
  const isLeaf = n.children.length === 0

  return (
    <aside className="panel right">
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
      {n.depth > 0 && (
        <p className="muted">
          Weight {pct(n.p)} of all realities ({oneIn(n.p)})
        </p>
      )}

      <div className="stats">
        <Stat label="Wealth" value={`×${n.state.wealth.toFixed(1)}`} />
        <Stat label="Fulfilment" value={n.state.fulfil.toFixed(0)} bar={n.state.fulfil} color="#2fe0b0" />
        <Stat label="Stress" value={n.state.stress.toFixed(0)} bar={n.state.stress} color="#ff4d5e" />
        <Stat label="Energy" value={n.state.energy.toFixed(0)} bar={n.state.energy} color="#ffc53d" />
        <Stat label="Runway" value={`${Math.max(0, n.state.runway).toFixed(0)} mo`} />
      </div>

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
          <button onClick={onFork}>◆ Fork a what-if from here</button>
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
                  <span className="why">{s.event.text}</span>
                  {s.forked && <span className="trap fork">◆ What-if starts here</span>}
                  {s.notes.map((t) => (
                    <span className="trap" key={t.label}>
                      ⚠ {t.label}: {t.text}
                    </span>
                  ))}
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <blockquote>{a.reflection}</blockquote>

      <section>
        <h3>
          Where {out.count.toLocaleString()} realities land at {horizonLabel(tree.horizon)}
          {n.children.length ? ' from here' : ' in this view'}
        </h3>
        <div className="dist">
          {ARCHETYPE_ORDER.map((k) => (
            <div key={k} className="dist-row">
              <span className="dist-name">{ARCHETYPES[k].name}</span>
              <span className="dist-bar">
                <i style={{ width: `${out.share[k] * 100}%`, background: ARCHETYPES[k].color }} />
              </span>
              <span className="dist-val">{pct(out.share[k])}</span>
            </div>
          ))}
        </div>
        <h3>Most likely endings</h3>
        <ul className="likely">
          {out.likely.map((l) => (
            <li key={l.id}>
              <button onClick={() => onSelect(l.id)}>
                <i style={{ background: ARCHETYPES[l.archetype].color }} />
                {l.event.label} <span className="muted">· ×{l.state.wealth.toFixed(1)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </aside>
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
