import type { Metadata } from 'next'
import Link from 'next/link'
import { TopBar } from '@/components/TopBar'
import { listBusinesses } from '@/lib/businesses'
import { requireOperator } from '@/lib/session'

export const metadata: Metadata = { title: 'Operator console', robots: { index: false } }

export default async function AdminPage() {
  const me = await requireOperator()
  const businesses = await listBusinesses()

  return (
    <main className="page wide">
      <TopBar title="Operator console" who={me.name} />
      <div className="row-between">
        <h1 className="title">Businesses</h1>
        <Link className="btn" href="/admin/new">Add business</Link>
      </div>
      {businesses.length === 0 ? (
        <p className="muted">No businesses yet. Add the first one when a client signs.</p>
      ) : (
        <ul className="list">
          {businesses.map((b) => (
            <li key={b.id}>
              <Link href={`/admin/b/${b.id}`} className="list-item">
                <div>
                  <div className="strong">{b.name}</div>
                  <div className="muted small">
                    {b.owner_name ?? 'No owner'} · {b.plan} · {b.status}
                    {b.status === 'trial' && b.trial_ends_on ? ` until ${new Date(b.trial_ends_on).toDateString().slice(4)}` : ''}
                  </div>
                </div>
                <div className="numbers">
                  <span><b>{b.customers}</b> members</span>
                  <span><b>{b.visits_30d}</b> visits, 30 days</span>
                  <span>{b.last_stamp_days === null ? 'No stamps yet' : b.last_stamp_days === 0 ? 'Stamped today' : `Last stamp ${b.last_stamp_days} day${b.last_stamp_days === 1 ? '' : 's'} ago`}</span>
                  {!b.owner_ready && <span className="tag">Owner not logged in yet</span>}
                  {b.owner_ready && (b.last_stamp_days === null || b.last_stamp_days >= 14) && ['active', 'trial'].includes(b.status) && (
                    <span className="tag">Not using it: check in</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
