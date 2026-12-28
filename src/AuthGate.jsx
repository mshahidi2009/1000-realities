import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { checkCode, hasAgreed, linkResult, recordAgreement, sendCode, signOut, signOutAndClear, workCleared } from './auth.js'
import { supabase } from './cloud.js'
import { setConsentUser } from './consent.js'
import { HERE, isNative } from './native.js'
import { LegalDialog } from './Legal.jsx'
import './auth.css'

// The map is heavy, so it loads only once someone is in.
const App = lazy(() => import('./App.jsx'))

const RESEND_S = 60
const COLORS = ['#ffc53d', '#4da3ff', '#2fe0b0', '#b26bff', '#8fa6d6', '#ff4d5e']

// The product in one picture: one point, four branches a step, 1,024 endings.
function Futures() {
  const ref = useRef()
  useEffect(() => {
    const canvas = ref.current
    const draw = () => {
      const { width: w, height: h } = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = w * dpr
      canvas.height = h * dpr
      const c = canvas.getContext('2d')
      c.scale(dpr, dpr)
      // A small seeded generator, so the tree is the same on every visit.
      let s = 7
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
      const X = [0.05, 0.2, 0.38, 0.58, 0.78, 0.96]
      const grow = (step, y, span, color) => {
        const x = X[step] * w
        if (step === 5) {
          c.globalAlpha = 0.85
          c.fillStyle = color
          c.beginPath()
          c.arc(x + (rnd() - 0.5) * w * 0.05, y, 0.8 + rnd() * 1.3, 0, 7)
          c.fill()
          return
        }
        for (let i = 0; i < 4; i++) {
          const cy = y + ((i - 1.5) / 4) * span + (rnd() - 0.5) * span * 0.22
          const hue = step < 1 ? '#8fa6d6' : step === 1 ? COLORS[Math.floor(rnd() * 6)] : color
          const nx = X[step + 1] * w
          c.globalAlpha = [0.8, 0.6, 0.4, 0.24, 0.13][step]
          c.strokeStyle = hue
          c.lineWidth = [2, 1.3, 0.9, 0.6, 0.5][step]
          c.beginPath()
          c.moveTo(x, y)
          c.bezierCurveTo((x + nx) / 2, y, (x + nx) / 2, cy, nx, cy)
          c.stroke()
          grow(step + 1, cy, span / 3.6, hue)
        }
      }
      grow(0, h / 2, h * 0.76, COLORS[0])
      c.globalAlpha = 1
      c.fillStyle = COLORS[0]
      c.shadowColor = COLORS[0]
      c.shadowBlur = 18
      c.beginPath()
      c.arc(X[0] * w, h / 2, 5, 0, 7)
      c.fill()
    }
    const watch = new ResizeObserver(draw)
    watch.observe(canvas)
    return () => watch.disconnect()
  }, [])
  return <canvas ref={ref} className="auth-tree" aria-hidden="true" />
}

function Agreements({ terms, privacy, onTerms, onPrivacy, onRead }) {
  return (
    <div className="auth-agree">
      <div>
        <input id="agree-terms" type="checkbox" required checked={terms} onChange={(e) => onTerms(e.target.checked)} />
        <span>
          <label htmlFor="agree-terms">I'm 18 or older and I agree to the User Agreement, including its rules protecting the app's intellectual property.</label>{' '}
          <button type="button" className="auth-link" onClick={() => onRead('terms')}>Read the User Agreement</button>
        </span>
      </div>
      <div>
        <input id="agree-privacy" type="checkbox" required checked={privacy} onChange={(e) => onPrivacy(e.target.checked)} />
        <span>
          <label htmlFor="agree-privacy">I have read and agree to the Privacy Policy.</label>{' '}
          <button type="button" className="auth-link" onClick={() => onRead('privacy')}>Read the Privacy Policy</button>
        </span>
      </div>
    </div>
  )
}

function Screen({ children, reading, onRead }) {
  return (
    <div className="auth">
      <Futures />
      <main className="auth-side">
        <p className="brand">1000 Realities</p>
        {children}
      </main>
      {reading && <LegalDialog doc={reading} onClose={() => onRead(null)} />}
    </div>
  )
}

// Skipped for someone coming back to work in this browser, and once they've entered in this tab.
const ENTERED = '1000-realities:entered'
function startsOnMap() {
  try {
    if (sessionStorage.getItem(ENTERED)) return true
    const sc = JSON.parse(localStorage.getItem('1000-realities:v1'))?.scenario
    return Boolean(sc?.name?.trim() || sc?.story?.trim() || JSON.parse(localStorage.getItem('1000-realities:saved:v1'))?.length)
  } catch {
    return false
  }
}

// The iPhone app's front door (the website opens on the map): what this is, and one button into the map. No account needed.
function Home({ onEnter, onLogIn }) {
  const [reading, setReading] = useState(null)
  return (
    <Screen reading={reading} onRead={setReading}>
      <h1>One decision, a thousand ways it could go.</h1>
      <p className="auth-lede">Describe a choice you're facing and see the futures that branch from it: which are likely, which go well for you, and what you can do about each one.</p>
      <button className="auth-go auth-enter" onClick={onEnter}>Explore the map</button>
      <p className="auth-note">
        No account needed. By entering, you confirm you're 18 or older and agree to the{' '}
        <button className="auth-link" onClick={() => setReading('terms')}>User Agreement</button>. The{' '}
        <button className="auth-link" onClick={() => setReading('privacy')}>Privacy Policy</button> explains what we collect.
      </p>
      {supabase && (
        <div className="auth-more">
          <button className="auth-link" onClick={onLogIn}>Log in or sign up</button>
        </div>
      )}
    </Screen>
  )
}

// reason: 'save' when they came here by saving something, otherwise null.
function SignIn({ linkError, reason, onClose }) {
  const [mode, setMode] = useState('signup')
  const [email, setEmail] = useState('')
  const [terms, setTerms] = useState(false)
  const [privacy, setPrivacy] = useState(false)
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [wait, setWait] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(linkError)
  const [reading, setReading] = useState(null)
  const signUp = mode === 'signup'

  useEffect(() => {
    if (!wait) return
    const id = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(id)
  }, [wait])

  const run = async (job, then) => {
    setBusy(true)
    setError(null)
    // The job answers with a message when something went wrong.
    const problem = await job()
    setBusy(false)
    if (problem) setError(problem)
    else then?.()
  }
  const send = () =>
    run(() => sendCode(email.trim(), signUp), () => {
      setSent(true)
      setCode('')
      setWait(RESEND_S)
    })
  const pick = (m) => {
    setMode(m)
    setError(null)
  }

  if (sent) {
    return (
      <Screen>
        <h1>Check your email</h1>
        <p className="auth-lede">We sent a one-time code and link to <b>{email.trim()}</b>. Enter the code here, or open the link.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            run(() => checkCode(email.trim(), code))
          }}
        >
          <label className="auth-label" htmlFor="code">One-time code</label>
          <input
            id="code" className="auth-input auth-code" autoFocus required inputMode="numeric" autoComplete="one-time-code"
            pattern="[0-9]{6,10}" title="The digits from your email" maxLength={10}
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-go" disabled={busy || code.length < 6}>{busy ? 'Checking…' : signUp ? 'Create my account' : 'Log in'}</button>
        </form>
        <div className="auth-more">
          <button className="auth-link" disabled={busy || wait > 0} onClick={send}>{wait ? `Send again in ${wait}s` : 'Send again'}</button>
          <button className="auth-link" onClick={() => { setSent(false); setError(null) }}>Use a different email</button>
          <button className="auth-link" onClick={onClose}>Back to the map</button>
        </div>
      </Screen>
    )
  }

  return (
    <Screen reading={reading} onRead={setReading}>
      {reason === 'save' ? (
        <>
          <h1>Sign up to save your work.</h1>
          <p className="auth-lede">Your map and saved realities go into your account, on any device. Until then, they stay {HERE} only.</p>
        </>
      ) : (
        <h1>One decision, a thousand ways it could go.</h1>
      )}
      <div className="auth-modes" role="group" aria-label="Sign up or log in">
        <button type="button" aria-pressed={signUp} onClick={() => pick('signup')}>Sign up</button>
        <button type="button" aria-pressed={!signUp} onClick={() => pick('login')}>Log in</button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <label className="auth-label" htmlFor="email">Email</label>
        <input
          id="email" className="auth-input" type="email" required autoComplete="email" autoCapitalize="none" spellCheck={false}
          placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)}
        />
        {signUp && <Agreements terms={terms} privacy={privacy} onTerms={setTerms} onPrivacy={setPrivacy} onRead={setReading} />}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="auth-go" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
        <p className="auth-note">No password needed. The email has a one-time code and a one-time link; use whichever is easier.</p>
      </form>
      <div className="auth-more">
        <button className="auth-link" onClick={onClose}>Keep exploring without an account</button>
        {!signUp && (
          <>
            <button className="auth-link" onClick={() => setReading('terms')}>User Agreement</button>
            <button className="auth-link" onClick={() => setReading('privacy')}>Privacy Policy</button>
          </>
        )}
      </div>
    </Screen>
  )
}

// For someone signed in without a recorded agreement to the current version.
function AgreeAgain({ user, onDone, onSignOut }) {
  const [terms, setTerms] = useState(false)
  const [privacy, setPrivacy] = useState(false)
  const [reading, setReading] = useState(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setFailed(false)
    try {
      await recordAgreement(user)
      onDone()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }
  return (
    <Screen reading={reading} onRead={setReading}>
      <h1>Before you continue</h1>
      <p className="auth-lede">Please read and agree to the current User Agreement and Privacy Policy.</p>
      <form onSubmit={submit}>
        <Agreements terms={terms} privacy={privacy} onTerms={setTerms} onPrivacy={setPrivacy} onRead={setReading} />
        {failed && <p className="auth-error" role="alert">That wasn't saved. Check your connection and try again.</p>}
        <button className="auth-go" disabled={busy}>{busy ? 'Saving…' : 'Agree and continue'}</button>
      </form>
      <div className="auth-more"><button className="auth-link" onClick={onSignOut}>Sign out</button></div>
    </Screen>
  )
}

export default function AuthGate() {
  const [user, setUser] = useState(undefined) // undefined: still finding out
  const [link, setLink] = useState({ done: false, error: null })
  // Kept with the user it's about, so one person's agreement never lets the next one in.
  const [answer, setAnswer] = useState({ id: null, is: 'checking' }) // checking | yes | no | failed
  const [attempt, setAttempt] = useState(0)
  const [signIn, setSignIn] = useState(null) // null | 'open' | 'save': the sign-up screen, over the map
  const [home, setHome] = useState(() => isNative && !startsOnMap())
  const enter = () => {
    try { sessionStorage.setItem(ENTERED, '1') } catch { /* storage unavailable */ }
    setHome(false)
  }
  const opened = useRef(false) // once the map is up it stays up, so nothing on it is lost while signing in
  const had = useRef(false)

  useEffect(() => {
    linkResult.then((error) => {
      setLink({ done: true, error })
      if (error) setSignIn('open')
    })
    if (!supabase) return setUser(null)
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Signed out in another tab, which cleared this device: clear this tab too.
      if (had.current && !session && workCleared()) return window.location.reload()
      had.current = Boolean(session)
      // Token refreshes bring a new object for the same person; keep the old one so the map isn't disturbed.
      setUser((u) => (u && u.id === session?.user.id ? u : session?.user ?? null))
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    setConsentUser(user?.id)
    if (!user) return
    let live = true
    const set = (is) => live && setAnswer({ id: user.id, is })
    set('checking')
    hasAgreed(user).then(
      (ok) => set(ok ? 'yes' : 'no'),
      () => set('failed')
    )
    return () => { live = false }
  }, [user, attempt])

  const agreed = answer.id === user?.id ? answer.is : 'checking'
  useEffect(() => {
    if (agreed !== 'yes') return
    setSignIn(null)
    enter()
  }, [agreed])
  const loading = <div className="auth-wait" role="status">Loading…</div>

  const known = user !== undefined && (user || link.done)
  if (!known) return loading
  if (!user || agreed === 'yes') opened.current = true
  if (agreed === 'checking' && user && !opened.current) return loading
  // Someone who came to sign in with work on the map keeps it; otherwise it's the account's own copy, so clear it.
  const onSignOut = opened.current ? signOut : signOutAndClear

  let screen = null
  if (!user && home && !signIn) screen = <Home onEnter={enter} onLogIn={() => setSignIn('open')} />
  else if (!user) screen = signIn && <SignIn linkError={link.error} reason={signIn} onClose={() => { enter(); setSignIn(null); setLink({ done: true, error: null }) }} />
  else if (agreed === 'checking') screen = loading
  else if (agreed === 'no') screen = <AgreeAgain user={user} onDone={() => setAnswer({ id: user.id, is: 'yes' })} onSignOut={onSignOut} />
  else if (agreed === 'failed') {
    screen = (
      <Screen>
        <h1>Couldn't open your account</h1>
        <p className="auth-lede">You're signed in, but we couldn't check your agreements. Check your connection and try again.</p>
        <button className="auth-go" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        <div className="auth-more"><button className="auth-link" onClick={onSignOut}>Sign out</button></div>
      </Screen>
    )
  }
  return (
    <>
      {opened.current && (
        <div className="app-under" inert={Boolean(screen)}>
          <Suspense fallback={loading}>
            {/* The map only learns who someone is once they've agreed, so nothing syncs before that. */}
            <App user={!user ? null : agreed === 'yes' ? user : undefined} onSignIn={setSignIn} />
          </Suspense>
        </div>
      )}
      {/* The map listens for keys on the window; typing here must not reach it. */}
      {screen && <div className="auth-over" onKeyDown={(e) => e.stopPropagation()}>{screen}</div>}
    </>
  )
}
