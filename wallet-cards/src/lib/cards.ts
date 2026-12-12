// Reading and writing customer cards. Server code only.
import { db } from './db.ts'
import { newReferralCode, newScanCode, newToken, normalizePhone } from './codes.ts'
import type { CardState, Program } from './ladder.ts'

export type Business = {
  id: string
  slug: string
  name: string
  kind: string
  plan: 'starter' | 'plus' | 'pro' | 'founding'
  status: 'trial' | 'active' | 'paused' | 'cancelled'
  bg_color: string
  fg_color: string
  label_color: string
  logo_url: string | null
  logo_version?: number | null
  whatsapp: string | null
  booking_url: string | null
  instagram: string | null
  address: string | null
  hours: string | null
  page_on?: boolean
  booking_on?: boolean
  review_url?: string | null
}

export type Customer = {
  id: string
  name: string
  token: string
  scan_code: string
  referral_code: string
  joined_at: Date
  birthday_md?: string | null
  last_visit_at?: Date | null
}

const PROGRAM_COLUMNS = [
  'stamps_needed', 'reward_text', 'mid_stamp', 'mid_reward', 'head_start', 'referral_bonus',
  'surprise_every', 'levels_on', 'silver_perk', 'gold_perk', 'legacy_perk', 'rebook_days',
  'lapsed_days', 'signer', 'birthday_treat', 'streak_days', 'comeback_bonus', 'second_bonus',
  'partner_perk', 'packages_on', 'credit_on',
] as const

function splitProgram(row: Record<string, unknown>): Program {
  const p = {} as Record<string, unknown>
  for (const key of PROGRAM_COLUMNS) p[key] = row[key]
  return p as Program
}

// A business that can take new members: live or on a free trial.
export async function getJoinInfo(slug: string): Promise<{ business: Business; program: Program } | null> {
  const rows = await db()`
    SELECT b.*, p.*
    FROM businesses b JOIN programs p ON p.business_id = b.id
    WHERE b.slug = ${slug} AND b.status IN ('active', 'trial')
  `
  if (rows.length === 0) return null
  return { business: rows[0] as unknown as Business, program: splitProgram(rows[0]) }
}

export type JoinInput = {
  slug: string
  name: string
  phone: string
  birthdayMonth?: string
  birthdayDay?: string
  consent: boolean
  ref?: string
}

export type JoinResult =
  | { ok: true; token: string }
  | { ok: false; error: string }

// Someone typing a number that already has a card must not be handed that
// card's link, or anyone could open a stranger's card with their number.
const ALREADY_MEMBER =
  'This number already has a card here. Ask at the counter and they will send your link again on WhatsApp.'

export async function joinCustomer(input: JoinInput): Promise<JoinResult> {
  const info = await getJoinInfo(input.slug)
  if (!info) return { ok: false, error: 'This card is not taking new members right now.' }

  const name = input.name.trim().replace(/\s+/g, ' ')
  if (name.length < 1 || name.length > 60) return { ok: false, error: 'Please type your name.' }

  const phone = normalizePhone(input.phone)
  if (!phone) return { ok: false, error: 'Please check your WhatsApp number.' }

  let birthday: string | null = null
  if (input.birthdayMonth && input.birthdayDay) {
    const m = input.birthdayMonth.padStart(2, '0')
    const d = input.birthdayDay.padStart(2, '0')
    if (/^(0[1-9]|1[0-2])$/.test(m) && /^(0[1-9]|[12][0-9]|3[01])$/.test(d)) birthday = `${m}-${d}`
  }

  const sql = db()
  const businessId = info.business.id

  const existing = await sql`SELECT 1 FROM customers WHERE business_id = ${businessId} AND phone = ${phone}`
  if (existing.length > 0) return { ok: false, error: ALREADY_MEMBER }

  let referredBy: string | null = null
  if (input.ref) {
    const r = await sql`
      SELECT id FROM customers WHERE business_id = ${businessId} AND referral_code = ${input.ref.toUpperCase()}
    `
    if (r.length > 0) referredBy = r[0].id as string
  }

  // The random codes are unique in the database. A clash is very unlikely, but
  // if one happens, try again with new codes.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const token = await sql.begin(async (tx) => {
        const [row] = await tx`
          INSERT INTO customers (business_id, name, phone, token, scan_code, referral_code, referred_by, consent_at, birthday_md)
          VALUES (${businessId}, ${name}, ${phone}, ${newToken()}, ${newScanCode()}, ${newReferralCode()},
                  ${referredBy}, ${input.consent ? new Date() : null}, ${birthday})
          RETURNING id, token
        `
        if (info.program.head_start > 0) {
          await tx`
            INSERT INTO card_events (business_id, customer_id, kind, delta)
            VALUES (${businessId}, ${row.id}, 'join_bonus', ${info.program.head_start})
          `
        }
        return row.token as string
      })
      return { ok: true, token }
    } catch (err) {
      const e = err as { code?: string; constraint_name?: string }
      if (e.code !== '23505') throw err
      if (e.constraint_name === 'customers_business_id_phone_key') {
        // Two joins with the same number at once: the other one won.
        return { ok: false, error: ALREADY_MEMBER }
      }
      // a code clashed: loop and try new codes
    }
  }
  return { ok: false, error: 'Something went wrong. Please try again.' }
}

export type CardView = {
  business: Business
  program: Program
  customer: Customer
  state: CardState
}

export async function getCard(token: string): Promise<CardView | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null
  const rows = await db()`
    SELECT b.*, p.*,
           c.id AS customer_id, c.name AS customer_name, c.token, c.scan_code, c.referral_code, c.joined_at,
           c.birthday_md, c.last_visit_at,
           s.stamps, s.cards_done, s.visits, s.mid_used
    FROM customers c
    JOIN businesses b ON b.id = c.business_id
    JOIN programs p ON p.business_id = b.id
    JOIN customer_state s ON s.customer_id = c.id
    WHERE c.token = ${token} AND b.status <> 'cancelled'
  `
  if (rows.length === 0) return null
  const r = rows[0]
  return {
    business: r as unknown as Business,
    program: splitProgram(r),
    customer: {
      id: r.customer_id as string,
      name: r.customer_name as string,
      token: r.token as string,
      scan_code: r.scan_code as string,
      referral_code: r.referral_code as string,
      joined_at: r.joined_at as Date,
      birthday_md: (r.birthday_md as string) ?? null,
      last_visit_at: (r.last_visit_at as Date) ?? null,
    },
    state: {
      stamps: r.stamps as number,
      cards_done: r.cards_done as number,
      visits: r.visits as number,
      mid_used: r.mid_used as boolean,
    },
  }
}

// Changes whenever anything on the card changes: a stamp, a reward, an undo,
// or the business editing its card. Used by the card page to update itself.
export async function cardVersion(token: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null
  const [r] = await db()`
    SELECT s.stamps, s.cards_done, s.visits, s.mid_used,
           (SELECT count(*) FROM card_events e WHERE e.customer_id = c.id)::int
             + (SELECT count(*) FROM balance_events be WHERE be.customer_id = c.id)::int AS events,
           (SELECT count(*) || '-' || COALESCE(max(o.created_at)::text, '') || string_agg(o.status, '') FROM offers o WHERE o.business_id = c.business_id) AS offers,
           c.birthday_md,
           md5(row(b.*)::text || row(p.*)::text) AS look
    FROM customers c
    JOIN customer_state s ON s.customer_id = c.id
    JOIN businesses b ON b.id = c.business_id
    JOIN programs p ON p.business_id = c.business_id
    WHERE c.token = ${token}
  `
  if (!r) return null
  // Offers and the birthday change what the card says, so they count too.
  const extra = String(r.offers ?? '') + String(r.birthday_md ?? '')
  let h = 0
  for (const ch of extra) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return [r.stamps, r.cards_done, r.visits, r.mid_used ? 1 : 0, r.events, String(r.look).slice(0, 8), h.toString(36)].join('.')
}
