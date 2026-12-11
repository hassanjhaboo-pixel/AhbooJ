import { shortDate } from '@/lib/billing'
import { LEAD_STAGES, STAGE_LABEL, type Lead } from '@/lib/contractors'
import { showPhone } from '@/lib/dashboard'

type Props = {
  leads: Lead[]
  stageAction: (leadId: string, form: FormData) => Promise<void>
  // Operator only: hold a lead longer, or let it go for someone else.
  extendAction?: (leadId: string) => Promise<void>
  releaseAction?: (leadId: string) => Promise<void>
  showOwner?: boolean
}

// Leads, the ones still held first. A contractor can move their own lead
// along, but "Signed" is set only when the business is added as a client.
export function LeadList({ leads, stageAction, extendAction, releaseAction, showOwner }: Props) {
  if (leads.length === 0) return <p className="muted">No leads yet.</p>
  const operator = Boolean(extendAction)
  const now = Date.now()
  return (
    <ul className="list">
      {leads.map((l) => {
        const daysLeft = Math.ceil((new Date(l.claim_ends_at).getTime() - now) / 864e5)
        const done = l.stage === 'won' || l.stage === 'lost'
        const hold = done ? STAGE_LABEL[l.stage]
          : l.held ? `Held ${daysLeft <= 1 ? 'until tomorrow' : `for ${daysLeft} more days`} (to ${shortDate(l.claim_ends_at)})`
          : 'Hold ended: anyone can log it now'
        const stages = LEAD_STAGES.filter((s) => operator || s !== 'won')
        return (
          <li key={l.id} className="list-item person lead">
            <div>
              <div className="strong">{l.business_name}</div>
              <div className="muted small">
                {l.phone && <a href={`https://wa.me/${l.phone}`} target="_blank" rel="noopener noreferrer">{showPhone(l.phone)}</a>}
                {l.phone && l.instagram ? ' · ' : ''}
                {l.instagram && <a href={`https://instagram.com/${l.instagram}`} target="_blank" rel="noopener noreferrer">@{l.instagram}</a>}
                {l.area ? ` · ${l.area}` : ''}
              </div>
              {showOwner && <div className="muted small">{l.contractor_name ?? 'Your own lead'}</div>}
              {l.notes && <div className="small">{l.notes}</div>}
              <div className={`small ${l.held && daysLeft <= 5 ? 'check-warn' : 'muted'}`}>{hold}</div>
            </div>
            <div className="person-side">
              {(!done || operator) && (
                <form action={stageAction.bind(null, l.id)} className="inline-form">
                  <select name="stage" defaultValue={l.stage} aria-label={`Stage for ${l.business_name}`}>
                    {stages.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
                  </select>
                  <button className="btn secondary small-btn">Save</button>
                </form>
              )}
              {extendAction && !done && (
                <form action={extendAction.bind(null, l.id)}><button className="btn secondary small-btn">Hold 30 more days</button></form>
              )}
              {releaseAction && l.held && (
                <form action={releaseAction.bind(null, l.id)}><button className="btn secondary small-btn">Release</button></form>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
