import type { Metadata } from 'next'
import { StateForm } from '@/components/StateForm'
import { TopBar } from '@/components/TopBar'
import { listStaff } from '@/lib/accounts'
import { ownerSummary } from '@/lib/businesses'
import { qrSvg } from '@/lib/qr'
import { appUrl, requireOwner } from '@/lib/session'
import { addStaffAction, removeStaffAction } from './actions'

export const metadata: Metadata = { title: 'Your loyalty card', robots: { index: false } }

export default async function OwnerPage() {
  const me = await requireOwner()
  const [s, staff] = await Promise.all([ownerSummary(me.business_id), listStaff(me.business_id)])
  const joinUrl = `${appUrl()}/j/${s.slug}`
  const counterUrl = `${appUrl()}/counter/${s.slug}`
  const qr = await qrSvg(joinUrl)

  return (
    <main className="page">
      <TopBar title={s.name} who={me.name} />

      <section className="stats" aria-label="Last 30 days">
        <div><b>{s.customers}</b><span>members</span></div>
        <div><b>{s.joined_30d}</b><span>joined, 30 days</span></div>
        <div><b>{s.visits_30d}</b><span>visits, 30 days</span></div>
        <div><b>{s.rewards_30d}</b><span>rewards, 30 days</span></div>
      </section>
      <p className="muted small">Who is due back and who has gone quiet comes in the next update.</p>

      <section className="panel">
        <h2>Counter screen</h2>
        <p className="muted">Open this on the shop phone or tablet. Staff log in with their PIN, then scan cards to stamp them.</p>
        <a className="btn" href={counterUrl}>Open the counter screen</a>
      </section>

      <section className="panel">
        <h2>Staff PINs</h2>
        {staff.length === 0 ? (
          <p className="muted">No staff yet. Add yourself first so you can use the counter.</p>
        ) : (
          <ul className="list compact">
            {staff.map((p) => (
              <li key={p.id} className="list-item">
                <span className="strong">{p.label}</span>
                <form action={removeStaffAction.bind(null, p.id)}>
                  <button className="btn secondary small-btn">Remove</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <StateForm action={addStaffAction} submit="Add staff" busy="Adding…" secondary>
          <div className="pair">
            <div className="field">
              <label htmlFor="label">Name</label>
              <input id="label" name="label" required maxLength={30} />
            </div>
            <div className="field">
              <label htmlFor="pin">PIN (4 to 6 digits)</label>
              <input id="pin" name="pin" type="password" inputMode="numeric" pattern="[0-9]{4,6}" required autoComplete="off" />
            </div>
          </div>
        </StateForm>
      </section>

      <section className="panel">
        <h2>Your join QR code</h2>
        <p className="muted">Customers scan this to get your card. Print it for the counter, or share the link.</p>
        <div className="qr-big" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`QR code for ${joinUrl}`} />
        <code className="small">{joinUrl}</code>
      </section>
    </main>
  )
}
