// Sign-in with a one-time code or link, and the record of what each user agreed to.
import { arrival, supabase } from './cloud.js'
import { LEGAL_VERSION } from './legal.js'
import { SITE } from './native.js'

const cleanAddress = () => window.history.replaceState(null, '', window.location.pathname)

const MESSAGES = {
  otp_disabled: "There's no account for that email yet. Choose Sign up to create one.",
  otp_expired: 'That code or link has expired or was already used. Ask for a new one.',
  over_email_send_rate_limit: 'Too many emails sent just now. Wait a minute, then try again.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes, then try again.',
  email_address_invalid: "That email address doesn't look right. Check it and try again.",
  validation_failed: "That doesn't look right. Check it and try again.",
  email_address_not_authorized: "We can't send email to that address yet.",
  signup_disabled: 'New sign-ups are closed at the moment.',
}
const say = (error) => MESSAGES[error.code] ?? "Couldn't reach the sign-in service. Check your connection and try again."

// Finishes sign-in from an emailed link. Runs once per page load; resolves to an error message or null.
export const linkResult = (async () => {
  if (!supabase) return 'This browser is blocking storage, so sign-in can\'t work here. Allow site data or open the app in a normal browser window.'
  const { tokenHash, failed } = arrival
  if (failed) {
    cleanAddress()
    return MESSAGES[failed] ?? MESSAGES.otp_expired
  }
  if (!tokenHash) return null
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'email' })
  cleanAddress()
  return error ? say(error) : null
})()

// Emails a code and link. Signing up carries the agreement along, so it's recorded
// even if the link is opened in a different browser.
export async function sendCode(email, signUp) {
  if (!supabase) return linkResult
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: signUp,
      emailRedirectTo: `${SITE}/`,
      ...(signUp ? { data: { agreed_version: LEGAL_VERSION } } : {}),
    },
  })
  return error ? say(error) : null
}

export async function checkCode(email, token) {
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  return error ? say(error) : null
}

const seenKey = (user) => `1000-realities:agreed:${user.id}`
const remember = (user) => {
  try { localStorage.setItem(seenKey(user), LEGAL_VERSION) } catch { /* storage unavailable */ }
}

export async function recordAgreement(user) {
  const rows = ['terms', 'privacy'].map((document) => ({ document, version: LEGAL_VERSION }))
  const { error } = await supabase.from('agreement_acceptances').insert(rows)
  // 23505: already recorded, for instance from another tab.
  if (error && error.code !== '23505') throw error
  remember(user)
}

// True once this user has a stored agreement to the current version of both documents.
export async function hasAgreed(user) {
  try {
    if (localStorage.getItem(seenKey(user)) === LEGAL_VERSION) return true
  } catch { /* storage unavailable */ }
  const { data, error } = await supabase.from('agreement_acceptances').select('document').eq('version', LEGAL_VERSION)
  if (error) throw error
  if (data.length >= 2) {
    remember(user)
    return true
  }
  if (user.user_metadata?.agreed_version === LEGAL_VERSION) {
    await recordAgreement(user)
    return true
  }
  return false
}

export const signOut = () => supabase.auth.signOut({ scope: 'local' })

// The work kept in this browser: the map, saved items, which environment is open, and past AI readings.
const WORK = ['v1', 'saved:v1', 'env:v1', 'readings:v1'].map((k) => `1000-realities:${k}`)
export const workCleared = () => {
  try { return !localStorage.getItem(WORK[0]) } catch { return false }
}

// Signs out and takes this person's work off the device, so the next visitor starts fresh.
export async function signOutAndClear() {
  try {
    for (const k of WORK) localStorage.removeItem(k)
    sessionStorage.clear()
  } catch { /* storage unavailable */ }
  await signOut()
  window.location.replace('/')
}

export async function deleteAccount() {
  const { error } = await supabase.rpc('delete_my_account')
  if (error) throw error
  await signOut()
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('1000-realities:')) localStorage.removeItem(k)
    sessionStorage.clear()
  } catch { /* storage unavailable */ }
  // Reload so nothing still in memory is saved back to this device.
  window.location.replace('/')
}
