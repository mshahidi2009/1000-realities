// The account drawer: sign in or create an account, then see, open, rename
// and delete your saved environments.

import { useEffect, useState } from 'react'
import { authMessage, deleteEnvironment, listEnvironments, sendLink, signIn, signOut, signUp } from './cloud.js'

const when = (iso) => {
  const d = new Date(iso)
  const mins = (Date.now() - d.getTime()) / 60000
  if (mins < 1) return 'just now'
  if (mins < 60) return `${Math.round(mins)} min ago`
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}

const SYNC = {
  saved: 'Saved to your account',
  saving: 'Saving…',
  error: "Couldn't save. It will try again when you change something.",
  idle: '',
}

function SignIn() {
  const [mode, setMode] = useState('in') // in | up
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // { kind: 'err' | 'ok', text }

  const go = async (e) => {
    e.preventDefault()
    if (!email.trim()) return setMsg({ kind: 'err', text: 'Enter your email.' })
    if (password.length < 8) return setMsg({ kind: 'err', text: 'Enter a password of at least 8 characters.' })
    setBusy(true)
    setMsg(null)
    try {
      if (mode === 'in') await signIn(email.trim(), password)
      else {
        const r = await signUp(email.trim(), password)
        if (!r.session) setMsg({ kind: 'ok', text: `Check ${email.trim()} for a link to confirm your account, then come back here and sign in.` })
      }
    } catch (err) {
      setMsg({ kind: 'err', text: authMessage(err) })
    }
    setBusy(false)
  }
  const link = async () => {
    if (!email.trim()) return setMsg({ kind: 'err', text: 'Enter your email first.' })
    setBusy(true)
    setMsg(null)
    try {
      await sendLink(email.trim())
      setMsg({ kind: 'ok', text: `We emailed a sign-in link to ${email.trim()}. Open it on this device.` })
    } catch (err) {
      setMsg({ kind: 'err', text: authMessage(err) })
    }
    setBusy(false)
  }

  return (
    <form className="account-form" onSubmit={go}>
      <p className="muted">
        {mode === 'in' ? 'Sign in to keep your environments and saved realities in your account, on any device.' : 'Create a free account to keep your environments and saved realities, on any device.'}
      </p>
      <label>
        Email
        <input className="text" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Password
        <input className="text" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {msg && <p className={msg.kind === 'err' ? 'account-msg err' : 'account-msg ok'}>{msg.text}</p>}
      <button className="chip go" type="submit" disabled={busy}>
        {busy ? 'One moment…' : mode === 'in' ? 'Sign in' : 'Create account'}
      </button>
      <div className="account-alt">
        {mode === 'in' ? (
          <>
            <button type="button" className="link" onClick={link} disabled={busy}>Forgot your password? Email me a sign-in link</button>
            <span>
              New here? <button type="button" className="link" onClick={() => { setMode('up'); setMsg(null) }}>Create an account</button>
            </span>
          </>
        ) : (
          <span>
            Already have one? <button type="button" className="link" onClick={() => { setMode('in'); setMsg(null) }}>Sign in</button>
          </span>
        )}
      </div>
      <small className="muted">Your realities stay in this browser too, so the app works without an account.</small>
    </form>
  )
}

export default function AccountPanel({ user, envId, envName, sync, notice, onRename, onOpen, onSaveNew, onStartBlank, onDeleted, onClose }) {
  const [envs, setEnvs] = useState(null)
  const [err, setErr] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [newName, setNewName] = useState('')

  const load = () =>
    listEnvironments()
      .then((rows) => {
        setEnvs(rows)
        setErr('')
      })
      .catch((e) => setErr(authMessage(e)))
  useEffect(() => {
    if (user) load()
  }, [user, envId, sync === 'saved'])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <aside className="saved-panel account-panel" aria-label="Your account">
      <div className="panel-head">
        <h2>{user ? 'Your environments' : 'Sign in'}</h2>
        <button className="icon" onClick={onClose} title="Close">
          ✕
        </button>
      </div>
      {!user ? (
        <SignIn />
      ) : (
        <>
          {notice && <p className="account-msg ok">{notice}</p>}
          {envId ? (
            <section className="env-current">
              <small className="sc-sub">On the map now</small>
              <input className="text env-name" value={envName} maxLength={120} aria-label="Environment name" onChange={(e) => onRename(e.target.value)} />
              <small className={sync === 'error' ? 'account-msg err' : 'muted'}>{SYNC[sync] ?? ''}</small>
            </section>
          ) : (
            <section className="env-current">
              <small className="sc-sub">On the map now: not saved to your account</small>
              <div className="env-new">
                <input className="text" placeholder="Name it" value={newName} maxLength={120} onChange={(e) => setNewName(e.target.value)} />
                <button className="chip go" onClick={() => onSaveNew(newName)}>Save to my account</button>
              </div>
            </section>
          )}

          <section>
            <small className="sc-sub">All your environments</small>
            {err && <p className="account-msg err">{err}</p>}
            {!envs && !err && <p className="muted">Loading…</p>}
            {envs?.length === 0 && <p className="muted">None yet.</p>}
            {envs?.map((e) => (
              <div key={e.id} className={e.id === envId ? 'env-row on' : 'env-row'}>
                <div className="env-info">
                  <b>{e.name}</b>
                  <small className="muted">{e.id === envId ? 'Open now · ' : ''}changed {when(e.updated_at)}</small>
                </div>
                {confirm === e.id ? (
                  <span className="env-actions">
                    <button
                      className="chip danger"
                      onClick={() =>
                        deleteEnvironment(e.id)
                          .then(() => {
                            setConfirm(null)
                            onDeleted(e.id)
                            load()
                          })
                          .catch((x) => setErr(authMessage(x)))
                      }
                    >
                      Delete for good
                    </button>
                    <button className="chip" onClick={() => setConfirm(null)}>Keep</button>
                  </span>
                ) : (
                  <span className="env-actions">
                    {e.id !== envId && <button className="chip go" onClick={() => onOpen(e.id)}>Open</button>}
                    <button className="chip" onClick={() => setConfirm(e.id)} title="Delete this environment">Delete</button>
                  </span>
                )}
              </div>
            ))}
          </section>

          <section className="env-make">
            <button className="chip" onClick={() => onSaveNew(`${envName || 'Untitled'} (copy)`)} disabled={!envId}>Save a copy of this one</button>
            <button className="chip" onClick={onStartBlank}>+ Start a new one</button>
          </section>

          <footer className="account-foot">
            <small className="muted">Signed in as {user.email}</small>
            <button className="link" onClick={() => signOut()}>Sign out</button>
          </footer>
        </>
      )}
    </aside>
  )
}

