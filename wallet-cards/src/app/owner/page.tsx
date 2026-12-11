import type { Metadata } from 'next'
import Link from 'next/link'
import { StateForm } from '@/components/StateForm'
import { CustomerRows } from '@/components/CustomerRows'
import { VisitsChart } from '@/components/VisitsChart'
import { listStaff } from '@/lib/accounts'
import { ownerSummary } from '@/lib/businesses'
import { getCardSetup } from '@/lib/cardsetup'
import { customerList, listCounts, setupChecklist, visitsByDay } from '@/lib/dashboard'
import { appUrl, requireOwner } from '@/lib/session'
import { shortDate } from '@/lib/billing'
import { addStaffAction, forgetCountersAction, logOwnerMessageAction, pairCounterAction, removeStaffAction } from './actions'
import { CounterDevices } from '@/components/CounterDevices'
import { listDevices } from '@/lib/devices'
import { waitingCount } from '@/lib/booking'

export const metadata: Metadata = { title: 'Your loyalty card', robots: { index: false } }

function greeting(): string {
  const hour = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Port_of_Spain' }))
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

export default async function OwnerPage() {
  const me = await requireOwner()
  const id = me.business_id
  const [s, staff, counts, due, quiet, setup, days, checklist, waiting] = await Promise.all([
    ownerSummary(id), listStaff(id), listCounts(id),
    customerList(id, 'due', { limit: 5 }), customerList(id, 'quiet', { limit: 5 }),
    getCardSetup(id), visitsByDay(id, 30), setupChecklist(id), waitingCount(id),
  ])
  if (!setup) throw new Error('Business setup missing')
  const today = days[days.length - 1]?.visits ?? 0
  const todo = checklist.filter((c) => !c.done)
  const doneCount = checklist.length - todo.length

  const summary = [
    today ? `${today} visit${today === 1 ? '' : 's'} today` : 'No visits stamped yet today',
    counts.due ? `${people(counts.due)} due back` : null,
    counts.quiet ? `${counts.quiet} gone quiet` : null,
  ].filter(Boolean).join(', ')

  return (
    <main className="owner-main">
      <section className="hello">
        <h1 className="title">{greeting()}, {me.name.split(' ')[0]}.</h1>
        <p className="muted">{summary}.</p>
        {waiting > 0 && (
          <p><Link href="/owner/bookings" className="strong">{waiting} booking request{waiting === 1 ? '' : 's'} waiting for your answer</Link></p>
        )}
        {s.status === 'trial' && s.trial_ends_on && (
          <p className="muted small">You are on a free trial until {shortDate(s.trial_ends_on)}. Everything works the same during it.</p>
        )}
      </section>

      <div className="owner-grid">
        <section className="panel chart-panel">
          <div className="row-between">
            <h2>Visits</h2>
            <span className="muted small">Last 30 days</span>
          </div>
          <p className="big-number">{s.visits_30d}</p>
          <VisitsChart data={days} />
        </section>

        <section className="panel figures" aria-label="Your card in numbers">
          <dl>
            <div><dt>Members</dt><dd>{s.customers}</dd></div>
            <div><dt>Joined in 30 days</dt><dd>{s.joined_30d}</dd></div>
            <div><dt>Rewards given, 30 days</dt><dd>{s.rewards_30d}</dd></div>
          </dl>
          <Link href="/owner/customers" className="btn small-btn">See all customers</Link>
        </section>
      </div>

      {todo.length > 0 && (
        <section className="panel checklist">
          <div className="row-between">
            <h2>Finish setting up</h2>
            <span className="muted small">{doneCount} of {checklist.length} done</span>
          </div>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={checklist.length} aria-valuenow={doneCount} aria-label="Setup progress">
            <span style={{ width: `${(doneCount / checklist.length) * 100}%` }} />
          </div>
          <ul>
            {checklist.map((c) => (
              <li key={c.key} className={c.done ? 'done' : undefined}>
                <span className="tick" aria-hidden="true" />
                {c.done ? <span>{c.label}</span> : <Link href={c.href}>{c.label}</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="owner-grid lists">
        <section className="panel">
          <div className="row-between">
            <h2>Due back <span className="count">{counts.due}</span></h2>
            {counts.due > due.length && <Link href="/owner/customers?list=due" className="small">See all</Link>}
          </div>
          <p className="muted small">Last in {counts.rebook_days} or more days ago. A reminder now usually brings them back.</p>
          <CustomerRows setup={setup} log={logOwnerMessageAction} rows={due} empty="Nobody is due back right now." />
        </section>

        <section className="panel">
          <div className="row-between">
            <h2>Gone quiet <span className="count">{counts.quiet}</span></h2>
            {counts.quiet > quiet.length && <Link href="/owner/customers?list=quiet" className="small">See all</Link>}
          </div>
          <p className="muted small">Not in for {counts.lapsed_days} days or more. Worth a personal message.</p>
          <CustomerRows setup={setup} log={logOwnerMessageAction} rows={quiet} empty="Nobody has gone quiet. Good sign." />
        </section>
      </div>

      <div className="owner-grid">
        <section className="panel" id="staff">
          <h2>Counter and staff</h2>
          <p className="muted">Open the counter screen on the shop phone or tablet. Each person logs in with their own PIN, and their name goes on every stamp they give.</p>
          <a className="btn" href={`${appUrl()}/counter/${s.slug}`}>Open the counter screen</a>
          <CounterDevices devices={await listDevices(me.business_id)} pairAction={pairCounterAction} forgetAction={forgetCountersAction} />
          {staff.length === 0 ? (
            <p className="muted small">No staff yet. Add yourself first so you can use the counter.</p>
          ) : (
            <ul className="list compact">
              {staff.map((p) => (
                <li key={p.id} className="list-item">
                  <span className="person-name"><span className="avatar" aria-hidden="true">{p.label[0]?.toUpperCase()}</span><span className="strong">{p.label}</span></span>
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
          <h2>Get new members</h2>
          <p className="muted">Customers scan your QR code and have a card in under a minute. Print the poster for your counter, or post the link in your Instagram bio.</p>
          <Link href="/owner/poster" className="btn">Print your QR poster</Link>
          <code className="small">{appUrl()}/j/{s.slug}</code>
        </section>
      </div>
    </main>
  )
}
