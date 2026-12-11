import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { StateForm } from '@/components/StateForm'
import { businessActivity, getBusinessRow } from '@/lib/businesses'
import { listCounts } from '@/lib/dashboard'
import { qrSvg } from '@/lib/qr'
import { appUrl, requireOperator } from '@/lib/session'
import { ownerLinkAction, statusAction } from '../../actions'

export const metadata: Metadata = { title: 'Business', robots: { index: false } }

export default async function BusinessPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOperator()
  const { id } = await params
  const b = await getBusinessRow(id)
  if (!b) notFound()
  const joinUrl = `${appUrl()}/j/${b.slug}`
  const counterUrl = `${appUrl()}/counter/${b.slug}`
  const [qr, act, counts] = await Promise.all([qrSvg(joinUrl), businessActivity(b.id), listCounts(b.id)])
  const when = (d: Date | null) => {
    if (!d) return 'never'
    const days = Math.floor((Date.now() - new Date(d).getTime()) / 864e5)
    return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
  }

  return (
    <main className="page">
      <Link href="/admin" className="back">Back to businesses</Link>
      <h1 className="title">{b.name}</h1>
      <p className="muted">{b.customers} members · {b.visits_30d} visits in the last 30 days · {b.plan} plan</p>

      <section className="panel figures" aria-label="How they are using it">
        <h2>How they are using it</h2>
        <dl>
          <div><dt>Last stamp at the counter</dt><dd className="small-dd">{when(act.last_stamp)}</dd></div>
          <div><dt>Visits stamped, last 7 days</dt><dd>{act.visits_7d}</dd></div>
          <div><dt>New members, last 30 days</dt><dd>{act.joined_30d}</dd></div>
          <div><dt>Rewards given, last 30 days</dt><dd>{act.rewards_30d}</dd></div>
          <div><dt>WhatsApp messages sent, last 30 days</dt><dd>{act.messages_30d}</dd></div>
          <div><dt>Due back now / gone quiet</dt><dd>{counts.due} / {counts.quiet}</dd></div>
          <div><dt>Staff PINs</dt><dd>{act.staff}</dd></div>
          <div><dt>Owner last logged in</dt><dd className="small-dd">{when(act.owner_last_login)}</dd></div>
        </dl>
        <p className="muted small">Numbers only. Customer names and notes stay with the business.</p>
      </section>

      <section className="panel">
        <h2>Owner login</h2>
        <p className="muted">
          {b.owner_name}{' '}
          {b.owner_ready ? 'has set a password.' : 'has not set a password yet.'} Make a link and send it on WhatsApp.
          {b.owner_ready ? ' Use this when they forget their password.' : ''}
        </p>
        <StateForm action={ownerLinkAction.bind(null, b.id)} submit={b.owner_ready ? 'Make password reset link' : 'Make login link'} busy="Making link…" />
      </section>

      <section className="panel">
        <h2>Card setup</h2>
        <p className="muted">Colours, rewards, levels, timings and the back of the card. The owner can change these too.</p>
        <Link href={`/admin/b/${b.id}/card`} className="btn secondary">Edit the card</Link>
      </section>

      <section className="panel">
        <h2>Join QR code</h2>
        <p className="muted">Customers scan this to get a card. Print it for the counter, or post the link on Instagram.</p>
        <div className="qr-big" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`QR code for ${joinUrl}`} />
        <code className="small">{joinUrl}</code>
      </section>

      <section className="panel">
        <h2>Counter screen</h2>
        <p className="muted">Staff open this on the shop phone or tablet and log in with a PIN. The owner sets the PINs.</p>
        <code className="small">{counterUrl}</code>
      </section>

      <section className="panel">
        <h2>Status</h2>
        <StateForm action={statusAction.bind(null, b.id)} submit="Save status" secondary>
          <div className="field">
            <label htmlFor="status">Status</label>
            <select id="status" name="status" defaultValue={b.status}>
              <option value="trial">Free trial</option>
              <option value="active">Paying</option>
              <option value="paused">Paused (cards stay visible; no joining or stamping)</option>
              <option value="cancelled">Cancelled (everything closed)</option>
            </select>
          </div>
        </StateForm>
      </section>
    </main>
  )
}
