import { useState } from 'react'
import { deleteAccount } from './auth.js'
import { hasAiConsent, setAiConsent } from './consent.js'
import { site } from './native.js'

// Sign out, the legal pages, and deleting the account for good.
export default function AccountSection({ email, onSignOut }) {
  const [step, setStep] = useState('idle') // idle | leave | confirm | deleting | failed
  const [aiOk, setAiOk] = useState(hasAiConsent)
  const remove = async () => {
    setStep('deleting')
    try {
      await deleteAccount()
    } catch {
      setStep('failed')
    }
  }
  return (
    <footer className="account">
      <small className="muted">Signed in as {email}</small>
      {step === 'idle' ? (
        <div className="account-links">
          <button className="link" onClick={async () => { if ((await onSignOut()) === 'unsaved') setStep('leave') }}>Sign out</button>
          <a className="link" href={site('/terms')} target="_blank" rel="noreferrer">User Agreement</a>
          <a className="link" href={site('/privacy')} target="_blank" rel="noreferrer">Privacy Policy</a>
          <a className="link" href={site('/support')} target="_blank" rel="noreferrer">Help and support</a>
          {aiOk && (
            <button className="link" title="Read my scenario will ask again before sending anything" onClick={() => { setAiConsent(false); setAiOk(false) }}>
              Stop sending descriptions to Claude
            </button>
          )}
          <button className="link danger" onClick={() => setStep('confirm')}>Delete account</button>
        </div>
      ) : step === 'leave' ? (
        <div className="account-delete">
          <p>The map you have open isn't saved to your account. Signing out removes it from this device.</p>
          <button className="chip danger" onClick={() => onSignOut(true)}>Sign out anyway</button>
          <button className="chip" onClick={() => setStep('idle')}>Stay signed in</button>
        </div>
      ) : (
        <div className="account-delete">
          <p>Delete your account and all your environments, saved realities and plans, here and on your other devices? This can't be undone.</p>
          {step === 'failed' && <p className="auth-error" role="alert">Your account wasn't deleted. Check your connection and try again.</p>}
          <button className="chip danger" disabled={step === 'deleting'} onClick={remove}>{step === 'deleting' ? 'Deleting…' : 'Delete my account'}</button>
          <button className="chip" disabled={step === 'deleting'} onClick={() => setStep('idle')}>Keep it</button>
        </div>
      )}
    </footer>
  )
}
