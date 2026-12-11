import Link from 'next/link'
import { StateForm } from '@/components/StateForm'
import { shortDate } from '@/lib/billing'
import { COMMISSION_MONTHS, money, rateForClientNumber } from '@/lib/commission'
import { clientsOf, getContractor, nextClientNumber, payoutsFor } from '@/lib/contractors'
import { requireContractor } from '@/lib/session'
import { logoutOtherDevicesAction } from './actions'

// What a contractor sees: their own clients, what each earned them, and what
// they are owed. Never another contractor's work, and never a client's customers.
export default async function PartnerHome() {
  const me = await requireContractor()
  const [k, clients, payouts, nextN] = await Promise.all([
    getContractor(me.contractor_id), clientsOf(me.contractor_id), payoutsFor(me.contractor_id), nextClientNumber(me.contractor_id),
  ])
  if (!k) return null
  const nextRate = Math.round(rateForClientNumber(nextN) * 100)
  const fourth = Math.ceil(nextN / 4) * 4

  return (
    <main className="owner-main narrow">
      <h1 className="title">Hi {me.name.split(' ')[0]}.</h1>

      <section className="panel figures" aria-label="Your earnings">
        <dl>
          <div><dt>Owed to you now</dt><dd>{money(k.owed)}</dd></div>
          <div><dt>Earned, last 30 days</dt><dd>{money(k.earned_30d)}</dd></div>
          <div><dt>Earned in all / paid to you</dt><dd className="small-dd">{money(k.earned)} / {money(k.paid_out)}</dd></div>
        </dl>
      </section>

      <section className="panel">
        <h2>How you earn</h2>
        <p>
          You get 25% of what each client you bring in pays, for their first {COMMISSION_MONTHS} paid months. Every 4th paying client
          earns you 75% instead.
        </p>
        <p className="strong">
          {nextRate === 75
            ? `Your next paying client is your number ${nextN}: you earn 75% on them.`
            : `Your next paying client is your number ${nextN}, at 25%. Your number ${fourth} earns you 75%.`}
        </p>
        <p className="muted small">A client counts when they make their first payment. <Link href="/partner/leads">Log your leads</Link> so they are held for you for 30 days.</p>
      </section>

      <section className="panel">
        <h2>Your clients <span className="count">{clients.length}</span></h2>
        {clients.length === 0 ? <p className="muted">None yet. When a business you logged as a lead signs up, it shows here.</p> : (
          <ul className="list compact">
            {clients.map((c) => (
              <li key={c.id} className="list-item">
                <div>
                  <div className="strong">{c.client_number ? `${c.client_number}. ` : ''}{c.name}</div>
                  <div className="muted small">
                    {c.commission_rate !== null
                      ? `${Math.round(c.commission_rate * 100)}% · ${Math.min(c.months_paid, COMMISSION_MONTHS)} of ${COMMISSION_MONTHS} months paid`
                      : c.status === 'trial' ? 'On a free trial' : 'Not paying yet'}
                  </div>
                </div>
                <span className="strong nowrap">{money(c.earned)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {payouts.length > 0 && (
        <section className="panel">
          <h2>Paid to you</h2>
          <ul className="list compact">
            {payouts.map((p) => (
              <li key={p.id} className="list-item"><span>{shortDate(p.paid_on)}{p.note ? ` · ${p.note}` : ''}</span><span className="strong">{money(p.amount)}</span></li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel">
        <h2>Your login</h2>
        <StateForm action={logoutOtherDevicesAction} submit="Log out my other devices" busy="Logging out…" secondary />
      </section>
    </main>
  )
}
