// One line per customer on the owner's lists.
import { seenLine, showPhone, type CustomerRow } from '@/lib/dashboard'

export function CustomerRows({ rows, empty }: { rows: CustomerRow[]; empty: string }) {
  if (rows.length === 0) return <p className="muted">{empty}</p>
  return (
    <ul className="list">
      {rows.map((r) => (
        <li key={r.id} className="list-item person">
          <div className="person-main">
            <span className="strong">{r.name}</span>
            <span className="muted small">{seenLine(r)} · {r.visits} visit{r.visits === 1 ? '' : 's'} · {r.stamps} stamp{r.stamps === 1 ? '' : 's'}</span>
            {r.usual && <span className="small">Usual: {r.usual}</span>}
            {r.personal_note && <span className="small">Note: {r.personal_note}</span>}
          </div>
          <div className="person-side">
            {r.reward_ready && <span className="tag">Reward ready</span>}
            {!r.consent && <span className="tag plain">No messages</span>}
            <a className="small nowrap" href={`tel:+${r.phone}`}>{showPhone(r.phone)}</a>
          </div>
        </li>
      ))}
    </ul>
  )
}
