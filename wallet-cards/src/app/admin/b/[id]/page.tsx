import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CounterDevices } from '@/components/CounterDevices'
import { listDevices } from '@/lib/devices'
import { StateForm } from '@/components/StateForm'
import { businessActivity, getBusinessRow, PLAN_FEE, PLAN_LABEL } from '@/lib/businesses'
import { shortDate, standing } from '@/lib/billing'
import { money, rateForClientNumber } from '@/lib/commission'
import { listContractors, nextClientNumber } from '@/lib/contractors'
import { listCounts } from '@/lib/dashboard'
import { METHOD_LABEL, paymentsFor, today } from '@/lib/payments'
import { qrSvg } from '@/lib/qr'
import { appUrl, requireOperator } from '@/lib/session'
import {
  contractorForAction, extendTrialAction, logoutBusinessAction, ownerLinkAction, paymentAction, planAction, removePaymentAction, statusAction, forgetCountersAdminAction, pairCounterAdminAction, extrasAction } from '../../actions'
import { siteFor } from '@/lib/site'

export const metadata: Metadata = { title: 'Client', robots: { index: false } }

export default async function BusinessPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOperator()
  const { id } = await params
  const b = await getBusinessRow(id)
  if (!b) notFound()
  const t = today()
  const joinUrl = `${appUrl()}/j/${b.slug}`
  const counterUrl = `${appUrl()}/counter/${b.slug}`
  const [qr, act, counts, payments, contractors, nextN, site] = await Promise.all([
    qrSvg(joinUrl), businessActivity(b.id), listCounts(b.id), paymentsFor(b.id), listContractors(),
    b.contractor_id ? nextClientNumber(b.contractor_id) : Promise.resolve(0),
    siteFor(id),
  ])
  const sb = site!.business
  const s = standing(b, t)
  const when = (d: Date | null) => {
    if (!d) return 'never'
    const days = Math.floor((Date.now() - new Date(d).getTime()) / 864e5)
    return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
  }
  // What the contractor will earn on this client, said plainly.
  const rateLine = !b.contractor_id ? null
    : b.commission_rate !== null
      ? `${b.contractor_name}'s client number ${b.client_number}: ${Math.round(b.commission_rate * 100)}% of the first 12 paid months.`
      : `When they first pay, they become ${b.contractor_name}'s client number ${nextN}, at ${Math.round(rateForClientNumber(nextN) * 100)}% of the first 12 paid months.`

  return (
    <main className="owner-main narrow">
      <Link href="/admin" className="back">All clients</Link>
      <div>
        <h1 className="title">{b.name}</h1>
        <p className={s.warn ? 'check-warn' : 'muted'}>{s.text}</p>
        <p className="muted small">{PLAN_LABEL[b.plan] ?? b.plan} plan · {money(b.monthly_fee)} a month · {b.customers} members</p>
      </div>

      <section className="panel" id="pay">
        <h2>Record a payment</h2>
        <StateForm action={paymentAction.bind(null, b.id)} submit="Save payment" busy="Saving…">
          <div className="pair">
            <div className="field">
              <label htmlFor="amount">Amount, TT$</label>
              <input id="amount" name="amount" type="number" min={1} step="0.01" inputMode="decimal" required defaultValue={b.monthly_fee || undefined} />
            </div>
            <div className="field">
              <label htmlFor="months">Months it covers</label>
              <select id="months" name="months" defaultValue="1">
                {[1, 2, 3, 6, 12].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          </div>
          <div className="pair">
            <div className="field">
              <label htmlFor="method">Paid by</label>
              <select id="method" name="method" defaultValue="bank">
                {Object.entries(METHOD_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="paid_on">Paid on</label>
              <input id="paid_on" name="paid_on" type="date" defaultValue={t} max={t} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="note">Note (optional)</label>
            <input id="note" name="note" maxLength={200} placeholder="e.g. Republic Bank ref 4471" />
          </div>
          <p className="hint">It counts from the end of their last paid month, or from the payment date if they had fallen behind. A trial that pays becomes a paying client.</p>
        </StateForm>
        {payments.length > 0 && (
          <>
            <h3>Payments</h3>
            <ul className="list compact">
              {payments.map((p) => (
                <li key={p.id} className="list-item">
                  <div>
                    <div className="strong">{money(p.amount)} for {p.months} month{p.months === 1 ? '' : 's'}</div>
                    <div className="muted small">
                      {shortDate(p.paid_on)} · {METHOD_LABEL[p.method] ?? p.method} · covers {shortDate(p.covers_from)} to {shortDate(p.covers_to)}
                      {p.note ? ` · ${p.note}` : ''}
                    </div>
                  </div>
                  {p.contractor_name && <span className="muted small nowrap">{money(p.commission)} to {p.contractor_name.split(' ')[0]}</span>}
                </li>
              ))}
            </ul>
            <StateForm action={removePaymentAction.bind(null, b.id)} submit="Remove the newest payment" busy="Removing…" secondary />
          </>
        )}
      </section>

      {(b.status === 'trial' || b.status === 'paused') && (
        <section className="panel">
          <h2>Free trial</h2>
          <p className="muted">
            {b.trial_ends_on ? `Ends ${shortDate(b.trial_ends_on)}.` : 'No end date.'} The card keeps working after the date; you decide when to stop it, with the status at the bottom of this page.
          </p>
          <div className="pair">
            {[7, 14, 30].map((d) => (
              <form key={d} action={extendTrialAction.bind(null, b.id, d)}>
                <button className="btn secondary">Add {d} days</button>
              </form>
            ))}
          </div>
        </section>
      )}

      <section className="panel">
        <h2>Plan and price</h2>
        <StateForm key={`${b.plan}-${b.monthly_fee}`} action={planAction.bind(null, b.id)} submit="Save plan and price" secondary>
          <div className="pair">
            <div className="field">
              <label htmlFor="plan">Plan</label>
              <select id="plan" name="plan" defaultValue={b.plan}>
                {Object.entries(PLAN_LABEL).map(([v, l]) => <option key={v} value={v}>{l} (usually TT${PLAN_FEE[v]})</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="monthly_fee">Monthly price, TT$</label>
              <input id="monthly_fee" name="monthly_fee" type="number" min={0} step="1" required defaultValue={b.monthly_fee} />
            </div>
          </div>
          <p className="hint">Plus and Pro switch on their website and booking. Levels are switched in the card setup.</p>
        </StateForm>
      </section>

      <section className="panel">
        <h2>Client profile</h2>
        <p className="muted small">Their details for the page, your private notes and their brand kit (logos, photos, artwork).</p>
        <Link href={`/admin/b/${b.id}/profile`} className="btn small-btn secondary">Open client profile</Link>
      </section>

      <section className="panel">
        <h2>Website and booking</h2>
        <StateForm action={extrasAction.bind(null, b.id)} submit="Save" secondary>
          <label className="check"><input type="checkbox" name="page_on" value="yes" defaultChecked={sb.page_on} /> Business page</label>
          <label className="check"><input type="checkbox" name="booking_on" value="yes" defaultChecked={sb.booking_on} /> Online booking (needs the page)</label>
        </StateForm>
        {sb.page_on && (
          <p className="muted small">
            <Link href={`/admin/b/${b.id}/site`}>Set up their page</Link>
            {' · '}<a href={`/p/${b.slug}`} target="_blank" rel="noopener noreferrer">Open it</a>
            {' · '}{site!.services.length} services, {site!.hours.length} open days, {site!.photos.length} photos
          </p>
        )}
      </section>

      <section className="panel">
        <h2>Brought in by</h2>
        {b.payments > 0 ? (
          <p className="muted">{rateLine ?? 'Nobody: your own client.'} Fixed now that they have paid.</p>
        ) : (
          <StateForm key={b.contractor_id ?? 'none'} action={contractorForAction.bind(null, b.id)} submit="Save" secondary>
            {rateLine && <p className="muted">{rateLine}</p>}
            <div className="field">
              <label htmlFor="contractor">Contractor</label>
              <select id="contractor" name="contractor" defaultValue={b.contractor_id ?? 'none'}>
                <option value="none">Nobody: my own client</option>
                {contractors.filter((k) => k.active || k.id === b.contractor_id).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
              </select>
            </div>
          </StateForm>
        )}
      </section>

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
        <p className="muted">Lost phone, or staff who left without being removed? This logs the owner and every counter screen out at once.</p>
        <StateForm action={logoutBusinessAction.bind(null, b.id)} submit="Log out the owner and counter everywhere" busy="Logging out…" secondary />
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
        <p className="muted">Staff open this on the shop phone or tablet and log in with a PIN. The owner sets the PINs. It only opens on a device approved below.</p>
        <code className="small">{counterUrl}</code>
        <CounterDevices devices={await listDevices(b.id)} pairAction={pairCounterAdminAction.bind(null, b.id)} forgetAction={forgetCountersAdminAction.bind(null, b.id)} />
      </section>

      <section className="panel">
        <h2>Status</h2>
        {/* Keyed on the status, so it shows the new one when a payment changes it. */}
        <StateForm key={b.status} action={statusAction.bind(null, b.id)} submit="Save status" secondary>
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
