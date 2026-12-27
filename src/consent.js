// Permission to send a description to Anthropic's AI ("Read my scenario").
// Apple asks for clear permission before personal data goes to an outside AI
// service. The answer is kept on this device and can be withdrawn in the account panel.
const KEY = '1000-realities:ai-consent:v1'

export function hasAiConsent() {
  try { return localStorage.getItem(KEY) === 'yes' } catch { return false }
}
export function setAiConsent(yes) {
  try { yes ? localStorage.setItem(KEY, 'yes') : localStorage.removeItem(KEY) } catch { /* private mode: ask again next time */ }
}
