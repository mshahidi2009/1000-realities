// Permission to send a description to Anthropic's AI ("Read my scenario").
// Apple asks for clear permission before personal data goes to an outside AI
// service. The answer is kept on this device, for the signed-in account only, and can
// be withdrawn in the account panel. Without an account it lasts until the tab closes.
let key = '1000-realities:ai-consent:guest'
let store = () => sessionStorage
export const setConsentUser = (id) => {
  key = `1000-realities:ai-consent:${id ?? 'guest'}`
  store = id ? () => localStorage : () => sessionStorage
}

export function hasAiConsent() {
  try { return store().getItem(key) === 'yes' } catch { return false }
}
export function setAiConsent(yes) {
  try { yes ? store().setItem(key, 'yes') : store().removeItem(key) } catch { /* private mode: ask again next time */ }
}
