// The account drawer: see, open, rename and delete your saved environments,
// sign out, and delete the account. Signing in happens before the app opens (AuthGate.jsx).

import { useEffect, useState } from 'react'
import AccountSection from './AccountSection.jsx'
import { authMessage, deleteEnvironment, listEnvironments } from './cloud.js'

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
  pending: 'New scenario, not saved yet: choose how to save it at the bottom of the inputs.',
  idle: '',
}

export default function AccountPanel({ user, envId, envName, sync, notice, onRename, onOpen, onSaveNew, onStartBlank, onDeleted, onSignOut, onClose }) {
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
        <h2>Your environments</h2>
        <button className="icon" onClick={onClose} title="Close">
          ✕
        </button>
      </div>
      {user && (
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

          <AccountSection email={user.email} onSignOut={onSignOut} />
        </>
      )}
    </aside>
  )
}

