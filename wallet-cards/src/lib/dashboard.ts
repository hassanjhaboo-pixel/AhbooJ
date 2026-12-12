// The owner's customer lists: who is due back and who has gone quiet.
// Server code only, no Next.js imports.
//
// "Last seen" is the last stamped visit, or the day they joined if they have
// not had a visit yet. Each business sets two numbers on its card setup:
//   rebook_days  (default 21): after this many days a customer is due back
//   lapsed_days  (default 60): after this many days they have gone quiet
import { db } from './db.ts'

export type ListName = 'all' | 'due' | 'quiet' | 'birthday' | 'anniversary' | 'once'

export type CustomerRow = {
  id: string
  name: string
  phone: string
  usual: string | null
  personal_note: string | null
  consent: boolean        // ticked "message me" when joining
  visited: boolean        // has had at least one stamped visit
  days: number            // days since last seen
  stamps: number
  visits: number
  cards_done: number
  mid_used: boolean
  reward_ready: boolean
  token: string           // for the card link in messages
  last_msg_kind: string | null
  last_msg_days: number | null
  birthday_md: string | null
  birthday_used: boolean   // birthday treat already used this year
  anniv_days: number       // days to their next card anniversary
  anniv_years: number      // which anniversary that is (0 = not a year yet)
}

const LIST_FILTER = {
  all: 'true',
  due: 'x.days >= x.rebook_days AND x.days < x.lapsed_days',
  quiet: 'x.days >= x.lapsed_days',
  birthday: "x.birthday_md IS NOT NULL AND substr(x.birthday_md, 1, 2) = to_char(now() AT TIME ZONE 'America/Port_of_Spain', 'MM')",
  anniversary: 'x.anniv_years >= 1 AND x.anniv_days <= 14',
  once: 'x.visits = 1 AND x.days >= 3 AND x.days < x.lapsed_days',
} as const

// Due back: longest wait first, so the ones about to go quiet are on top.
// Gone quiet: most recent first, as they are the easiest to win back.
const LIST_ORDER = {
  all: 'x.days ASC, x.name ASC',
  due: 'x.days DESC, x.name ASC',
  quiet: 'x.days ASC, x.name ASC',
  birthday: 'x.birthday_used ASC, x.birthday_md ASC, x.name ASC',
  anniversary: 'x.anniv_days ASC, x.name ASC',
  once: 'x.days ASC, x.name ASC',
} as const

export async function customerList(businessId: string, list: ListName, opts: { q?: string; limit?: number } = {}): Promise<CustomerRow[]> {
  const sql = db()
  const limit = Math.min(Math.max(opts.limit ?? 200, 1), 500)
  const q = (opts.q ?? '').trim().slice(0, 40)
  const digits = q.replace(/\D/g, '')
  const nameLike = `%${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`
  const search = q
    ? digits.length >= 4
      ? sql`AND (x.name ILIKE ${nameLike} OR x.phone LIKE ${'%' + digits})`
      : sql`AND x.name ILIKE ${nameLike}`
    : sql``

  const rows = await sql`
    SELECT x.id, x.name, x.phone, x.usual, x.personal_note, x.consent, x.visited, x.days,
           x.stamps, x.visits, x.cards_done, x.mid_used, (x.stamps >= x.stamps_needed) AS reward_ready, x.token,
           x.birthday_md, x.birthday_used, x.anniv_days, x.anniv_years,
           m.kind AS last_msg_kind, floor(extract(epoch FROM now() - m.created_at) / 86400)::int AS last_msg_days
    FROM (
      SELECT c.id, c.name, c.phone, c.usual, c.personal_note, c.token,
             (c.consent_at IS NOT NULL) AS consent,
             (c.last_visit_at IS NOT NULL) AS visited,
             floor(extract(epoch FROM now() - COALESCE(c.last_visit_at, c.joined_at)) / 86400)::int AS days,
             s.stamps, s.visits, s.cards_done, s.mid_used, p.stamps_needed, p.rebook_days, p.lapsed_days,
             c.birthday_md,
             EXISTS (SELECT 1 FROM card_events e WHERE e.customer_id = c.id AND e.kind = 'birthday_used'
                       AND extract(year FROM e.created_at AT TIME ZONE 'America/Port_of_Spain') = extract(year FROM now() AT TIME ZONE 'America/Port_of_Spain')
                       AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id)) AS birthday_used,
             a.anniv_days, a.anniv_years
      FROM customers c
      JOIN customer_state s ON s.customer_id = c.id
      JOIN programs p ON p.business_id = c.business_id
      CROSS JOIN LATERAL (
        -- Days to the next card anniversary and which one it is, in Trinidad dates.
        SELECT CASE WHEN (j.jd + make_interval(years => j.yrs))::date = j.td THEN 0
                    ELSE (j.jd + make_interval(years => j.yrs + 1))::date - j.td END AS anniv_days,
               CASE WHEN (j.jd + make_interval(years => j.yrs))::date = j.td THEN j.yrs ELSE j.yrs + 1 END AS anniv_years
        FROM (SELECT (c.joined_at AT TIME ZONE 'America/Port_of_Spain')::date AS jd,
                     (now() AT TIME ZONE 'America/Port_of_Spain')::date AS td,
                     extract(year FROM age((now() AT TIME ZONE 'America/Port_of_Spain')::date, (c.joined_at AT TIME ZONE 'America/Port_of_Spain')::date))::int AS yrs) j
      ) a
      WHERE c.business_id = ${businessId}
    ) x
    LEFT JOIN LATERAL (
      SELECT kind, created_at FROM messages_sent ms WHERE ms.customer_id = x.id ORDER BY created_at DESC LIMIT 1
    ) m ON true
    WHERE ${sql.unsafe(LIST_FILTER[list])} ${search}
    ORDER BY ${sql.unsafe(LIST_ORDER[list])}
    LIMIT ${limit}
  `
  return rows as unknown as CustomerRow[]
}

// How many are on the celebration lists right now, for the owner's home.
export async function perkCounts(businessId: string): Promise<{ birthday: number; anniversary: number; once: number }> {
  const [b, a, o] = await Promise.all([
    customerList(businessId, 'birthday', { limit: 500 }),
    customerList(businessId, 'anniversary', { limit: 500 }),
    customerList(businessId, 'once', { limit: 500 }),
  ])
  return { birthday: b.length, anniversary: a.length, once: o.length }
}

export async function listCounts(businessId: string): Promise<{ all: number; due: number; quiet: number; rebook_days: number; lapsed_days: number }> {
  const [r] = await db()`
    SELECT count(*)::int AS all,
           count(*) FILTER (WHERE x.days >= p.rebook_days AND x.days < p.lapsed_days)::int AS due,
           count(*) FILTER (WHERE x.days >= p.lapsed_days)::int AS quiet,
           p.rebook_days, p.lapsed_days
    FROM programs p
    LEFT JOIN (
      SELECT c.business_id,
             floor(extract(epoch FROM now() - COALESCE(c.last_visit_at, c.joined_at)) / 86400)::int AS days
      FROM customers c WHERE c.business_id = ${businessId}
    ) x ON x.business_id = p.business_id
    WHERE p.business_id = ${businessId}
    GROUP BY p.rebook_days, p.lapsed_days
  `
  return (r as unknown as { all: number; due: number; quiet: number; rebook_days: number; lapsed_days: number })
    ?? { all: 0, due: 0, quiet: 0, rebook_days: 21, lapsed_days: 60 }
}

export function seenLine(r: Pick<CustomerRow, 'visited' | 'days'>): string {
  const when = r.days === 0 ? 'today' : r.days === 1 ? 'yesterday' : `${r.days} days ago`
  return r.visited ? `Last in ${when}` : `Joined ${when}, no visit yet`
}

// 18687084174 -> +1 868 708 4174. Other lengths are shown as typed, with a +.
export function showPhone(digits: string): string {
  const m = /^1(\d{3})(\d{3})(\d{4})$/.exec(digits)
  return m ? `+1 ${m[1]} ${m[2]} ${m[3]}` : `+${digits}`
}

// Stamped visits per day for the last `days` days, in Trinidad time, oldest first.
// Days with no visits are included as 0 so the chart has no gaps.
export async function visitsByDay(businessId: string, days = 30): Promise<{ day: string; visits: number }[]> {
  const rows = await db()`
    WITH d AS (
      SELECT generate_series((now() AT TIME ZONE 'America/Port_of_Spain')::date - (${days}::int - 1),
                             (now() AT TIME ZONE 'America/Port_of_Spain')::date, interval '1 day')::date AS day
    )
    SELECT to_char(d.day, 'YYYY-MM-DD') AS day, count(e.id)::int AS visits
    FROM d
    LEFT JOIN card_events e
      ON e.business_id = ${businessId} AND e.kind = 'stamp'
     AND (e.created_at AT TIME ZONE 'America/Port_of_Spain')::date = d.day
     AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id)
    GROUP BY d.day ORDER BY d.day
  `
  return rows as unknown as { day: string; visits: number }[]
}

// What is left to set up, shown on the owner's home until it is all done.
export async function setupChecklist(businessId: string) {
  const [r] = await db()`
    SELECT (b.logo_url IS NOT NULL OR b.logo_version IS NOT NULL) AS logo, b.booking_url IS NOT NULL AS booking, b.instagram IS NOT NULL AS instagram,
           (b.address IS NOT NULL AND b.hours IS NOT NULL) AS where_when,
           (p.signer <> 'the team') AS signer,
           EXISTS (SELECT 1 FROM staff s WHERE s.business_id = b.id AND s.active) AS staff,
           EXISTS (SELECT 1 FROM customers c WHERE c.business_id = b.id) AS first_customer
    FROM businesses b JOIN programs p ON p.business_id = b.id WHERE b.id = ${businessId}
  `
  const done = r as unknown as Record<string, boolean>
  return [
    { key: 'staff', label: 'Add a staff PIN, so the counter can stamp cards', href: '#staff', done: done.staff },
    { key: 'first_customer', label: 'Get your first customer: print the QR poster for your counter', href: '/owner/poster', done: done.first_customer },
    { key: 'signer', label: 'Sign your messages with your name, e.g. "Asha at Glow Nails"', href: '/owner/card#messages', done: done.signer },
    { key: 'booking', label: 'Add your booking link (Fresha, Booksy, Square, Calendly or your website)', href: '/owner/card#back', done: done.booking },
    { key: 'logo', label: 'Add your logo to the card', href: '/owner/card#logo', done: done.logo },
    { key: 'instagram', label: 'Add your Instagram', href: '/owner/card#back', done: done.instagram },
    { key: 'where_when', label: 'Add your address and opening hours', href: '/owner/card#back', done: done.where_when },
  ]
}
