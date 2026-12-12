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
  contractorForAction, extendTrialAction, logoutBusinessAction, ownerLinkAction, paymentAction, planAction, removePaymentAction, statusAction, forgetCountersAdminAction, pairCounterAdminAction, extrasAction,
  suggestOfferAction, withdrawOfferAction } from '../../actions'
import { Explain } from '@/components/Explain'
import { OfferForm } from '@/components/OfferForm'
import { listOffers } from '@/lib/offers'
import { ideaByKey, offerPhase, offerWhen, todayTT } from '@/lib/perks'
import { perkCounts } from '@/lib/dashboard'
import { siteFor } from '@/lib/site'
import { coverage, logVersion, readLog, sweepOutsideChanges } from '@/lib/changelog'
import { ChangeList, CoverageList } from '@/components/ChangeLog'
import { LiveRefresh } from '@/components/LiveRefresh'

export const metadata: Metadata = { title: 'Client', robots: { index: false } }

export default async function BusinessPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ idea?: string }> }) {
  await requireOperator()
  const { id } = await params
  const idea = ideaByKey((await searchParams).idea)
  const b = await getBusinessRow(id)
  if (!b) notFound()
  const t = today()
  const joinUrl = `${appUrl()}/j/${b.slug}`
  const counterUrl = `${appUrl()}/counter/${b.slug}`
  await sweepOutsideChanges(20, b.id)
  const [qr, act, counts, payments, contractors, nextN, site, offers, perks, cover, changes, logV] = await Promise.all([
    qrSvg(joinUrl), businessActivity(b.id), listCounts(b.id), paymentsFor(b.id), listContractors(),
    b.contractor_id ? nextClientNumber(b.contractor_id) : Promise.resolve(0),
    siteFor(id), listOffers(b.id), perkCounts(b.id),
    coverage(b.id), readLog({ businessId: b.id, limit: 40 }), logVersion(b.id),
  ])
  const td = todayTT()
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
      <LiveRefresh url={`/api/admin/changes?b=${b.id}`} version={logV} every={8000} />

      {cover && (
        <section className="panel" id="uses">
          <h2>What they use</h2>
          <Explain>
            Everything their {PLAN_LABEL[b.plan] ?? b.plan} plan gives them, and whether it is switched on, with the date it last changed
            and who changed it. This updates by itself when the owner saves something. A client using less than half of their plan
            is a client to call: set up the missing parts with them, because a shop that sees results keeps paying.
            &ldquo;Not in their plan&rdquo; is what an upgrade would add.
          </Explain>
          <CoverageList c={cover} />
        </section>
      )}

      <section className="panel" id="changes">
        <h2>Latest changes</h2>
        <Explain>Who changed what on this client, newest first. You see the owner&apos;s saves here as they happen.</Explain>
        <ChangeList groups={changes.slice(0, 6)} showBusiness={false} empty="No changes since tracking began." />
        <Link href={`/admin/changes?b=${b.id}`} className="btn secondary">See every change</Link>
      </section>

      <section className="panel" id="pay">
        <h2>Record a payment</h2>
        <Explain>Record each payment when it arrives. Paid-until dates, overdue warnings and contractor commission are all worked out from these.</Explain>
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
          <Explain>A trial removes the risk of saying yes. Check in during it: a client who has used it is far easier to convert than one who has not.</Explain>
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
        <Explain>Changing the plan switches its extras on or off. You can set a different price for one client without changing the plan.</Explain>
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
        <Explain>Fill this in on your first visit with them. Everything you build for them later (page, posters, messages) comes from it.</Explain>
        <p className="muted small">Their details for the page, your private notes and their brand kit (logos, photos, artwork).</p>
        <Link href={`/admin/b/${b.id}/profile`} className="btn small-btn secondary">Open client profile</Link>
      </section>

      <section className="panel">
        <h2>Website and booking</h2>
        <Explain>Turn these on for Plus and Pro clients. Their page and booking use the same login and the same link as their card.</Explain>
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
        <Explain>Who gets commission on this client. It locks once they pay, so set it before the first payment.</Explain>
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
        <Explain>Read these as a health check. No stamps for a week usually means staff stopped scanning, not that customers stopped coming: call the owner. Many gone quiet with few messages sent means they need help with win-backs, which is a good moment to suggest an offer below.</Explain>
      </section>

      <section className="panel" id="offers">
        <h2>Offers</h2>
        <p className="muted small">Gone quiet {counts.quiet} · came once {perks.once} · birthdays this month {perks.birthday}</p>
        {offers.length > 0 && (
          <ul className="list compact">
            {offers.slice(0, 8).map((o) => (
              <li key={o.id} className="list-item">
                <div className="person-main">
                  <span className="strong">{o.title}</span>
                  <span className="small muted">
                    {o.status === 'suggested' ? 'Waiting for the owner' : o.status === 'declined' ? 'Owner said not now' : o.status === 'stopped' ? 'Stopped' : offerPhase(o, td) === 'ended' ? 'Ended' : `Live, ${offerWhen(o, td)}`}
                    {' · '}messaged {o.sent} · {o.bonus_visits} bonus visits · {o.treats} treats
                  </span>
                </div>
                {o.status === 'suggested' && <StateForm action={withdrawOfferAction.bind(null, b.id, o.id)} submit="Withdraw" busy="…" secondary />}
              </li>
            ))}
          </ul>
        )}
        <Explain>Suggest an offer when the numbers show a need: many gone quiet, a slow weekday, or a holiday coming. The owner sees it with your reason and approves it with one tap. You never see their customers, only the results.</Explain>
        <OfferForm action={suggestOfferAction.bind(null, b.id)} idea={idea} ideaHref={(k) => `/admin/b/${b.id}?idea=${k}#offers`} operator />
      </section>

      <section className="panel">
        <h2>Owner login</h2>
        <Explain>Send the owner a one-time login link on WhatsApp. Owners who log in in the first week keep using it.</Explain>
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
        <Explain>You can change anything on their card for them, including the extra perks, while sitting with the owner.</Explain>
        <p className="muted">Colours, rewards, levels, timings and the back of the card. The owner can change these too.</p>
        <Link href={`/admin/b/${b.id}/card`} className="btn secondary">Edit the card</Link>
      </section>

      <section className="panel">
        <h2>Join QR code</h2>
        <Explain>Print this or send it to the owner. A poster at the counter is where most members come from.</Explain>
        <p className="muted">Customers scan this to get a card. Print it for the counter, or post the link on Instagram.</p>
        <div className="qr-big" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`QR code for ${joinUrl}`} />
        <code className="small">{joinUrl}</code>
      </section>

      <section className="panel">
        <h2>Counter screen</h2>
        <Explain>The shop phone or tablet must be paired once before staff PINs work there. That stops strangers guessing PINs.</Explain>
        <p className="muted">Staff open this on the shop phone or tablet and log in with a PIN. The owner sets the PINs. It only opens on a device approved below.</p>
        <code className="small">{counterUrl}</code>
        <CounterDevices devices={await listDevices(b.id)} pairAction={pairCounterAdminAction.bind(null, b.id)} forgetAction={forgetCountersAdminAction.bind(null, b.id)} />
      </section>

      <section className="panel">
        <h2>Status</h2>
        <Explain>Pause a client who is behind on payment; their customers keep their cards and stamps, nothing is lost. Cancel only when they leave.</Explain>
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
