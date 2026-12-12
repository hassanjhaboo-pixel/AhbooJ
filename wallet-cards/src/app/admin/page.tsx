import type { Metadata } from 'next'
import Link from 'next/link'
import { StateForm } from '@/components/StateForm'
import { LiveSearch } from '@/components/LiveSearch'
import { listBusinesses, PLAN_LABEL, type BusinessRow } from '@/lib/businesses'
import { standing } from '@/lib/billing'
import { money } from '@/lib/commission'
import { moneyOverview, today } from '@/lib/payments'
import { requireOperator } from '@/lib/session'
import { logoutMyOtherDevicesAction } from './actions'
import { Explain } from '@/components/Explain'
import { offerOpportunities } from '@/lib/offers'

export const metadata: Metadata = { title: 'Operator console', robots: { index: false } }

// Why a client needs you today, if they do.
function attention(b: BusinessRow, t: string): string | null {
  const s = standing(b, t)
  if (s.warn && b.status !== 'cancelled') return s.text
  if (!b.owner_ready) return 'Owner has not logged in yet'
  if (['active', 'trial'].includes(b.status) && (b.last_stamp_days === null || b.last_stamp_days >= 14)) return 'Not using it: check in'
  return null
}

const NEEDS_SHOWN = 8

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireOperator()
  const q = ((await searchParams).q ?? '').trim().toLowerCase().slice(0, 40)
  const t = today()
  const [businesses, m, chances] = await Promise.all([listBusinesses(), moneyOverview(), offerOpportunities()])
  const needs = businesses.map((b) => ({ b, why: attention(b, t) })).filter((x) => x.why)
  // Name, owner or contractor, so "dana" finds every client Dana brought in.
  const shown = q
    ? businesses.filter((b) => [b.name, b.owner_name, b.contractor_name].some((v) => v?.toLowerCase().includes(q)))
    : businesses

  return (
    <main className="owner-main">
      <div className="row-between">
        <h1 className="title">Clients</h1>
        <Link className="btn" href="/admin/new">Add a client</Link>
      </div>

      <section className="panel figures" aria-label="Money">
        <dl>
          <div><dt>Monthly income from paying clients</dt><dd>{money(m.monthly)}</dd></div>
          <div><dt>Received in the last 30 days</dt><dd>{money(m.received_30d)}</dd></div>
          <div><dt>Paying clients / on free trial</dt><dd>{m.paying} / {m.trials}</dd></div>
          <div><dt>Payments due</dt><dd>{m.overdue}</dd></div>
          <div><dt>Owed to contractors</dt><dd>{money(m.owed)}</dd></div>
        </dl>
        <Explain>Monthly income is what paying clients owe each month at their current price. Payments due is the number to chase first: a friendly WhatsApp the day after it is due works better than waiting a week.</Explain>
      </section>

      {needs.length > 0 && (
        <section className="panel">
          <h2>Needs you <span className="count">{needs.length}</span></h2>
          <ul className="list compact">
            {needs.slice(0, NEEDS_SHOWN).map(({ b, why }) => (
              <li key={b.id}>
                <Link href={`/admin/b/${b.id}`} className="list-item">
                  <span className="strong">{b.name}</span>
                  <span className="check-warn small">{why}</span>
                </Link>
              </li>
            ))}
          </ul>
          {needs.length > NEEDS_SHOWN && <p className="muted small">And {needs.length - NEEDS_SHOWN} more, marked in the list below.</p>}
          <Explain>Overdue payments, owners who never logged in, and shops that stopped stamping. A shop that stops stamping is the first sign a client will cancel, so call them before the bill is due.</Explain>
        </section>
      )}

      {chances.length > 0 && (
        <section className="panel">
          <h2>Offers worth suggesting <span className="count">{chances.length}</span></h2>
          <ul className="list compact">
            {chances.slice(0, 8).map((c) => (
              <li key={c.id}>
                <Link href={`/admin/b/${c.id}?idea=${c.idea}#offers`} className="list-item">
                  <span className="strong">{c.name}</span>
                  <span className="small">{c.why}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Explain>Clients with enough customers gone quiet or stuck after one visit, and no offer running or waiting. Tap one to suggest an offer with the idea already filled in. Results you can show a client are what keep them paying.</Explain>
        </section>
      )}

      <section className="panel">
        <h2>All clients <span className="count">{businesses.length}</span></h2>
        <Explain>Visits in the last 30 days is the number that shows a client is getting value. Use it when you ask for a referral or a price rise.</Explain>
        {businesses.length > 5 && <LiveSearch placeholder="Find by business, owner or contractor" label="Find a client" />}
        {q && shown.length === 0 && <p className="muted">No client matches &quot;{q}&quot;.</p>}
        {businesses.length === 0 ? (
          <p className="muted">No clients yet. Add the first one when a business signs.</p>
        ) : (
          <ul className="list">
            {shown.map((b) => {
              const s = standing(b, t)
              return (
                <li key={b.id}>
                  <Link href={`/admin/b/${b.id}`} className="list-item">
                    <div>
                      <div className="strong">{b.name}</div>
                      <div className="muted small">
                        {PLAN_LABEL[b.plan] ?? b.plan} · {money(b.monthly_fee)} a month{b.contractor_name ? ` · via ${b.contractor_name}` : ''}
                      </div>
                      <div className={`small ${s.warn ? 'check-warn' : 'muted'}`}>{s.text}</div>
                    </div>
                    <div className="numbers">
                      <span><b>{b.customers}</b> members</span>
                      <span><b>{b.visits_30d}</b> visits, 30 days</span>
                      <span>{b.last_stamp_days === null ? 'No stamps yet' : b.last_stamp_days === 0 ? 'Stamped today' : `Last stamp ${b.last_stamp_days} day${b.last_stamp_days === 1 ? '' : 's'} ago`}</span>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>Your login</h2>
        <p className="muted">Lost a phone or logged in on someone else&apos;s? This logs you out everywhere except here.</p>
        <StateForm action={logoutMyOtherDevicesAction} submit="Log out my other devices" busy="Logging out…" secondary />
      </section>
    </main>
  )
}
