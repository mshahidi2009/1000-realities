import React from 'react'
import { createRoot } from 'react-dom/client'
import AuthGate from './AuthGate.jsx'
import { LegalPage } from './Legal.jsx'
import './styles.css'

// The legal and support pages have public addresses of their own; app stores ask for the links.
const doc = { '/terms': 'terms', '/privacy': 'privacy', '/support': 'support' }[window.location.pathname.replace(/\/$/, '')]

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {doc ? <LegalPage doc={doc} /> : <AuthGate />}
  </React.StrictMode>
)
