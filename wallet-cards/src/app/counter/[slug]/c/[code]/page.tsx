import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { StateForm } from '@/components/StateForm'
import { businessForCounter } from '@/lib/businesses'
import { findByScanCode, lastUndoable } from '@/lib/counter'
import { getCardSetup } from '@/lib/cardsetup'
import { composeMessage, whatsappLink } from '@/lib/compose'
import { lastMessage } from '@/lib/messages'
import { SendButton } from '@/components/SendButton'
import { levelOf, midReady, nextLine, rewardReady, stampBoxes, type Program } from '@/lib/ladder'
import { appUrl, currentStaff } from '@/lib/session'
import { consentAction, halfwayAction, logCounterMessageAction, notesAction, redeemAction, stampAction, undoAction } from '../../actions'

export const metadata: Metadata = { title: 'Customer', robots: { index: false } }

type Props = { params: Promise<{ slug: string; code: string }>; searchParams: Promise<{ done?: string; t?: string }> }

// What the last action did, said once at the top after the page reloads.
const DONE: Record<string, string> = {
  'stamp': 'Stamped.',
  'stamp-surprise': 'Stamped, plus a surprise stamp.',
  'stamp-friend': 'Stamped, plus a friend bonus. The friend who sent them got one too.',
  'stamp-surprise-friend': 'Stamped, plus a surprise stamp and a friend bonus. The friend who sent them got one too.',
  'redeem': 'Reward given. A new card has started.',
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
  const said = typeof done === 'string' ? DONE[done] : undefined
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
  const [last, lastMsg] = await Promise.all([lastUndoable(b.id, c.id), lastMessage(b.id, c.id)])
  const visitedToday = c.last_visit_at !== null && ago(c.last_visit_at) === 'today'
  const aftercare = c.consent && visitedToday
    ? composeMessage('aftercare', {
        customerName: c.name, usual: c.usual, visited: true, days: 0, state: c.state, program,
        businessName: setup.business.name, bookingUrl: setup.business.booking_url, cardUrl: `${appUrl()}/c/${c.token}`,
      })
    : null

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

      <section className="panel">
        <div className="stamps counter-stamps" style={{ ['--cols' as string]: Math.min(program.stamps_needed, 7) }}>
          {stampBoxes(program, c.state).map((box, i) => (
            <span key={i} className={`stamp ink${box.filled ? ' filled' : ''}${box.mid ? ' mid' : ''}${box.last ? ' last' : ''}`} aria-hidden="true" />
          ))}
        </div>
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
          <p className="muted small">Undo the last {last.kind === 'stamp' ? 'stamp' : last.kind === 'redeem' ? 'reward' : 'halfway treat'} ({ago(last.at) === 'today' ? 'just now' : ago(last.at)}).</p>
          <StateForm key={`undo-${fresh}`} action={undoAction.bind(null, slug, c.scan_code, c.id)} submit="Undo" busy="Undoing…" secondary />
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
        </StateForm>
      </section>

      <section className="panel">
        <h2>WhatsApp messages</h2>
        {!c.consent ? (
          <p className="muted">Messages are off for {c.name.split(' ')[0]}. Turn them on only if they say yes.</p>
        ) : aftercare ? (
          <>
            <p className="muted small">Thank them for today. WhatsApp opens with this typed in:</p>
            <p className="message-preview">{aftercare}</p>
            <SendButton href={whatsappLink(c.phone, aftercare)} label="Send aftercare" log={logCounterMessageAction.bind(null, slug, c.scan_code, c.id, 'aftercare')} />
          </>
        ) : (
          <p className="muted small">After you stamp a visit, an aftercare message shows here.</p>
        )}
        {lastMsg && (
          <p className="muted small">Last message: {lastMsg.kind === 'aftercare' ? 'aftercare' : lastMsg.kind === 'rebook' ? 'rebook' : 'win-back'}, {ago(new Date(Date.now() - lastMsg.days * 864e5))}{lastMsg.sent_by ? `, by ${lastMsg.sent_by}` : ''}.</p>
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
