// The change log as the console shows it: one block per save, saying who,
// when, and each thing that changed from what to what.
import Link from 'next/link'
import type { Coverage, LogGroup } from '@/lib/changelog'

const TZ = 'America/Port_of_Spain'

export function when(d: Date | string): string {
  return new Date(d).toLocaleString('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })
}
const day = (d: Date | string) => new Date(d).toLocaleDateString('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' })

export function who(g: { actor_role: string; actor_name: string | null }): string {
  switch (g.actor_role) {
    case 'operator': return 'You'
    case 'owner': return g.actor_name ? `Owner (${g.actor_name})` : 'Owner'
    case 'counter': return g.actor_name ? `Counter screen “${g.actor_name}”` : 'Counter screen'
    case 'outside': return 'Outside the app (database or a script)'
    default: return 'System'
  }
}

export function ChangeList({ groups, showBusiness = true, empty }: { groups: LogGroup[]; showBusiness?: boolean; empty: string }) {
  if (groups.length === 0) return <p className="muted">{empty}</p>
  return (
    <ol className="change-list">
      {groups.map((g) => (
        <li key={g.batch} className="change">
          <p className="change-head">
            <span className="strong">{who(g)}</span>
            {showBusiness && g.business_id && (
              <> on <Link href={`/admin/b/${g.business_id}`}>{g.business_name ?? 'a client'}</Link></>
            )}
            <span className="muted small"> {when(g.created_at)}</span>
          </p>
          <ul className="change-rows">
            {g.rows.map((r) => (
              <li key={r.id}>
                <span className="change-area">{r.area}</span>
                <span className="change-what">
                  <span className="change-label">{r.label}</span>
                  {r.before === null && r.after !== null && r.item_key && <> added: <span className="change-new">{r.after}</span></>}
                  {r.before === null && r.after !== null && !r.item_key && <span className="muted">. {r.after}</span>}
                  {r.before !== null && r.after === null && <> removed <span className="muted">(was {r.before})</span></>}
                  {r.before !== null && r.after !== null && (
                    <>: <span className="change-old">{r.before}</span> <span aria-label="changed to">→</span> <span className="change-new">{r.after}</span></>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

const PLAN_WORD = { starter: 'every plan', plus: 'Plus and Pro', pro: 'Pro' } as const

export function CoverageList({ c }: { c: Coverage }) {
  const since = (f: Coverage['features'][number]) =>
    f.since ? `${f.on ? 'On' : 'Off'} since ${day(f.since)}, by ${f.by}` : c.trackingSince ? `${f.on ? 'On' : 'Off'} since tracking began, ${day(c.trackingSince)}` : ''
  const inUse = c.features.filter((f) => f.included && f.on)
  const notYet = c.features.filter((f) => f.included && !f.on)
  const upsell = c.features.filter((f) => !f.included)
  return (
    <>
      <div className="meter" role="img" aria-label={`${c.used} of ${c.total} in use, ${c.percent}%`}>
        <span style={{ width: `${c.percent}%` }} />
      </div>
      <p className="strong">{c.used} of {c.total} in use ({c.percent}%)</p>
      {notYet.length > 0 && (
        <>
          <h3>Not set up yet</h3>
          <ul className="feature-list">
            {notYet.map((f) => (
              <li key={f.key}>
                <span className="feature-state off">Off</span>
                <span className="person-main"><span className="strong">{f.label}</span><span className="muted small">{since(f)}</span></span>
              </li>
            ))}
          </ul>
        </>
      )}
      {inUse.length > 0 && (
        <>
          <h3>In use</h3>
          <ul className="feature-list">
            {inUse.map((f) => (
              <li key={f.key}>
                <span className="feature-state on">On</span>
                <span className="person-main">
                  <span className="strong">{f.label}</span>
                  <span className="small">{f.detail}</span>
                  <span className="muted small">{since(f)}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {upsell.length > 0 && (
        <>
          <h3>Not in their plan</h3>
          <ul className="feature-list">
            {upsell.map((f) => (
              <li key={f.key}>
                <span className="feature-state">{f.plan === 'pro' ? 'Pro' : 'Plus'}</span>
                <span className="person-main"><span className="strong">{f.label}</span><span className="muted small">Comes with {PLAN_WORD[f.plan]}</span></span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
