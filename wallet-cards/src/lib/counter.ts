// What staff do at the counter: find a customer, stamp, redeem, undo, keep notes.
// Server code only. Every function takes the business id from the staff login,
// so staff of one business can never touch another business's customers.
import { randomUUID } from 'node:crypto'
import { db } from './db.ts'
import { normalizePhone } from './codes.ts'
import { midReady, rewardReady, type CardState, type Program } from './ladder.ts'
import { birthdayMonth, todayTT, ttIso, type Offer } from './perks.ts'
import { runningOffers } from './offers.ts'

export type CounterCustomer = {
  id: string
  name: string
  phone: string
  token: string
  scan_code: string
  usual: string | null
  personal_note: string | null
  birthday_md: string | null
  joined_at: Date
  last_visit_at: Date | null
  consent: boolean
  state: CardState
}

const UNDO_MINUTES = 30
export const DOUBLE_TAP_SECONDS = 10

export async function findByScanCode(businessId: string, code: string): Promise<CounterCustomer | null> {
  const clean = code.trim().toUpperCase()
  if (!/^[0-9A-Z]{8}$/.test(clean)) return null
  const rows = await db()`
    SELECT c.*, s.stamps, s.cards_done, s.visits, s.mid_used
    FROM customers c JOIN customer_state s ON s.customer_id = c.id
    WHERE c.business_id = ${businessId} AND c.scan_code = ${clean}
  `
  return rows[0] ? toCustomer(rows[0]) : null
}

// Search by phone number (any format) or part of a name.
export async function search(businessId: string, q: string): Promise<CounterCustomer[]> {
  const text = q.trim().slice(0, 40)
  if (!text) return []
  const phone = normalizePhone(text)
  const digits = text.replace(/\D/g, '')
  const rows = await db()`
    SELECT c.*, s.stamps, s.cards_done, s.visits, s.mid_used
    FROM customers c JOIN customer_state s ON s.customer_id = c.id
    WHERE c.business_id = ${businessId}
      AND (c.name ILIKE ${'%' + text.replace(/[%_\\]/g, '\\$&') + '%'}
           OR (${phone}::text IS NOT NULL AND c.phone = ${phone})
           OR (length(${digits}) >= 4 AND c.phone LIKE ${'%' + digits}))
    ORDER BY (c.name ILIKE ${text.replace(/[%_\\]/g, '\\$&') + '%'}) DESC, c.last_visit_at DESC NULLS LAST
    LIMIT 12
  `
  return rows.map(toCustomer)
}

// Shown before anyone types: whoever was in or joined most recently.
export async function recent(businessId: string, limit = 15): Promise<CounterCustomer[]> {
  const rows = await db()`
    SELECT c.*, s.stamps, s.cards_done, s.visits, s.mid_used
    FROM customers c JOIN customer_state s ON s.customer_id = c.id
    WHERE c.business_id = ${businessId}
    ORDER BY GREATEST(c.last_visit_at, c.joined_at) DESC
    LIMIT ${limit}
  `
  return rows.map(toCustomer)
}

function toCustomer(r: Record<string, unknown>): CounterCustomer {
  return {
    id: r.id as string, name: r.name as string, phone: r.phone as string, token: r.token as string,
    scan_code: r.scan_code as string, usual: (r.usual as string) ?? null, personal_note: (r.personal_note as string) ?? null,
    birthday_md: (r.birthday_md as string) ?? null,
    joined_at: r.joined_at as Date, last_visit_at: (r.last_visit_at as Date) ?? null,
    consent: r.consent_at !== null && r.consent_at !== undefined,
    state: { stamps: r.stamps as number, cards_done: r.cards_done as number, visits: r.visits as number, mid_used: r.mid_used as boolean },
  }
}

async function programFor(tx: ReturnType<typeof db>, businessId: string): Promise<Program> {
  const [p] = await tx`SELECT * FROM programs WHERE business_id = ${businessId}`
  return p as unknown as Program
}

async function stateFor(tx: ReturnType<typeof db>, customerId: string): Promise<CardState> {
  const [s] = await tx`SELECT stamps, cards_done, visits, mid_used FROM customer_state WHERE customer_id = ${customerId}`
  return s as unknown as CardState
}

// `code` names what happened, so the counter page can say it after reloading.
export type ActionResult = { ok: true; message: string; code: string } | { ok: false; error: string }

// Each action locks the customer's row first, so two taps at once (or two
// staff on two phones) cannot both stamp or both redeem.
async function withCustomer<T>(businessId: string, customerId: string, fn: (tx: ReturnType<typeof db>) => Promise<T>): Promise<T | null> {
  return db().begin(async (tx) => {
    const rows = await tx`SELECT id FROM customers WHERE id = ${customerId} AND business_id = ${businessId} FOR UPDATE`
    if (rows.length === 0) return null
    return fn(tx as unknown as ReturnType<typeof db>)
  }) as Promise<T | null>
}

export async function stamp(businessId: string, customerId: string, staffLabel: string, amountInput?: string): Promise<ActionResult> {
  let amount: number | null = null
  if (amountInput && amountInput.trim()) {
    amount = Number(amountInput.replace(/[^0-9.]/g, ''))
    if (!Number.isFinite(amount) || amount < 0 || amount > 100000) return { ok: false, error: 'Check the amount.' }
  }
  const codes: string[] = []
  const result = await withCustomer(businessId, customerId, async (tx) => {
    // A second stamp on the same card within a few seconds is almost always a
    // double tap or two staff scanning the same card, so it is refused.
    const recent = await tx`
      SELECT 1 FROM card_events e
      WHERE e.customer_id = ${customerId} AND e.kind = 'stamp'
        AND e.created_at > now() - make_interval(secs => ${DOUBLE_TAP_SECONDS}::int)
        AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id)
    `
    if (recent.length) return 'double' as const
    const p = await programFor(tx, businessId)
    const batch = randomUUID()
    const extras: string[] = []
    const [before] = await tx`SELECT last_visit_at FROM customers WHERE id = ${customerId}`
    const lastVisit = (before?.last_visit_at as Date | null) ?? null
    const gapDays = lastVisit ? Math.floor((Date.now() - new Date(lastVisit).getTime()) / 864e5) : null

    await tx`
      INSERT INTO card_events (business_id, customer_id, kind, delta, amount, staff_label, batch)
      VALUES (${businessId}, ${customerId}, 'stamp', 1, ${amount}, ${staffLabel}, ${batch})
    `
    await tx`UPDATE customers SET last_visit_at = now() WHERE id = ${customerId}`
    const s = await stateFor(tx, customerId)
    const bonus = async (kind: string, n: number, offerId: string | null = null) => {
      await tx`
        INSERT INTO card_events (business_id, customer_id, kind, delta, staff_label, batch, offer_id)
        VALUES (${businessId}, ${customerId}, ${kind}, ${n}, ${staffLabel}, ${batch}, ${offerId})
      `
    }
    const word = (n: number) => (n === 1 ? 'stamp' : `${n} stamps`)

    // Back soon after the last visit: the streak stamp. Back after going
    // quiet: the welcome-back bonus. Never both, the gaps do not overlap.
    // Counted on calendar days in Trinidad, so "within 21 days" means by the date on the card.
    const gapDates = lastVisit ? Math.round((Date.parse(ttIso(new Date())) - Date.parse(ttIso(new Date(lastVisit)))) / 864e5) : null
    if (p.streak_days && gapDates !== null && gapDates >= 1 && gapDates <= p.streak_days) {
      await bonus('streak', 1)
      extras.push('a streak stamp')
      codes.push('streak')
    } else if ((p.comeback_bonus ?? 0) > 0 && gapDays !== null && gapDays >= p.lapsed_days) {
      await bonus('comeback', p.comeback_bonus!)
      extras.push(`a welcome-back ${word(p.comeback_bonus!)}`)
      codes.push('comeback')
    }
    if ((p.second_bonus ?? 0) > 0 && s.visits === 2) {
      await bonus('second_bonus', p.second_bonus!)
      extras.push(`a second-visit ${word(p.second_bonus!)}`)
      codes.push('second')
    }
    // The biggest offer bonus running today, if any. One per visit.
    const offer = (await runningOffers(businessId, todayTT(), tx)).filter((o) => o.bonus_stamps > 0)
      .sort((a, b) => b.bonus_stamps - a.bonus_stamps)[0]
    if (offer) {
      await bonus('offer_bonus', offer.bonus_stamps, offer.id)
      extras.push(`${offer.bonus_stamps === 1 ? 'an offer stamp' : `${offer.bonus_stamps} offer stamps`} (${offer.title})`)
      codes.push('offer')
    }

    // A surprise stamp on every Nth visit, if the business turned it on.
    if (p.surprise_every && s.visits % p.surprise_every === 0) {
      await tx`
        INSERT INTO card_events (business_id, customer_id, kind, delta, staff_label, batch)
        VALUES (${businessId}, ${customerId}, 'surprise', 1, ${staffLabel}, ${batch})
      `
      extras.push('a surprise stamp')
      codes.push('surprise')
    }

    // First visit of someone a friend sent: both get the referral bonus.
    const [c] = await tx`SELECT referred_by, referral_paid FROM customers WHERE id = ${customerId}`
    if (s.visits === 1 && c.referred_by && !c.referral_paid && p.referral_bonus > 0) {
      await tx`
        INSERT INTO card_events (business_id, customer_id, kind, delta, staff_label, batch) VALUES
          (${businessId}, ${customerId}, 'referral_bonus', ${p.referral_bonus}, ${staffLabel}, ${batch}),
          (${businessId}, ${c.referred_by}, 'referral_bonus', ${p.referral_bonus}, ${staffLabel}, ${batch})
      `
      await tx`UPDATE customers SET referral_paid = true WHERE id = ${customerId}`
      extras.push(`a friend bonus (their friend got one too)`)
      codes.push('friend')
    }
    return extras
  })
  if (result === null) return { ok: false, error: 'Customer not found.' }
  if (result === 'double') return { ok: false, error: `This card was stamped a few seconds ago. For a second stamp, wait ${DOUBLE_TAP_SECONDS} seconds and tap again.` }
  return { ok: true, message: result.length ? `Stamped, plus ${result.join(' and ')}.` : 'Stamped.', code: ['stamp', ...codes].join('-') }
}

export async function redeem(businessId: string, customerId: string, staffLabel: string): Promise<ActionResult> {
  const result = await withCustomer(businessId, customerId, async (tx) => {
    const p = await programFor(tx, businessId)
    const s = await stateFor(tx, customerId)
    if (!rewardReady(p, s)) return false
    // Take off one full card; any extra stamps carry over to the next card.
    await tx`
      INSERT INTO card_events (business_id, customer_id, kind, delta, staff_label, batch)
      VALUES (${businessId}, ${customerId}, 'redeem', ${-p.stamps_needed}, ${staffLabel}, ${randomUUID()})
    `
    return true
  })
  if (result === null) return { ok: false, error: 'Customer not found.' }
  if (!result) return { ok: false, error: 'The reward is not ready yet.' }
  return { ok: true, message: 'Reward marked as used. A new card has started.', code: 'redeem' }
}

export async function useHalfway(businessId: string, customerId: string, staffLabel: string): Promise<ActionResult> {
  const result = await withCustomer(businessId, customerId, async (tx) => {
    const p = await programFor(tx, businessId)
    if (!midReady(p, await stateFor(tx, customerId))) return false
    await tx`
      INSERT INTO card_events (business_id, customer_id, kind, delta, staff_label, batch)
      VALUES (${businessId}, ${customerId}, 'mid_used', 0, ${staffLabel}, ${randomUUID()})
    `
    return true
  })
  if (result === null) return { ok: false, error: 'Customer not found.' }
  if (!result) return { ok: false, error: 'The halfway treat is not available right now.' }
  return { ok: true, message: 'Halfway treat marked as used.', code: 'halfway' }
}

// Birthday treat: once a year, any day of their birthday month.
export async function birthdayUsedThisYear(customerId: string, sql: ReturnType<typeof db> = db()): Promise<boolean> {
  const t = todayTT()
  const rows = await sql`
    SELECT 1 FROM card_events e
    WHERE e.customer_id = ${customerId} AND e.kind = 'birthday_used'
      AND extract(year FROM e.created_at AT TIME ZONE 'America/Port_of_Spain') = ${t.year}
      AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id)
    LIMIT 1
  `
  return rows.length > 0
}

export async function useBirthday(businessId: string, customerId: string, staffLabel: string): Promise<ActionResult> {
  const result = await withCustomer(businessId, customerId, async (tx) => {
    const p = await programFor(tx, businessId)
    const [c] = await tx`SELECT birthday_md FROM customers WHERE id = ${customerId}`
    if (!p.birthday_treat) return 'off' as const
    if (!birthdayMonth(c.birthday_md as string | null, todayTT())) return 'month' as const
    if (await birthdayUsedThisYear(customerId, tx)) return 'used' as const
    await tx`
      INSERT INTO card_events (business_id, customer_id, kind, delta, staff_label, batch)
      VALUES (${businessId}, ${customerId}, 'birthday_used', 0, ${staffLabel}, ${randomUUID()})
    `
    return 'ok' as const
  })
  if (result === null) return { ok: false, error: 'Customer not found.' }
  if (result === 'off') return { ok: false, error: 'There is no birthday treat on this card. The owner can add one in card setup.' }
  if (result === 'month') return { ok: false, error: 'The birthday treat is for their birthday month.' }
  if (result === 'used') return { ok: false, error: 'Their birthday treat was already used this year.' }
  return { ok: true, message: 'Birthday treat given.', code: 'birthday' }
}

// Offers this customer has already had their treat from.
export async function offersUsed(customerId: string, sql: ReturnType<typeof db> = db()): Promise<Set<string>> {
  const rows = await sql`
    SELECT DISTINCT e.offer_id FROM card_events e
    WHERE e.customer_id = ${customerId} AND e.kind = 'offer_used' AND e.offer_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id)
  `
  return new Set(rows.map((r) => r.offer_id as string))
}

export async function useOfferTreat(businessId: string, customerId: string, offerId: string, staffLabel: string): Promise<ActionResult> {
  const result = await withCustomer(businessId, customerId, async (tx) => {
    const offer: Offer | undefined = (await runningOffers(businessId, todayTT(), tx)).find((o) => o.id === offerId)
    if (!offer || !offer.treat) return 'off' as const
    if ((await offersUsed(customerId, tx)).has(offerId)) return 'used' as const
    await tx`
      INSERT INTO card_events (business_id, customer_id, kind, delta, staff_label, batch, offer_id)
      VALUES (${businessId}, ${customerId}, 'offer_used', 0, ${staffLabel}, ${randomUUID()}, ${offerId})
    `
    return 'ok' as const
  })
  if (result === null) return { ok: false, error: 'Customer not found.' }
  if (result === 'off') return { ok: false, error: 'That offer is not running today.' }
  if (result === 'used') return { ok: false, error: 'They already had this offer’s treat.' }
  return { ok: true, message: 'Offer treat given.', code: 'offer-treat' }
}

// The latest thing staff did to this card, if it can still be undone.
export async function lastUndoable(businessId: string, customerId: string, sql: ReturnType<typeof db> = db()): Promise<{ batch: string; kind: string; at: Date } | null> {
  const rows = await sql`
    SELECT e.batch, e.kind, e.created_at
    FROM card_events e
    WHERE e.business_id = ${businessId} AND e.customer_id = ${customerId}
      AND e.kind IN ('stamp', 'redeem', 'mid_used', 'birthday_used', 'offer_used') AND e.batch IS NOT NULL
      AND e.created_at > now() - make_interval(mins => ${UNDO_MINUTES})
      AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id)
    ORDER BY e.created_at DESC
    LIMIT 1
  `
  return rows[0] ? { batch: rows[0].batch as string, kind: rows[0].kind as string, at: rows[0].created_at as Date } : null
}

export async function undo(businessId: string, customerId: string, staffLabel: string): Promise<ActionResult> {
  const result = await withCustomer(businessId, customerId, async (tx) => {
    const last = await lastUndoable(businessId, customerId, tx)
    if (!last) return null
    // Void every event from that tap, including bonus stamps given to a friend.
    const events = await tx`
      SELECT id, customer_id, kind FROM card_events e
      WHERE e.batch = ${last.batch} AND e.business_id = ${businessId}
        AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id)
    `
    for (const e of events) {
      await tx`
        INSERT INTO card_events (business_id, customer_id, kind, delta, voids_event, staff_label)
        VALUES (${businessId}, ${e.customer_id}, 'void', 0, ${e.id}, ${staffLabel})
      `
    }
    if (events.some((e) => e.kind === 'referral_bonus')) {
      await tx`UPDATE customers SET referral_paid = false WHERE id = ${customerId}`
    }
    if (last.kind === 'stamp') {
      // Last visit goes back to the previous stamp still standing.
      await tx`
        UPDATE customers SET last_visit_at = (
          SELECT max(e.created_at) FROM card_events e
          WHERE e.customer_id = ${customerId} AND e.kind = 'stamp'
            AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id)
        ) WHERE id = ${customerId}
      `
    }
    return last.kind
  })
  if (!result) return { ok: false, error: `Nothing to undo. Only the last action in the past ${UNDO_MINUTES} minutes can be undone.` }
  const what = ({ stamp: 'stamp', redeem: 'reward', mid_used: 'halfway treat', birthday_used: 'birthday treat', offer_used: 'offer treat' } as Record<string, string>)[result] ?? 'action'
  return { ok: true, message: `Undone: the last ${what}.`, code: `undo-${result}` }
}

// Birthday from two selects: both empty clears it, a bad pair is refused.
export function birthdayFrom(month: string | undefined, day: string | undefined): string | null | false {
  const m = (month ?? '').trim(), d = (day ?? '').trim()
  if (!m && !d) return null
  const mm = m.padStart(2, '0'), dd = d.padStart(2, '0')
  if (!/^(0[1-9]|1[0-2])$/.test(mm) || !/^(0[1-9]|[12][0-9]|3[01])$/.test(dd)) return false
  const max = new Date(Date.UTC(2024, Number(mm), 0)).getUTCDate() // 2024: a leap year, so 29 Feb is allowed
  return Number(dd) <= max ? `${mm}-${dd}` : false
}

export async function saveNotes(businessId: string, customerId: string, usual: string, note: string, birthday?: { month?: string; day?: string }): Promise<ActionResult> {
  const u = usual.trim().slice(0, 120) || null
  const n = note.trim().slice(0, 200) || null
  const bd = birthday ? birthdayFrom(birthday.month, birthday.day) : undefined
  if (bd === false) return { ok: false, error: 'Check the birthday: pick a month and a day that exists.' }
  const rows = bd === undefined
    ? await db()`UPDATE customers SET usual = ${u}, personal_note = ${n} WHERE id = ${customerId} AND business_id = ${businessId} RETURNING id`
    : await db()`UPDATE customers SET usual = ${u}, personal_note = ${n}, birthday_md = ${bd} WHERE id = ${customerId} AND business_id = ${businessId} RETURNING id`
  return rows.length ? { ok: true, message: 'Notes saved.', code: 'notes' } : { ok: false, error: 'Customer not found.' }
}
