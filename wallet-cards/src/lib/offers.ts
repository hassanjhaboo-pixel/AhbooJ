// Offers: a time-limited reason to come in, with a real end date.
// The owner makes one, or the operator suggests one and the owner says yes.
// Server code only. Every function matches on the business id from the login.
import { db } from './db.ts'
import { addDays, AUDIENCE_LABEL, offerRunsOn, todayTT, type Offer, type Today } from './perks.ts'
import { TEMPLATE_MAX, unknownDetails, DETAILS } from './compose.ts'

type Sql = ReturnType<typeof db>
const uuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v)

const COLUMNS = `id, title, details, treat, bonus_stamps, weekdays, to_char(starts_on, 'YYYY-MM-DD') AS starts_on,
  to_char(ends_on, 'YYYY-MM-DD') AS ends_on, audience, message, status, created_by, note`

export async function runningOffers(businessId: string, t: Today = todayTT(), sql: Sql = db()): Promise<Offer[]> {
  const rows = await sql.unsafe(
    `SELECT ${COLUMNS} FROM offers WHERE business_id = $1 AND status = 'live' AND starts_on <= $2::date AND ends_on >= $2::date ORDER BY ends_on`,
    [businessId, t.iso],
  )
  return (rows as unknown as Offer[]).filter((o) => offerRunsOn(o, t))
}

// Live offers that have not ended (today, upcoming, or on a day off), newest end last.
export async function currentOffers(businessId: string, t: Today = todayTT()): Promise<Offer[]> {
  const rows = await db().unsafe(
    `SELECT ${COLUMNS} FROM offers WHERE business_id = $1 AND status = 'live' AND ends_on >= $2::date ORDER BY starts_on, ends_on`,
    [businessId, t.iso],
  )
  return rows as unknown as Offer[]
}

export type OfferRow = Offer & { sent: number; treats: number; bonus_visits: number }

// Everything, with how it did: messages sent, treats used, visits that got the bonus.
export async function listOffers(businessId: string): Promise<OfferRow[]> {
  const rows = await db().unsafe(
    `SELECT o.id, o.title, o.details, o.treat, o.bonus_stamps, o.weekdays, to_char(o.starts_on, 'YYYY-MM-DD') AS starts_on,
       to_char(o.ends_on, 'YYYY-MM-DD') AS ends_on, o.audience, o.message, o.status, o.created_by, o.note,
       (SELECT count(DISTINCT m.customer_id) FROM messages_sent m WHERE m.offer_id = o.id)::int AS sent,
       (SELECT count(*) FROM card_events e WHERE e.offer_id = o.id AND e.kind = 'offer_used'
          AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id))::int AS treats,
       (SELECT count(*) FROM card_events e WHERE e.offer_id = o.id AND e.kind = 'offer_bonus'
          AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id))::int AS bonus_visits
     FROM offers o WHERE o.business_id = $1
     ORDER BY (o.status = 'suggested') DESC, o.ends_on DESC, o.created_at DESC LIMIT 60`,
    [businessId],
  )
  return rows as unknown as OfferRow[]
}

export async function getOffer(businessId: string, id: string): Promise<OfferRow | null> {
  if (!uuid(id)) return null
  return (await listOffers(businessId)).find((o) => o.id === id) ?? null
}

type Result = { ok: true; id: string } | { ok: false; error: string }
const clean = (v: string | undefined, max: number) => {
  const t = (v ?? '').trim().replace(/[ \t]+/g, ' ')
  return t ? t.slice(0, max) : null
}

// From the offer form. `by` decides the status: the owner's go live, the operator's wait for the owner.
export async function createOffer(businessId: string, f: Record<string, string | undefined>, by: 'owner' | 'operator', t: Today = todayTT()): Promise<Result> {
  if (!uuid(businessId)) return { ok: false, error: 'Business not found.' }
  const title = clean(f.title, 60)
  if (!title) return { ok: false, error: 'Give the offer a short name, e.g. "Double stamp Tuesdays".' }
  const details = clean(f.details, 200)
  const treat = clean(f.treat, 60)
  const bonus = Number((f.bonus_stamps ?? '0').trim() || '0')
  if (!Number.isInteger(bonus) || bonus < 0 || bonus > 2) return { ok: false, error: 'Extra stamps must be 0, 1 or 2.' }
  if (!treat && bonus === 0) return { ok: false, error: 'Add a treat, extra stamps, or both. Otherwise there is nothing for customers to come in for.' }
  const days = [...new Set((f.weekdays ?? '').replace(/[^0-6]/g, '').split(''))].sort().join('')
  const weekdays = days && days.length < 7 ? days : null
  const starts = (f.starts_on ?? '').trim() || t.iso
  const ends = (f.ends_on ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(starts) || !/^\d{4}-\d{2}-\d{2}$/.test(ends)) return { ok: false, error: 'Pick a start and an end date.' }
  if (ends < t.iso) return { ok: false, error: 'The end date has already passed.' }
  if (ends < starts) return { ok: false, error: 'The offer must end on or after the day it starts.' }
  if (ends > addDays(starts, 120)) return { ok: false, error: 'Keep an offer to 4 months or less. A real end date is what makes people act.' }
  const audience = (['all', 'due', 'quiet', 'once'] as const).find((a) => a === f.audience) ?? 'all'
  const raw = (f.message ?? '').replace(/\r\n?/g, '\n').trim()
  if (raw.length > TEMPLATE_MAX) return { ok: false, error: `Keep the message under ${TEMPLATE_MAX} characters.` }
  const unknown = unknownDetails(raw)
  if (unknown.length) return { ok: false, error: `The message has {${unknown[0]}}, which is not a detail we know. You can use: ${Object.keys(DETAILS).map((d) => `{${d}}`).join(' ')}` }
  const note = by === 'operator' ? clean(f.note, 300) : null
  const [row] = await db()`
    INSERT INTO offers (business_id, title, details, treat, bonus_stamps, weekdays, starts_on, ends_on, audience, message, status, created_by, note)
    VALUES (${businessId}, ${title}, ${details}, ${treat}, ${bonus}, ${weekdays}, ${starts}, ${ends}, ${audience}, ${raw || null},
            ${by === 'operator' ? 'suggested' : 'live'}, ${by}, ${note})
    RETURNING id
  `
  return { ok: true, id: row.id as string }
}

// approve: suggested -> live. decline: suggested -> declined. stop: live -> stopped (ends it today).
export async function setOfferStatus(businessId: string, id: string, action: 'approve' | 'decline' | 'stop' | 'withdraw'): Promise<boolean> {
  if (!uuid(id) || !uuid(businessId)) return false
  const sql = db()
  const rows = action === 'approve'
    ? await sql`UPDATE offers SET status = 'live' WHERE id = ${id} AND business_id = ${businessId} AND status = 'suggested' RETURNING id`
    : action === 'decline'
      ? await sql`UPDATE offers SET status = 'declined' WHERE id = ${id} AND business_id = ${businessId} AND status = 'suggested' RETURNING id`
      : action === 'withdraw'
        ? await sql`DELETE FROM offers WHERE id = ${id} AND business_id = ${businessId} AND status = 'suggested' RETURNING id`
        : await sql`UPDATE offers SET status = 'stopped' WHERE id = ${id} AND business_id = ${businessId} AND status = 'live' RETURNING id`
  return rows.length === 1
}

export async function suggestedCount(businessId: string): Promise<number> {
  const [r] = await db()`SELECT count(*)::int AS n FROM offers WHERE business_id = ${businessId} AND status = 'suggested'`
  return (r?.n as number) ?? 0
}

export type AudienceRow = {
  id: string; name: string; phone: string; token: string; usual: string | null
  visited: boolean; days: number; visits: number; stamps: number; cards_done: number; mid_used: boolean
  sent: boolean
}

// Who the offer is for, among customers who said yes to messages. Not sent first.
export async function offerAudience(businessId: string, o: Offer): Promise<AudienceRow[]> {
  const filter = {
    all: 'true',
    due: 'x.days >= x.rebook_days AND x.days < x.lapsed_days',
    quiet: 'x.days >= x.lapsed_days',
    once: 'x.visits = 1',
  }[o.audience]
  const rows = await db().unsafe(`
    SELECT x.*, EXISTS (SELECT 1 FROM messages_sent m WHERE m.offer_id = $2 AND m.customer_id = x.id) AS sent
    FROM (
      SELECT c.id, c.name, c.phone, c.token, c.usual, (c.last_visit_at IS NOT NULL) AS visited,
             floor(extract(epoch FROM now() - COALESCE(c.last_visit_at, c.joined_at)) / 86400)::int AS days,
             s.visits, s.stamps, s.cards_done, s.mid_used, p.rebook_days, p.lapsed_days
      FROM customers c JOIN customer_state s ON s.customer_id = c.id JOIN programs p ON p.business_id = c.business_id
      WHERE c.business_id = $1 AND c.consent_at IS NOT NULL
    ) x
    WHERE ${filter}
    ORDER BY sent, x.days, x.name
    LIMIT 500`, [businessId, o.id])
  return rows as unknown as AudienceRow[]
}

export const audienceLabel = (o: Pick<Offer, 'audience'>) => AUDIENCE_LABEL[o.audience]

// Clients who would gain from an offer: many gone quiet, or many who came once,
// with nothing running or waiting. Counts only, never customer names.
export async function offerOpportunities(): Promise<{ id: string; name: string; idea: string; why: string }[]> {
  const rows = await db()`
    SELECT b.id, b.name,
      count(*) FILTER (WHERE floor(extract(epoch FROM now() - COALESCE(c.last_visit_at, c.joined_at)) / 86400) >= p.lapsed_days)::int AS quiet,
      count(*) FILTER (WHERE s.visits = 1 AND floor(extract(epoch FROM now() - c.last_visit_at) / 86400) BETWEEN 3 AND p.lapsed_days - 1)::int AS once
    FROM businesses b
    JOIN programs p ON p.business_id = b.id
    JOIN customers c ON c.business_id = b.id
    JOIN customer_state s ON s.customer_id = c.id
    WHERE b.status IN ('active', 'trial')
      AND NOT EXISTS (SELECT 1 FROM offers o WHERE o.business_id = b.id AND (o.status = 'suggested' OR (o.status = 'live' AND o.ends_on >= (now() AT TIME ZONE 'America/Port_of_Spain')::date)))
    GROUP BY b.id, b.name
  `
  return rows.flatMap((r) => {
    const quiet = r.quiet as number, once = r.once as number
    if (quiet >= 10) return [{ id: r.id as string, name: r.name as string, idea: 'winback', why: `${quiet} customers gone quiet` }]
    if (once >= 8) return [{ id: r.id as string, name: r.name as string, idea: 'second', why: `${once} customers came once and not again` }]
    return []
  })
}
