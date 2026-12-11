// Book a time: pick a service, then a day, then a time and your details.
// Plain links and one form, so it works on any phone without extra scripts.
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { StateForm } from '@/components/StateForm'
import { bookableDays, bookingSite, slotsOn } from '@/lib/booking'
import { dayLabel, isYmd, timeLabel, zonedTime } from '@/lib/booktime'
import { money } from '@/lib/commission'
import { logoSrc } from '@/lib/logos'
import { requestAction } from './actions'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ service?: string; date?: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await bookingSite((await params).slug)
  return { title: site ? `Book at ${site.business.name}` : 'Booking not found' }
}

export default async function BookPage({ params, searchParams }: Props) {
  const { slug } = await params
  const sp = await searchParams
  const site = await bookingSite(slug)
  if (!site) notFound()
  const b = site.business
  const service = site.services.find((s) => s.id === sp.service)
  const days = service ? await bookableDays(site, service.minutes) : []
  const date = service && sp.date && isYmd(sp.date) && days.some((d) => d.ymd === sp.date) ? sp.date : null
  const slots = service && date ? await slotsOn(site, service.minutes, date) : []
  const here = (q: Record<string, string>) => `/p/${slug}/book?${new URLSearchParams(q)}`
  const logo = logoSrc(b)

  return (
    <main className="page">
      <div className="book-head">
        {logo ? <img src={logo} alt="" className="card-logo" /> : null}
        <div>
          <h1 className="title">Book at {b.name}</h1>
          <Link href={`/p/${slug}`} className="small">Back to {b.name}</Link>
        </div>
      </div>

      <section className="panel">
        <h2>1. Service</h2>
        {site.services.length === 0 && <p className="muted">No services listed yet. Message the business on WhatsApp.</p>}
        <ul className="choice-list">
          {site.services.map((s) => (
            <li key={s.id}>
              <Link href={here({ service: s.id })} className={`choice${s.id === service?.id ? ' picked' : ''}`} aria-current={s.id === service?.id ? 'true' : undefined}>
                <span className="strong">{s.name}</span>
                <span className="muted small">{s.minutes} min{s.price !== null ? ` · ${s.price_from ? 'from ' : ''}${money(Number(s.price))}` : ''}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {service && (
        <section className="panel">
          <h2>2. Day</h2>
          {days.every((d) => d.free === 0) ? (
            <p className="muted">No free times in the next {b.booking_days} days. Message the business on WhatsApp.</p>
          ) : (
            <div className="day-chips">
              {days.map((d) => d.free > 0 ? (
                <Link key={d.ymd} href={here({ service: service.id, date: d.ymd })} className={`chip${d.ymd === date ? ' picked' : ''}`} aria-current={d.ymd === date ? 'true' : undefined}>
                  {dayLabel(zonedTime(d.ymd, 720))}
                </Link>
              ) : (
                <span key={d.ymd} className="chip full">{dayLabel(zonedTime(d.ymd, 720))}<span className="sr-only"> (full)</span></span>
              ))}
            </div>
          )}
        </section>
      )}

      {service && date && (
        <section className="panel">
          <h2>3. Time and your details</h2>
          {slots.length === 0 ? <p className="muted">That day just filled up. Pick another.</p> : (
            <StateForm action={requestAction.bind(null, slug, service.id)} submit={b.booking_auto ? 'Book it' : 'Ask for this time'} busy="Sending…">
              <fieldset className="time-grid">
                <legend className="sr-only">Time</legend>
                {slots.map((t, i) => (
                  <label key={t.toISOString()} className="time-opt">
                    <input type="radio" name="start" value={t.toISOString()} required defaultChecked={i === 0} />
                    <span>{timeLabel(t)}</span>
                  </label>
                ))}
              </fieldset>
              <div className="field">
                <label htmlFor="name">Your name</label>
                <input id="name" name="name" required maxLength={60} autoComplete="name" />
              </div>
              <div className="field">
                <label htmlFor="phone">Your WhatsApp number</label>
                <input id="phone" name="phone" type="tel" inputMode="tel" required autoComplete="tel" />
                <span className="hint">{b.name} will message you here about your booking.</span>
              </div>
              <div className="field">
                <label htmlFor="note">Anything they should know? (optional)</label>
                <textarea id="note" name="note" maxLength={300} rows={2} />
              </div>
              {/* A box people never see. Bots that fill in every box give themselves away. */}
              <div className="trap" aria-hidden="true">
                <label htmlFor="website">Leave this empty</label>
                <input id="website" name="website" tabIndex={-1} autoComplete="off" />
              </div>
              {!b.booking_auto && <p className="muted small">{b.name} confirms your time on WhatsApp.</p>}
              {b.deposit_note && <p className="muted small">{b.deposit_note}</p>}
            </StateForm>
          )}
        </section>
      )}
    </main>
  )
}
