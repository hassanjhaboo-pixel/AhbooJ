// One line per customer on the owner's lists, with a WhatsApp button when a
// message fits: rebook once they are due back, win-back once they have gone quiet.
import { KIND_LABEL, composeMessage, suggestedKind, whatsappLink, type MessageKind } from '@/lib/compose'
import { bookingLinkFor } from '@/lib/site'
import type { CardSetup } from '@/lib/cardsetup'
import { seenLine, showPhone, type CustomerRow } from '@/lib/dashboard'
import { appUrl } from '@/lib/session'
import { SendButton } from './SendButton'
import { birthdayLabel } from '@/lib/perks'

type Props = {
  rows: CustomerRow[]
  empty: string
  setup: CardSetup
  log: (customerId: string, kind: MessageKind) => Promise<void>
  kind?: MessageKind   // the list decides the message, e.g. birthday on the birthday list
}

const ago = (d: number) => (d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`)

export function CustomerRows({ rows, empty, setup, log, kind: listKind }: Props) {
  if (rows.length === 0) return <p className="muted">{empty}</p>
  const { business, program } = setup
  return (
    <ul className="list">
      {rows.map((r) => {
        const kind = r.consent ? (listKind ?? suggestedKind(r.days, program, r.visited)) : null
        const text = kind && composeMessage(kind, {
          anniversaryYears: r.anniv_years,
          customerName: r.name, usual: r.usual, visited: r.visited, days: r.days,
          state: { stamps: r.stamps, cards_done: r.cards_done, visits: r.visits, mid_used: r.mid_used },
          program, businessName: business.name, bookingUrl: bookingLinkFor(business, appUrl()), reviewUrl: business.review_url, cardUrl: `${appUrl()}/c/${r.token}`,
        })
        const sentAlready = kind && r.last_msg_kind === kind
        return (
          <li key={r.id} className="list-item person">
            <div className="person-main">
              <span className="person-name"><span className="avatar" aria-hidden="true">{r.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')}</span><span className="strong">{r.name}</span></span>
              <span className="muted small">{seenLine(r)} · {r.visits} visit{r.visits === 1 ? '' : 's'} · {r.stamps} stamp{r.stamps === 1 ? '' : 's'}</span>
              {r.usual && <span className="small">Usual: {r.usual}</span>}
              {r.personal_note && <span className="small">Note: {r.personal_note}</span>}
              {listKind === 'birthday' && r.birthday_md && (
                <span className="small">Birthday {birthdayLabel(r.birthday_md)}{program.birthday_treat ? (r.birthday_used ? ', treat used' : ', treat not used yet') : ''}</span>
              )}
              {listKind === 'anniversary' && (
                <span className="small">{r.anniv_years === 1 ? 'One year' : `${r.anniv_years} years`} with you {r.anniv_days === 0 ? 'today' : r.anniv_days === 1 ? 'tomorrow' : `in ${r.anniv_days} days`}</span>
              )}
              {r.last_msg_kind && r.last_msg_days !== null && (
                <span className="small muted">{KIND_LABEL[r.last_msg_kind as MessageKind] ?? 'Message'} sent {ago(r.last_msg_days)}</span>
              )}
            </div>
            <div className="person-side">
              {r.reward_ready && <span className="tag">Reward ready</span>}
              {!r.consent && <span className="tag plain">No messages</span>}
              <a className="small nowrap" href={`tel:+${r.phone}`}>{showPhone(r.phone)}</a>
              {kind && text && (
                <SendButton
                  href={whatsappLink(r.phone, text)}
                  label={sentAlready ? 'Send again' : `Send ${KIND_LABEL[kind].toLowerCase()}`}
                  log={log.bind(null, r.id, kind)}
                  secondary={Boolean(sentAlready)}
                />
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
