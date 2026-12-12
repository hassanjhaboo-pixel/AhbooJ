import type { Metadata } from 'next'
import { Explain } from '@/components/Explain'
import { notFound } from 'next/navigation'
import { BookingButtons } from '@/components/BookingButtons'
import { StateForm } from '@/components/StateForm'
import { bookingMessage, listBookings, shortWhen, STATUS_LABEL, unmarkedBookings, waitingBookings, type Booking } from '@/lib/booking'
import { addDays, localYmd, zonedTime } from '@/lib/booktime'
import { whatsappLink } from '@/lib/compose'
import { siteFor, type SiteBusiness } from '@/lib/site'
import { appUrl, requireOwner } from '@/lib/session'
import { addBookingAction, bookingStatusAction } from '../actions'

export const metadata: Metadata = { title: 'Bookings', robots: { index: false } }

function Row({ k, children }: { k: Booking; children?: React.ReactNode }) {
  return (
    <li className="booking-row">
      <div className="booking-when">{shortWhen(k)}</div>
      <div className="booking-who">
        <span className="strong">{k.customer_name}</span> <span className="muted">· {k.service_name}</span>
        {k.note && <p className="muted small">“{k.note}”</p>}
      </div>
      {children}
    </li>
  )
}

const remind = (k: Booking, b: SiteBusiness) => whatsappLink(k.phone, bookingMessage('reminder', k, b, `${appUrl()}/bk/${k.token}`))

export default async function OwnerBookingsPage() {
  const me = await requireOwner()
  const site = await siteFor(me.business_id)
  if (!site || !site.business.booking_on) notFound()
  const b = site.business
  const today = localYmd(new Date())
  const [waiting, coming, unmarked] = await Promise.all([
    waitingBookings(b.id),
    listBookings(b.id, new Date(), zonedTime(addDays(today, 14), 0)),
    unmarkedBookings(b.id),
  ])
  const confirmed = coming.filter((k) => k.status === 'confirmed')

  return (
    <main className="owner-main">
      <section className="hello">
        <h1 className="title">Bookings</h1>
        <p className="muted">
          {waiting.length ? `${waiting.length} waiting for your answer.` : 'Nothing waiting for an answer.'}{' '}
          Your booking link: <a href={`/p/${b.slug}/book`} target="_blank" rel="noopener noreferrer">{`${appUrl().replace(/^https?:\/\//, '')}/p/${b.slug}/book`}</a>
        </p>
      </section>

      {waiting.length > 0 && (
        <section className="panel">
          <h2>Waiting for you</h2>
          <Explain>Answer requests quickly. Someone who asked for a time is ready to come now, and the longer they wait, the more likely they book somewhere else.</Explain>
          <ul className="booking-list">
            {waiting.map((k) => (
              <Row key={k.id} k={k}>
                <BookingButtons id={k.id} action={bookingStatusAction}
                  options={[{ status: 'confirmed', label: 'Confirm' }, { status: 'declined', label: 'Decline', quiet: true }]} />
              </Row>
            ))}
          </ul>
        </section>
      )}

      <section className="panel">
        <h2>Next 14 days</h2>
        <Explain>A reminder the day before cuts no-shows. Send it from here with one tap; it opens WhatsApp with the time and address filled in.</Explain>
        {confirmed.length === 0 ? <p className="muted">No confirmed bookings yet.</p> : (
          <ul className="booking-list">
            {confirmed.map((k) => (
              <Row key={k.id} k={k}>
                <div className="booking-buttons">
                  <a className="btn small-btn secondary" href={remind(k, b)} target="_blank" rel="noopener noreferrer">Send reminder</a>
                  <BookingButtons id={k.id} action={bookingStatusAction} options={[{ status: 'cancelled', label: 'Cancel', quiet: true }]} />
                </div>
              </Row>
            ))}
          </ul>
        )}
      </section>

      {unmarked.length > 0 && (
        <section className="panel">
          <h2>Did they come?</h2>
          <Explain>Marking who came and who did not shows you your real no-show rate. If it is high, add a deposit note and a payment link in the booking rules.</Explain>
          <p className="muted small">Marking no-shows shows you who to ask for a deposit next time.</p>
          <ul className="booking-list">
            {unmarked.map((k) => (
              <Row key={k.id} k={k}>
                <BookingButtons id={k.id} action={bookingStatusAction}
                  options={[{ status: 'done', label: 'Came' }, { status: 'no_show', label: STATUS_LABEL.no_show, quiet: true }]} />
              </Row>
            ))}
          </ul>
        </section>
      )}

      <section className="panel">
        <h2>Add a booking</h2>
        <Explain>Add bookings that came by phone or in person, so your diary and reminders are all in one place.</Explain>
        <p className="muted small">For bookings made by phone or in person. It goes straight in as confirmed.</p>
        {site.services.filter((s) => s.active).length === 0 ? (
          <p className="muted">Add your services on the <a href="/owner/site">Website</a> page first.</p>
        ) : (
          <StateForm action={addBookingAction} submit="Add booking" busy="Adding…">
            <div className="field">
              <label htmlFor="service_id">Service</label>
              <select id="service_id" name="service_id" required>
                {site.services.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="pair">
              <div className="field">
                <label htmlFor="date">Date</label>
                <input id="date" name="date" type="date" required min={today} defaultValue={today} />
              </div>
              <div className="field">
                <label htmlFor="time">Time</label>
                <input id="time" name="time" type="time" required step={900} />
              </div>
            </div>
            <div className="pair">
              <div className="field">
                <label htmlFor="name">Name</label>
                <input id="name" name="name" required maxLength={60} autoComplete="off" />
              </div>
              <div className="field">
                <label htmlFor="phone">WhatsApp number</label>
                <input id="phone" name="phone" required inputMode="tel" autoComplete="off" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="note">Note (optional)</label>
              <input id="note" name="note" maxLength={300} />
            </div>
          </StateForm>
        )}
      </section>
    </main>
  )
}
