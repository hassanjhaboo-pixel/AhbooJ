import type { Metadata } from 'next'
import Link from 'next/link'
import { Explain } from '@/components/Explain'
import { OfferForm } from '@/components/OfferForm'
import { StateForm } from '@/components/StateForm'
import { listOffers, audienceLabel } from '@/lib/offers'
import { bonusWords, ideaByKey, offerPhase, offerWhen, todayTT } from '@/lib/perks'
import { requireOwner } from '@/lib/session'
import { createOfferAction, offerStatusAction } from '../actions'

export const metadata: Metadata = { title: 'Offers', robots: { index: false } }

type Props = { searchParams: Promise<{ idea?: string }> }

const PHASE = { today: 'On today', upcoming: 'Starts soon', between: 'Running, not today', ended: 'Ended' } as const

export default async function OffersPage({ searchParams }: Props) {
  const me = await requireOwner()
  const idea = ideaByKey((await searchParams).idea)
  const t = todayTT()
  const offers = await listOffers(me.business_id)
  const suggested = offers.filter((o) => o.status === 'suggested')
  const current = offers.filter((o) => o.status === 'live' && offerPhase(o, t) !== 'ended')
  const past = offers.filter((o) => (o.status === 'live' && offerPhase(o, t) === 'ended') || o.status === 'stopped')

  return (
    <main className="owner-main narrow">
      <h1 className="title">Offers</h1>
      <p className="muted">A time-limited reason to come in: extra stamps, a one-time treat, or both. It shows on every card and at the counter while it runs, and you can message the people it is for.</p>
      <Explain>
        <p>Offers fill slow days and bring back people who drifted away. Two things make them work: a real end date, because people put off anything that can wait, and a small reward that moves them closer to something they already want, like the free visit on their card.</p>
        <p>Keep it honest. The end date on the card is the real one, and nothing restarts when it runs out.</p>
      </Explain>

      {suggested.length > 0 && (
        <section className="panel alert">
          <h2>Waiting for your OK</h2>
          <p className="muted small">Suggested for you. Nothing shows on cards or goes to customers until you say yes.</p>
          {suggested.map((o) => (
            <div key={o.id} className="offer-row">
              <p className="strong">{o.title}</p>
              <p className="small">{[o.details, o.treat ? `Treat: ${o.treat}` : null, o.bonus_stamps ? `${bonusWords(o.bonus_stamps)} per visit` : null].filter(Boolean).join(' · ')}</p>
              <p className="small muted">Runs {offerWhen(o, t)}. Message goes to: {audienceLabel(o).toLowerCase()}.</p>
              {o.note && <p className="small">Why: {o.note}</p>}
              <div className="pair">
                <StateForm action={offerStatusAction.bind(null, o.id, 'approve')} submit="Yes, start it" busy="Starting…" />
                <StateForm action={offerStatusAction.bind(null, o.id, 'decline')} submit="Not now" busy="Saving…" secondary />
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="panel">
        <h2>Running and coming up</h2>
        {current.length === 0 ? <p className="muted">No offer running. Start one below.</p> : (
          <ul className="list">
            {current.map((o) => (
              <li key={o.id} className="list-item">
                <div className="person-main">
                  <Link href={`/owner/offers/${o.id}`} className="strong">{o.title}</Link>
                  <span className="small muted">{offerWhen(o, t)} · messaged {o.sent} · {o.bonus_visits} bonus visit{o.bonus_visits === 1 ? '' : 's'} · {o.treats} treat{o.treats === 1 ? '' : 's'} used</span>
                </div>
                <span className="tag">{PHASE[offerPhase(o, t)]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" id="new">
        <h2>Start an offer</h2>
        <OfferForm action={createOfferAction} idea={idea} ideaHref={(k) => `/owner/offers?idea=${k}#new`} />
      </section>

      {past.length > 0 && (
        <section className="panel">
          <h2>How past offers did</h2>
          <Explain>Compare bonus visits and treats used against how many you messaged. If an offer brought few people in, try a different day, a shorter window, or a different group.</Explain>
          <ul className="list">
            {past.map((o) => (
              <li key={o.id} className="list-item">
                <div className="person-main">
                  <Link href={`/owner/offers/${o.id}`} className="strong">{o.title}</Link>
                  <span className="small muted">Ended {o.ends_on} · messaged {o.sent} · {o.bonus_visits} bonus visits · {o.treats} treats used</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
