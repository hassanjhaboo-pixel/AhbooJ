// The customer's own page for one booking: its status, a calendar file,
// WhatsApp to the business, and cancelling while there is still time.
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { StateForm } from '@/components/StateForm'
import { CUSTOMER_CANCEL_HOURS, STATUS_LABEL, bookingByToken, when } from '@/lib/booking'
import { cancelAction } from './actions'

export const metadata: Metadata = { title: 'Your booking', robots: { index: false } }

const HEADLINE: Record<string, string> = {
  requested: 'Request sent', confirmed: 'You are booked in', declined: 'This time was not available',
  cancelled: 'This booking was cancelled', done: 'Thanks for coming in', no_show: 'This booking was missed',
}

export default async function BookingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const view = await bookingByToken(token)
  if (!view) notFound()
  const { booking: k, business: b } = view
  const open = k.status === 'requested' || k.status === 'confirmed'
  const canCancel = open && k.starts_at.getTime() > Date.now() + CUSTOMER_CANCEL_HOURS * 3600_000
  const ask = encodeURIComponent(`Hi, it's ${k.customer_name} about my ${k.service_name} booking on ${when(k)}.`)

  return (
    <main className="page">
      <h1 className="title">{HEADLINE[k.status]}</h1>
      {k.status === 'requested' && <p className="muted">{b.name} will confirm on WhatsApp. This page updates when they do.</p>}
      <section className="panel">
        <dl className="facts">
          <div><dt>What</dt><dd>{k.service_name}</dd></div>
          <div><dt>When</dt><dd>{when(k)}</dd></div>
          <div><dt>Where</dt><dd>{b.name}{b.address ? `, ${b.address}` : ''}</dd></div>
          <div><dt>Status</dt><dd>{STATUS_LABEL[k.status]}</dd></div>
        </dl>
        {open && b.deposit_note && <p className="muted small">{b.deposit_note}</p>}
        {open && b.payment_url && <a className="btn" href={b.payment_url}>Pay the deposit</a>}
      </section>
      {open && <a className="btn secondary" href={`/bk/${token}/ics`}>Add to my calendar</a>}
      {b.whatsapp && <a className="btn secondary" href={`https://wa.me/${b.whatsapp}?text=${ask}`}>Message {b.name}</a>}
      {canCancel && (
        <StateForm action={cancelAction.bind(null, token)} submit="Cancel this booking" busy="Cancelling…" secondary />
      )}
      {open && !canCancel && <p className="muted small">Need to change it? Message {b.name} on WhatsApp.</p>}
      <p className="muted small">Keep this link: it is your booking.</p>
    </main>
  )
}
