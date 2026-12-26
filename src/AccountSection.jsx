import { useContext, useState } from 'react'
import { AccountContext, deleteAccount, signOut } from './auth.js'

// Sign out, the legal pages, and deleting the account for good.
export default function AccountSection() {
  const { email } = useContext(AccountContext)
  const [step, setStep] = useState('idle') // idle | confirm | deleting | failed
  const remove = async () => {
    setStep('deleting')
    try {
      await deleteAccount()
    } catch {
      setStep('failed')
    }
  }
  return (
    <details className="account">
      <summary>
        <span>Account</span>
        <small>{email}</small>
      </summary>
      {step === 'idle' ? (
        <div className="account-links">
          <button className="link" onClick={signOut}>Sign out</button>
          <a className="link" href="/terms" target="_blank" rel="noreferrer">User Agreement</a>
          <a className="link" href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>
          <button className="link danger" onClick={() => setStep('confirm')}>Delete account</button>
        </div>
      ) : (
        <div className="account-delete">
          <p>Delete your account, and the scenarios, saved realities and plans on this device? This can't be undone.</p>
          {step === 'failed' && <p className="auth-error" role="alert">Your account wasn't deleted. Check your connection and try again.</p>}
          <button className="chip danger" disabled={step === 'deleting'} onClick={remove}>{step === 'deleting' ? 'Deleting…' : 'Delete my account'}</button>
          <button className="chip" disabled={step === 'deleting'} onClick={() => setStep('idle')}>Keep it</button>
        </div>
      )}
    </details>
  )
}
