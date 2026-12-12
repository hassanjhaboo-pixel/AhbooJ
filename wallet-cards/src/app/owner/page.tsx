import type { Metadata } from 'next'
import Link from 'next/link'
import { StateForm } from '@/components/StateForm'
import { CustomerRows } from '@/components/CustomerRows'
import { VisitsChart } from '@/components/VisitsChart'
import { listStaff } from '@/lib/accounts'
import { ownerSummary } from '@/lib/businesses'
import { getCardSetup } from '@/lib/cardsetup'
import { customerList, listCounts, setupChecklist, visitsByDay } from '@/lib/dashboard'
import { Explain } from '@/components/Explain'
import { currentOffers, suggestedCount } from '@/lib/offers'
import { bonusWords, offerPhase, offerWhen, todayTT, daysLeftInMonth } from '@/lib/perks'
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
  const [s, staff, counts, due, quiet, setup, days, checklist, waiting, birthdays, anniversaries, once, offers, suggested] = await Promise.all([
    ownerSummary(id), listStaff(id), listCounts(id),
    customerList(id, 'due', { limit: 5 }), customerList(id, 'quiet', { limit: 5 }),
    getCardSetup(id), visitsByDay(id, 30), setupChecklist(id), waitingCount(id),
    customerList(id, 'birthday', { limit: 50 }), customerList(id, 'anniversary', { limit: 50 }), customerList(id, 'once', { limit: 50 }),
    currentOffers(id), suggestedCount(id),
  ])
  const t = todayTT()
  const bdayLeft = birthdays.filter((r) => !r.birthday_used)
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
        {suggested > 0 && (
          <p><Link href="/owner/offers" className="strong">{suggested} offer idea{suggested === 1 ? '' : 's'} waiting for your OK</Link></p>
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
          <Explain>Every stamped visit in the last 30 days. Look for your slow days here: those are the days to run a double stamp offer on.</Explain>
        </section>

        <section className="panel figures" aria-label="Your card in numbers">
          <dl>
            <div><dt>Members</dt><dd>{s.customers}</dd></div>
            <div><dt>Joined in 30 days</dt><dd>{s.joined_30d}</dd></div>
            <div><dt>Rewards given, 30 days</dt><dd>{s.rewards_30d}</dd></div>
          </dl>
          <Link href="/owner/customers" className="btn small-btn">See all customers</Link>
          <Explain>Members is everyone with your card. New members show your QR poster and staff are working. Rewards given shows people finishing cards, which means the card is doing its job: a finished card is a regular.</Explain>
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
          <Explain>Each step removes a reason for a customer not to come back: no way to book, no way to reach you, or a card that does not look like yours.</Explain>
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
          <Explain>These people already like you. They are not lost, they are busy. A short personal message with their usual and a booking link is the cheapest visit you will ever get.</Explain>
          <CustomerRows setup={setup} log={logOwnerMessageAction} rows={due} empty="Nobody is due back right now." />
        </section>

        <section className="panel">
          <div className="row-between">
            <h2>Gone quiet <span className="count">{counts.quiet}</span></h2>
            {counts.quiet > quiet.length && <Link href="/owner/customers?list=quiet" className="small">See all</Link>}
          </div>
          <p className="muted small">Not in for {counts.lapsed_days} days or more. Worth a personal message.</p>
          <Explain>The longer someone stays away, the harder they are to bring back, so start with the most recent. A reason to come (a welcome-back bonus or an offer with an end date) works better than a reminder alone.</Explain>
          <CustomerRows setup={setup} log={logOwnerMessageAction} rows={quiet} empty="Nobody has gone quiet. Good sign." />
        </section>
      </div>

      <section className="panel">
        <div className="row-between">
          <h2>Offers</h2>
          <Link href="/owner/offers" className="small">{offers.length ? 'Manage' : 'Start one'}</Link>
        </div>
        {offers.length === 0 ? (
          <p className="muted">No offer running. A double stamp day on your slowest weekday is a good first one.</p>
        ) : (
          <ul className="list compact">
            {offers.map((o) => (
              <li key={o.id} className="list-item">
                <div className="person-main">
                <Link href={`/owner/offers/${o.id}`} className="strong">{o.title}</Link>
                <span className="small muted">{offerPhase(o, t) === 'today' ? 'On today' : offerPhase(o, t) === 'upcoming' ? 'Starts soon' : 'Running'} · {offerWhen(o, t)}{o.bonus_stamps ? ` · ${bonusWords(o.bonus_stamps)}` : ''}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Explain>An offer is a reason to come in now, with a real end date. It shows on every customer&apos;s card and at the counter, and you can message the people it is for.</Explain>
      </section>

      <div className="owner-grid lists">
        <section className="panel">
          <div className="row-between">
            <h2>Birthdays this month <span className="count">{birthdays.length}</span></h2>
            {birthdays.length > 5 && <Link href="/owner/customers?list=birthday" className="small">See all</Link>}
          </div>
          <p className="muted small">
            {setup.program.birthday_treat
              ? `${bdayLeft.length} treat${bdayLeft.length === 1 ? '' : 's'} not used yet, ${daysLeftInMonth(t)} day${daysLeftInMonth(t) === 1 ? '' : 's'} left this month.`
              : <>No birthday treat set. <Link href="/owner/card#perks">Add one in card setup</Link>.</>}
          </p>
          <CustomerRows setup={setup} log={logOwnerMessageAction} rows={birthdays.slice(0, 5)} kind="birthday" empty="No birthdays on file this month. Staff can add them at the counter, and customers can add theirs on their card." />
          <Explain>A birthday message is one of the few messages people are glad to get from a business. A treat that lasts the whole month gives them time to book, and the end of the month is a natural deadline.</Explain>
        </section>

        <section className="panel">
          <div className="row-between">
            <h2>Card anniversaries <span className="count">{anniversaries.length}</span></h2>
            {anniversaries.length > 5 && <Link href="/owner/customers?list=anniversary" className="small">See all</Link>}
          </div>
          <p className="muted small">Customers reaching a year or more with your card in the next 14 days.</p>
          <CustomerRows setup={setup} log={logOwnerMessageAction} rows={anniversaries.slice(0, 5)} kind="anniversary" empty="No card anniversaries in the next two weeks." />
          <Explain>A thank-you on their one-year mark tells a regular you noticed. It costs nothing, asks for nothing, and keeps you in mind for their next visit.</Explain>
        </section>
      </div>

      <section className="panel">
        <div className="row-between">
          <h2>Came once <span className="count">{once.length}</span></h2>
          {once.length > 5 && <Link href="/owner/customers?list=once" className="small">See all</Link>}
        </div>
        <p className="muted small">One visit so far, a few days ago. The second visit is the one that makes a regular.</p>
        <CustomerRows setup={setup} log={logOwnerMessageAction} rows={once.slice(0, 5)} kind="second" empty="Nobody waiting on a second visit right now." />
        <Explain>Most customers who come back once keep coming. A personal message a few days after their first visit, with a small bonus for the second one, is where loyalty starts.</Explain>
      </section>

      <div className="owner-grid">
        <section className="panel" id="staff">
          <h2>Counter and staff</h2>
          <p className="muted">Open the counter screen on the shop phone or tablet. Each person logs in with their own PIN, and their name goes on every stamp they give.</p>
          <Explain>A card only works if every visit gets stamped. Staff PINs mean you can see who is stamping, and the counter shows staff each customer&apos;s usual, birthday and any offer, so every visit feels personal.</Explain>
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
          <Explain>The best moment to offer the card is at the counter, right after a good visit, when they are happy. Staff can say: scan this and your first stamp is on us.</Explain>
          <Link href="/owner/poster" className="btn">Print your QR poster</Link>
          <code className="small">{appUrl()}/j/{s.slug}</code>
        </section>
      </div>
    </main>
  )
}
