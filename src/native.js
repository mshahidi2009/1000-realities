// The iPhone app loads its pages from capacitor://localhost. Links that must reach
// the website (email sign-in links, the legal and support pages, the reading
// service) use its real address there; Capacitor opens outside pages in Safari.
export const isNative = Boolean(window.Capacitor?.isNativePlatform?.())
export const SITE = isNative ? 'https://www.1000-realities.com' : window.location.origin
export const site = (path) => (isNative ? SITE + path : path)
// Where work without an account is kept, in words.
export const HERE = isNative ? 'on this device' : 'in this browser'
