import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Explain } from '@/components/Explain'
import { SendButton } from '@/components/SendButton'
import { StateForm } from '@/components/StateForm'
import { composeOffer, whatsappLink } from '@/lib/compose'
import { getCardSetup } from '@/lib/cardsetup'
import { getOffer, offerAudience, audienceLabel } from '@/lib/offers'
import { bonusWords, offerPhase, offerWhen, todayTT } from '@/lib/perks'
import { bookingLinkFor } from '@/lib/site'
import { appUrl, requireOwner } from '@/lib/session'
import { logOfferMessageAction, offerStatusAction } from '../../actions'

export const metadata: Metadata = { title: 'Offer', robots: { index: false } }

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }

export default async function OfferPage({ params, searchParams }: Props) {
  const me = await requireOwner()
  const { id } = await params
  const fresh = (await searchParams).new === '1'
  const [o, setup] = await Promise.all([getOffer(me.business_id, id), getCardSetup(me.business_id)])
  if (!o || !setup) notFound()
  const t = todayTT()
  const phase = o.status === 'live' ? offerPhase(o, t) : 'ended'
  const people = o.status === 'live' && phase !== 'ended' ? await offerAudience(me.business_id, o) : []
  const sent = people.filter((p) => p.sent).length
  const { business, program } = setup
  const offerInfo = { title: o.title, details: o.details, treat: o.treat, bonus_stamps: o.bonus_stamps, when: offerWhen(o, t) }

  return (
    <main className="owner-main narrow">
      <Link href="/owner/offers" className="back">All offers</Link>
      <h1 className="title">{o.title}</h1>
      {fresh && <p className="ok" role="status">It is on. Every card shows it while it runs, and staff see it at the counter.</p>}
      <p className="muted">
        {[o.details, o.treat ? `Treat: ${o.treat}` : null, o.bonus_stamps ? `${bonusWords(o.bonus_stamps)} per visit` : null].filter(Boolean).join(' · ')}
      </p>
      <p className="small">Runs {offerWhen(o, t)}. {o.status === 'stopped' ? 'Stopped early.' : o.status === 'declined' ? 'You said not now.' : ''}</p>
      <p className="small muted">So far: messaged {o.sent}, {o.bonus_visits} bonus visit{o.bonus_visits === 1 ? '' : 's'}, {o.treats} treat{o.treats === 1 ? '' : 's'} used.</p>

      {people.length > 0 && (
        <section className="panel">
          <div className="row-between">
            <h2>Send it</h2>
            <span className="muted small">{sent} of {people.length} sent</span>
          </div>
          <p className="muted small">{audienceLabel(o)}. Each button opens WhatsApp with their message typed in. Change anything, then press send.</p>
          <Explain>Send a few at a time when you have a minute, rather than all at once. A message that arrives on a quiet morning gets read. Only customers who said yes to messages are listed.</Explain>
          <ul className="list">
            {people.map((p) => {
              const text = composeOffer(o.message, {
                customerName: p.name, usual: p.usual, visited: p.visited, days: p.days,
                state: { stamps: p.stamps, cards_done: p.cards_done, visits: p.visits, mid_used: p.mid_used },
                program, businessName: business.name, bookingUrl: bookingLinkFor(business, appUrl()), reviewUrl: business.review_url,
                cardUrl: `${appUrl()}/c/${p.token}`, offer: offerInfo,
              })
              return (
                <li key={p.id} className="list-item person">
                  <div className="person-main">
                    <span className="strong">{p.name}</span>
                    <span className="small muted">{p.visits} visit{p.visits === 1 ? '' : 's'} · {p.stamps} stamp{p.stamps === 1 ? '' : 's'}</span>
                  </div>
                  <div className="person-side">
                    <SendButton href={whatsappLink(p.phone, text)} label={p.sent ? 'Send again' : 'Send'} log={logOfferMessageAction.bind(null, o.id, p.id)} secondary={p.sent} />
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {o.status === 'live' && phase !== 'ended' && people.length === 0 && (
        <p className="muted">Nobody in this group has said yes to messages yet. The offer still shows on every card.</p>
      )}

      {o.status === 'live' && phase !== 'ended' && (
        <section className="panel">
          <h2>Stop it early</h2>
          <p className="muted small">It disappears from cards and the counter straight away.</p>
          <StateForm action={offerStatusAction.bind(null, o.id, 'stop')} submit="Stop this offer" busy="Stopping…" secondary />
        </section>
      )}
    </main>
  )
}
