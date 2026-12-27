import { useEffect, useRef } from 'react'
import { DOCS } from './legal.js'

// Bracketed values still to be filled in stand out, so they can't be missed.
const fill = (text) => text.split(/(\[[^\]]+\])/).map((t, i) => (i % 2 ? <mark key={i}>{t}</mark> : t))

function LegalText({ doc }) {
  const d = DOCS[doc]
  return (
    <article className="legal">
      <h1>{d.title}</h1>
      <p>{fill(d.intro)}</p>
      {d.sections.map(([heading, ...blocks]) => (
        <section key={heading}>
          <h2>{heading}</h2>
          {blocks.map((b, i) =>
            Array.isArray(b) ? <ul key={i}>{b.map((x) => <li key={x}>{fill(x)}</li>)}</ul> : <p key={i}>{fill(b)}</p>
          )}
        </section>
      ))}
    </article>
  )
}

// Reads over the current screen, so nothing typed is lost.
export function LegalDialog({ doc, onClose }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="legal-dialog"
      aria-label={DOCS[doc].title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="legal-scroll" tabIndex={0}>
        <LegalText doc={doc} />
      </div>
      <button className="auth-go" onClick={onClose}>Close</button>
    </dialog>
  )
}

// The public pages at /terms and /privacy, readable without an account.
export function LegalPage({ doc }) {
  useEffect(() => {
    document.title = `${DOCS[doc].title} · 1000 Realities`
  }, [doc])
  return (
    <div className="legal-page">
      <nav>
        <a href="/">1000 Realities</a>
        {Object.keys(DOCS).filter((d) => d !== doc).map((d) => (
          <a key={d} href={`/${d}`}>{DOCS[d].title}</a>
        ))}
      </nav>
      <LegalText doc={doc} />
    </div>
  )
}
