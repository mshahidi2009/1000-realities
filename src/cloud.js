// Accounts and saved environments, on Supabase (project "1000-realities").
//
// An environment is everything that grows one map: the scenario, its variables,
// horizon, layout and forks, plus the realities and plans saved inside it.
// Each account can only read and change its own environments (row-level
// security on public.environments).
//
// The publishable key below is meant to be public: it only allows what the
// database's security rules allow a signed-in user to do with their own rows.

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://urhievzbldpbhlgtqtqw.supabase.co'
const SUPABASE_KEY = 'sb_publishable_RqTQiAdPOwmtcA5pXRz_bw_GyVElw_N'

export const supabase = (() => {
  try {
    return createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: '1000-realities:auth' },
    })
  } catch {
    return null // storage blocked (some sandboxed previews): the app runs without accounts
  }
})()

export const accountsAvailable = Boolean(supabase)

const unwrap = ({ data, error }) => {
  if (error) throw error
  return data
}

// ---------- signing in ----------

const back = () => window.location.origin + window.location.pathname

export const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password }).then(unwrap)
export const signUp = (email, password) => supabase.auth.signUp({ email, password, options: { emailRedirectTo: back() } }).then(unwrap)
export const sendLink = (email) => supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: back(), shouldCreateUser: true } }).then(unwrap)
export const signOut = () => supabase.auth.signOut()

// Errors in plain words.
export function authMessage(e) {
  const m = String(e?.message ?? e ?? '')
  if (/invalid login credentials/i.test(m)) return "That email and password don't match. Try again, or email yourself a sign-in link."
  if (/email not confirmed/i.test(m)) return 'Confirm your email first: open the link we sent you, then sign in.'
  if (/already registered|already been registered/i.test(m)) return 'There is already an account with that email. Sign in instead.'
  if (/password should be at least|weak password/i.test(m)) return 'Choose a longer password: at least 8 characters.'
  if (/rate limit|too many|security purposes/i.test(m)) return 'Too many emails were sent just now. Wait a minute and try again.'
  if (/invalid.*email|email.*invalid/i.test(m)) return "That doesn't look like an email address."
  if (/failed to fetch|network/i.test(m)) return "Couldn't reach the server. Check your connection and try again."
  return m || 'Something went wrong. Try again.'
}

// ---------- environments ----------

export const listEnvironments = () =>
  supabase.from('environments').select('id, name, updated_at, created_at').order('updated_at', { ascending: false }).then(unwrap)

export const getEnvironment = (id) => supabase.from('environments').select('*').eq('id', id).single().then(unwrap)

export const createEnvironment = ({ name, settings, saved }) =>
  supabase.from('environments').insert({ name: cleanName(name), settings, saved: saved ?? [] }).select('id, name, updated_at').single().then(unwrap)

export const updateEnvironment = (id, patch) =>
  supabase
    .from('environments')
    .update(patch.name != null ? { ...patch, name: cleanName(patch.name) } : patch)
    .eq('id', id)
    .select('id, name, updated_at')
    .single()
    .then(unwrap)

export const deleteEnvironment = (id) => supabase.from('environments').delete().eq('id', id).then(unwrap)

export const cleanName = (name) => String(name ?? '').trim().slice(0, 120) || 'Untitled environment'
