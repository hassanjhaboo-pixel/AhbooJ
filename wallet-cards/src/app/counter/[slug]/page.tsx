import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { StateForm } from '@/components/StateForm'
import { businessForCounter } from '@/lib/businesses'
import { recent, search } from '@/lib/counter'
import { LiveSearch } from '@/components/LiveSearch'
import { qrSvg } from '@/lib/qr'
import { appUrl, currentStaff, onCounterDevice } from '@/lib/session'
import { lockAction, pinAction } from './actions'
import { Scanner } from './Scanner'

export const metadata: Metadata = { title: 'Counter', robots: { index: false } }

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; code?: string }> }

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('')
}

export default async function CounterPage({ params, searchParams }: Props) {
  const { slug } = await params
  const { q, code } = await searchParams
  const b = await businessForCounter(slug)
  if (!b) notFound()
  const staff = await currentStaff(b.id)

  if (!staff && !(await onCounterDevice(b.id))) {
    return (
      <main className="page">
        <h1 className="title">{b.name} counter</h1>
        <p>This phone or tablet is not set up as a counter screen yet.</p>
        <p className="muted">For safety, the PIN pad only opens on devices the owner has approved. The owner taps “Set up a counter screen” in their dashboard and opens that link on this device. It takes a few seconds and is done once.</p>
      </main>
    )
  }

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

  const typed = typeof q === 'string' ? q.trim() : ''
  const results = typed ? await search(b.id, typed) : await recent(b.id)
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

      <LiveSearch placeholder="Find by name or last 4 digits" label="Find a customer" />

      <section className="people" aria-label={typed ? 'Search results' : 'Recent customers'}>
        <h2 className="section-title">{typed ? `Matches for "${typed}"` : 'Recent customers'}</h2>
        {results.length === 0 ? (
          <p className="muted">{typed ? 'Nobody found. Try part of the name or the last 4 digits of their number.' : 'No customers yet. Show new customers the QR below.'}</p>
        ) : (
          <ul className="list compact">
            {results.map((c) => (
              <li key={c.id}>
                <Link className="list-item" href={`/counter/${slug}/c/${c.scan_code}`}>
                  <span className="person-name">
                    <span className="avatar" aria-hidden="true">{initials(c.name)}</span>
                    <span className="strong">{c.name}</span>
                  </span>
                  <span className="muted small nowrap">ends {c.phone.slice(-4)} · {c.state.stamps} stamp{c.state.stamps === 1 ? '' : 's'}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="panel">
        <summary className="strong">New customer? Show them this QR</summary>
        <div className="qr-big" dangerouslySetInnerHTML={{ __html: joinQr }} role="img" aria-label="Join QR code" />
      </details>
    </main>
  )
}
