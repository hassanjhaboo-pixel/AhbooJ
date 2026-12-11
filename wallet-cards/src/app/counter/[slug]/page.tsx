import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { StateForm } from '@/components/StateForm'
import { businessForCounter } from '@/lib/businesses'
import { search } from '@/lib/counter'
import { qrSvg } from '@/lib/qr'
import { appUrl, currentStaff } from '@/lib/session'
import { lockAction, pinAction } from './actions'
import { Scanner } from './Scanner'

export const metadata: Metadata = { title: 'Counter', robots: { index: false } }

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; code?: string }> }

export default async function CounterPage({ params, searchParams }: Props) {
  const { slug } = await params
  const { q, code } = await searchParams
  const b = await businessForCounter(slug)
  if (!b) notFound()
  const staff = await currentStaff(b.id)

  if (!staff) {
    return (
      <main className="page">
        <h1 className="title">{b.name} counter</h1>
        <p className="muted">Type your staff PIN.</p>
        <StateForm action={pinAction.bind(null, slug)} submit="Open counter" busy="Checking…">
          <div className="field">
            <label htmlFor="pin">PIN</label>
            <input id="pin" name="pin" type="password" inputMode="numeric" pattern="[0-9]{4,6}" required autoComplete="off" autoFocus className="pin" />
          </div>
        </StateForm>
      </main>
    )
  }

  // Typed code from under a customer's QR: go straight to them.
  if (typeof code === 'string' && code.trim()) redirect(`/counter/${slug}/c/${encodeURIComponent(code.trim().toUpperCase())}`)

  const results = typeof q === 'string' ? await search(b.id, q) : []
  const joinQr = await qrSvg(`${appUrl()}/j/${b.slug}`)

  return (
    <main className="page">
      <header className="topbar">
        <div>
          <div className="topbar-title">{b.name}</div>
          <div className="muted small">At the counter: {staff.label}</div>
        </div>
        <form action={lockAction.bind(null, slug)}>
          <button className="btn secondary small-btn">Lock</button>
        </form>
      </header>

      <Scanner slug={slug} />

      <form className="inline-form" method="get">
        <input name="code" placeholder="Or type the code under the QR" autoCapitalize="characters" maxLength={8} aria-label="Card code" />
        <button className="btn secondary">Open</button>
      </form>

      <form className="inline-form" method="get">
        <input name="q" defaultValue={q ?? ''} placeholder="Find by name or phone" aria-label="Find a customer" />
        <button className="btn secondary">Find</button>
      </form>

      {typeof q === 'string' && (
        results.length === 0 ? (
          <p className="muted">Nobody found for "{q}".</p>
        ) : (
          <ul className="list compact">
            {results.map((c) => (
              <li key={c.id}>
                <Link className="list-item" href={`/counter/${slug}/c/${c.scan_code}`}>
                  <span className="strong">{c.name}</span>
                  <span className="muted small">ends {c.phone.slice(-4)} · {c.state.stamps} stamps</span>
                </Link>
              </li>
            ))}
          </ul>
        )
      )}

      <details className="panel">
        <summary className="strong">New customer? Show them this QR</summary>
        <div className="qr-big" dangerouslySetInnerHTML={{ __html: joinQr }} role="img" aria-label="Join QR code" />
      </details>
    </main>
  )
}
