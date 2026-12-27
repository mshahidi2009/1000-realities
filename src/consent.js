// Permission to send a description to Anthropic's AI ("Read my scenario").
// Apple asks for clear permission before personal data goes to an outside AI
// service. The answer is kept on this device, for the signed-in account only, and can
// be withdrawn in the account panel.
let key = null
export const setConsentUser = (id) => { key = `1000-realities:ai-consent:${id}` }

export function hasAiConsent() {
  try { return Boolean(key) && localStorage.getItem(key) === 'yes' } catch { return false }
}
export function setAiConsent(yes) {
  try { yes ? localStorage.setItem(key, 'yes') : localStorage.removeItem(key) } catch { /* private mode: ask again next time */ }
}
