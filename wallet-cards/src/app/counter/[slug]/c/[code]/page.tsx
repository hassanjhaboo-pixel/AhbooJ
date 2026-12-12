import type { Metadata } from 'next'
import Link from 'next/link'
import { bookingLinkFor } from '@/lib/site'
import { notFound, redirect } from 'next/navigation'
import { StateForm } from '@/components/StateForm'
import { businessForCounter } from '@/lib/businesses'
import { birthdayUsedThisYear, findByScanCode, lastUndoable, offersUsed } from '@/lib/counter'
import { getBalance, lastBalanceChange, money } from '@/lib/balances'
import { runningOffers } from '@/lib/offers'
import { birthdayLabel, birthdayMonth, bonusWords, isoDate, nextAnniversary, offerWhen, streakDeadline, todayTT, ttIso } from '@/lib/perks'
import { getCardSetup } from '@/lib/cardsetup'
import { KIND_LABEL, KIND_WHEN, composeMessage, kindsFor, whatsappLink } from '@/lib/compose'
import { lastMessage } from '@/lib/messages'
import { SendButton } from '@/components/SendButton'
import { StampRow } from '@/components/StampRow'
import { levelOf, midReady, nextLine, rewardReady, stampBoxes, type Program } from '@/lib/ladder'
import { appUrl, currentStaff } from '@/lib/session'
import { balanceUndoAction, birthdayAction, consentAction, creditAddAction, creditUseAction, halfwayAction, logCounterMessageAction, notesAction, offerTreatAction, packageAction, redeemAction, sessionAction, stampAction, undoAction } from '../../actions'

export const metadata: Metadata = { title: 'Customer', robots: { index: false } }

type Props = { params: Promise<{ slug: string; code: string }>; searchParams: Promise<{ done?: string; t?: string }> }

// What the last action did, said once at the top after the page reloads.
const BONUS: Record<string, string> = {
  surprise: 'a surprise stamp', friend: 'a friend bonus (the friend who sent them got one too)', streak: 'a streak stamp',
  comeback: 'a welcome-back bonus', second: 'a second-visit bonus', offer: 'an offer bonus',
}
// "stamp-streak-offer" -> "Stamped, plus a streak stamp and an offer bonus."
function doneText(code: string | undefined): string | undefined {
  if (!code) return undefined
  if (code === 'stamp' || code.startsWith('stamp-')) {
    const extras = code.split('-').slice(1).map((c) => BONUS[c]).filter(Boolean)
    if (!extras.length) return 'Stamped.'
    return `Stamped, plus ${extras.length === 1 ? extras[0] : `${extras.slice(0, -1).join(', ')} and ${extras[extras.length - 1]}`}.`
  }
  return DONE[code]
}

const DONE: Record<string, string> = {
  'redeem': 'Reward given. A new card has started.',
  'birthday': 'Birthday treat given.',
  'offer-treat': 'Offer treat given.',
  'undo-birthday_used': 'Undone: the birthday treat is back on the card.',
  'undo-offer_used': 'Undone: the offer treat is back on the card.',
  'package': 'Package added.',
  'session': 'One package session used.',
  'credit-add': 'Credit added.',
  'credit-use': 'Credit used.',
  'balance-undo': 'Undone: the last package or credit change.',
  'halfway': 'Halfway treat given.',
  'undo-stamp': 'Undone: the last stamp.',
  'undo-redeem': 'Undone: the reward is back on the card.',
  'undo-mid_used': 'Undone: the halfway treat is back on the card.',
  'notes': 'Notes saved.',
  'consent-on': 'Messages on for this customer.',
  'consent-off': 'Messages off. No send buttons will show for them.',
}

function ago(d: Date | null): string {
  if (!d) return 'never'
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 864e5)
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
}

export default async function CustomerAtCounter({ params, searchParams }: Props) {
  const { slug, code } = await params
  const { done, t } = await searchParams
  const said = typeof done === 'string' ? doneText(done) : undefined
  const fresh = typeof t === 'string' ? t : ''
  const b = await businessForCounter(slug)
  if (!b) notFound()
  const staff = await currentStaff(b.id)
  if (!staff) redirect(`/counter/${slug}`)

  const c = await findByScanCode(b.id, code)
  if (!c) {
    return (
      <main className="page">
        <Link href={`/counter/${slug}`} className="back">Back to counter</Link>
        <h1 className="title">No card with code {code.toUpperCase()}</h1>
        <p className="muted">Check the code, or search by name or phone. A card from another business will not open here.</p>
      </main>
    )
  }
  const setup = await getCardSetup(b.id)
  if (!setup) notFound()
  const program: Program = setup.program
  const ready = rewardReady(program, c.state)
  const halfway = midReady(program, c.state)
  const level = levelOf(program, c.state)
  const today = todayTT()
  const balancesOn = !!(program.packages_on || program.credit_on)
  const [last, lastMsg, offers, used, bdayUsed, balance, lastBal] = await Promise.all([
    lastUndoable(b.id, c.id), lastMessage(b.id, c.id), runningOffers(b.id, today), offersUsed(c.id), birthdayUsedThisYear(c.id),
    balancesOn ? getBalance(c.id) : null, balancesOn ? lastBalanceChange(b.id, c.id) : null,
  ])
  const daysSince = Math.floor((Date.now() - new Date(c.last_visit_at ?? c.joined_at).getTime()) / 864e5)
  const isBirthdayMonth = birthdayMonth(c.birthday_md, today)
  const anniv = nextAnniversary(ttIso(new Date(c.joined_at)), today)
  const kinds = c.consent ? kindsFor(daysSince, c.last_visit_at !== null, program, { visits: c.state.visits, birthdayMonth: isBirthdayMonth, anniversaryDays: anniv?.days ?? null }) : []
  const streakBy = streakDeadline(c.last_visit_at, program.streak_days)
  const streakLive = streakBy && streakBy >= today.iso && c.last_visit_at && isoDate(ttIso(new Date(c.last_visit_at))) !== today.iso
  const treats = offers.filter((o) => o.treat && !used.has(o.id))
  const bonusOffer = offers.filter((o) => o.bonus_stamps > 0).sort((a, z) => z.bonus_stamps - a.bonus_stamps)[0]
  const messages = kinds.map((kind) => ({
    kind,
    text: composeMessage(kind, {
      anniversaryYears: anniv?.years ?? null,
      customerName: c.name, usual: c.usual, visited: c.last_visit_at !== null, days: daysSince, state: c.state, program,
      businessName: setup.business.name, bookingUrl: bookingLinkFor(setup.business, appUrl()), reviewUrl: setup.business.review_url, cardUrl: `${appUrl()}/c/${c.token}`,
    }),
  }))

  const cardLink = `${appUrl()}/c/${c.token}`
  const resend = `https://wa.me/${c.phone}?text=${encodeURIComponent(`Hi ${c.name.split(' ')[0]}, here is your ${b.name} card: ${cardLink}`)}`

  return (
    <main className="page">
      <Link href={`/counter/${slug}`} className="back">Back to counter</Link>
      <h1 className="title">{c.name}</h1>
      <p className="muted">
        {level ? `${level} · ` : ''}{c.state.visits} visit{c.state.visits === 1 ? '' : 's'} · last visit {ago(c.last_visit_at)}
        {c.state.cards_done ? ` · ${c.state.cards_done} reward${c.state.cards_done === 1 ? '' : 's'} used` : ''}
      </p>

      {said && <p className="ok" role="status">{said}</p>}

      {isBirthdayMonth && (
        <section className="panel alert">
          <h2>Birthday month{c.birthday_md ? `: ${birthdayLabel(c.birthday_md)}` : ''}</h2>
          {program.birthday_treat ? (bdayUsed
            ? <p className="muted">Their birthday treat ({program.birthday_treat}) was already used this year. Still worth a happy birthday.</p>
            : <>
                <p>Treat: {program.birthday_treat}. Wish them a happy birthday.</p>
                <StateForm key={`bday-${fresh}`} action={birthdayAction.bind(null, slug, c.scan_code, c.id)} submit="Give birthday treat" busy="Saving…" />
              </>)
            : <p>Wish them a happy birthday.</p>}
        </section>
      )}
      {anniv && anniv.days <= 7 && (
        <p className="tag">{anniv.years === 1 ? 'One year' : `${anniv.years} years`} with you {anniv.days === 0 ? 'today' : `in ${anniv.days} day${anniv.days === 1 ? '' : 's'}`}. A thank-you goes a long way.</p>
      )}
      {treats.map((o) => (
        <section key={o.id} className="panel alert">
          <h2>Offer treat: {o.treat}</h2>
          <p className="muted small">{o.title}, {offerWhen(o, today)}. Once per customer.</p>
          <StateForm key={`offer-${o.id}-${fresh}`} action={offerTreatAction.bind(null, slug, c.scan_code, c.id, o.id)} submit="Give offer treat" busy="Saving…" />
        </section>
      ))}

      <section className="panel">
        <StampRow boxes={stampBoxes(program, c.state)} cols={Math.min(program.stamps_needed, 7)} visits={c.state.visits} storageKey={`counter:${c.id}`} ink />
        <p className="strong">{c.state.stamps} of {program.stamps_needed} stamps. {nextLine(program, c.state)}</p>
      </section>

      {ready && (
        <section className="panel alert">
          <h2>Reward ready: {program.reward_text}</h2>
          <StateForm key={`redeem-${fresh}`} action={redeemAction.bind(null, slug, c.scan_code, c.id)} submit="Give reward" busy="Saving…" />
        </section>
      )}
      {halfway && (
        <section className="panel alert">
          <h2>Halfway treat: {program.mid_reward}</h2>
          <StateForm key={`halfway-${fresh}`} action={halfwayAction.bind(null, slug, c.scan_code, c.id)} submit="Give halfway treat" busy="Saving…" />
        </section>
      )}

      <section className="panel">
        <h2>Stamp this visit</h2>
        {(bonusOffer || streakLive || (program.second_bonus && c.state.visits === 1) || (program.comeback_bonus && daysSince >= program.lapsed_days && c.last_visit_at)) && (
          <ul className="perk-list small">
            {bonusOffer && <li>{bonusOffer.title}: {bonusWords(bonusOffer.bonus_stamps)} today.</li>}
            {streakLive && <li>Back within {program.streak_days} days: a streak stamp.</li>}
            {!!program.second_bonus && c.state.visits === 1 && <li>Second visit: {bonusWords(program.second_bonus)}.</li>}
            {!!program.comeback_bonus && c.last_visit_at && daysSince >= program.lapsed_days && <li>Welcome back: {bonusWords(program.comeback_bonus)}.</li>}
          </ul>
        )}
        <StateForm key={`stamp-${fresh}`} action={stampAction.bind(null, slug, c.scan_code, c.id)} submit="Add stamp" busy="Stamping…">
          <div className="field">
            <label htmlFor="amount">Amount spent, TT$ (optional)</label>
            <input id="amount" name="amount" inputMode="decimal" placeholder="e.g. 250" />
          </div>
        </StateForm>
      </section>

      {last && (
        <section className="panel">
          <h2>Made a mistake?</h2>
          <p className="muted small">Undo the last {({ stamp: 'stamp', redeem: 'reward', mid_used: 'halfway treat', birthday_used: 'birthday treat', offer_used: 'offer treat' } as Record<string, string>)[last.kind] ?? 'action'} ({ago(last.at) === 'today' ? 'just now' : ago(last.at)}).</p>
          <StateForm key={`undo-${fresh}`} action={undoAction.bind(null, slug, c.scan_code, c.id)} submit="Undo" busy="Undoing…" secondary />
        </section>
      )}

      {balance && (
        <section className="panel">
          <h2>Package and credit</h2>
          {program.packages_on && (
            <>
              <p className="strong">{balance.sessions > 0 ? `${balance.sessions} session${balance.sessions === 1 ? '' : 's'} left${balance.packageLabel ? ` (${balance.packageLabel})` : ''}` : 'No package sessions left.'}</p>
              {balance.sessions > 0 && <StateForm key={`sess-${fresh}`} action={sessionAction.bind(null, slug, c.scan_code, c.id)} submit="Use one session" busy="Saving…" />}
              <details>
                <summary className="small strong">Sell a package</summary>
                <StateForm key={`pkg-${fresh}`} action={packageAction.bind(null, slug, c.scan_code, c.id)} submit="Add package" busy="Saving…" secondary>
                  <div className="pair">
                    <div className="field"><label htmlFor="pkg-label">Package</label><input id="pkg-label" name="label" maxLength={60} required placeholder="6 gel fills" /></div>
                    <div className="field"><label htmlFor="pkg-n">Sessions</label><input id="pkg-n" name="sessions" type="number" min={1} max={50} required defaultValue={6} /></div>
                  </div>
                </StateForm>
              </details>
            </>
          )}
          {program.credit_on && (
            <>
              <p className="strong">Credit: {money(balance.credit)}</p>
              <div className="pair">
                <details>
                  <summary className="small strong">Add credit</summary>
                  <StateForm key={`cadd-${fresh}`} action={creditAddAction.bind(null, slug, c.scan_code, c.id)} submit="Add" busy="Saving…" secondary>
                    <div className="field"><label htmlFor="cadd">TT$</label><input id="cadd" name="amount" inputMode="decimal" required placeholder="100" /></div>
                  </StateForm>
                </details>
                {balance.credit > 0 && (
                  <details>
                    <summary className="small strong">Use credit</summary>
                    <StateForm key={`cuse-${fresh}`} action={creditUseAction.bind(null, slug, c.scan_code, c.id)} submit="Take off" busy="Saving…" secondary>
                      <div className="field"><label htmlFor="cuse">TT$</label><input id="cuse" name="amount" inputMode="decimal" required placeholder="50" /></div>
                    </StateForm>
                  </details>
                )}
              </div>
            </>
          )}
          {lastBal && <StateForm key={`bundo-${fresh}`} action={balanceUndoAction.bind(null, slug, c.scan_code, c.id)} submit={`Undo the last ${lastBal.what}`} busy="Undoing…" secondary />}
        </section>
      )}

      <section className="panel">
        <h2>Notes</h2>
        <StateForm key={`notes-${fresh}`} action={notesAction.bind(null, slug, c.scan_code, c.id)} submit="Save notes" busy="Saving…" secondary>
          <div className="field">
            <label htmlFor="usual">Their usual</label>
            <input id="usual" name="usual" defaultValue={c.usual ?? ''} maxLength={120} placeholder="e.g. short almond, nude" />
          </div>
          <div className="field">
            <label htmlFor="note">Something personal</label>
            <input id="note" name="note" defaultValue={c.personal_note ?? ''} maxLength={200} placeholder="e.g. daughter's wedding in March" />
          </div>
          <fieldset className="field">
            <legend className="small strong">Birthday</legend>
            <div className="pair">
              <select name="birthday_month" aria-label="Birthday month" defaultValue={c.birthday_md ? String(Number(c.birthday_md.slice(0, 2))) : ''}>
                <option value="">Month</option>
                {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
              <select name="birthday_day" aria-label="Birthday day" defaultValue={c.birthday_md ? String(Number(c.birthday_md.slice(3))) : ''}>
                <option value="">Day</option>
                {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
              </select>
            </div>
          </fieldset>
        </StateForm>
      </section>

      <section className="panel">
        <h2>WhatsApp messages</h2>
        {!c.consent ? (
          <p className="muted">Messages are off for {c.name.split(' ')[0]}. Turn them on only if they say yes.</p>
        ) : (
          <div className="messages">
            {messages.map((m, i) => (
              <details key={`${m.kind}-${fresh}`} className="message" open={i === 0}>
                <summary>
                  <span className="strong">{KIND_LABEL[m.kind]}</span>
                  {i === 0 && <span className="tag">Best fit now</span>}
                  <span className="muted small message-when">{KIND_WHEN[m.kind]}</span>
                </summary>
                <p className="message-preview">{m.text}</p>
                <SendButton
                  href={whatsappLink(c.phone, m.text)}
                  label={`Send ${KIND_LABEL[m.kind].toLowerCase()} on WhatsApp`}
                  log={logCounterMessageAction.bind(null, slug, c.scan_code, c.id, m.kind)}
                  secondary={i !== 0}
                />
              </details>
            ))}
          </div>
        )}
        {lastMsg && (
          <p className="muted small">Last message: {KIND_LABEL[lastMsg.kind].toLowerCase()}, {ago(new Date(Date.now() - lastMsg.days * 864e5))}{lastMsg.sent_by ? `, by ${lastMsg.sent_by}` : ''}.</p>
        )}
        <StateForm
          key={`consent-${fresh}`}
          action={consentAction.bind(null, slug, c.scan_code, c.id, !c.consent)}
          submit={c.consent ? 'They asked for no messages' : 'They said yes to messages'}
          busy="Saving…"
          secondary
        />
      </section>

      <section className="panel">
        <h2>Lost their card link?</h2>
        <a className="btn secondary" href={resend} target="_blank" rel="noopener noreferrer">Send their card on WhatsApp</a>
      </section>
    </main>
  )
}
