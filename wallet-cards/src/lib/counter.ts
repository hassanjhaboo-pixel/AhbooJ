// What staff do at the counter: find a customer, stamp, redeem, undo, keep notes.
// Server code only. Every function takes the business id from the staff login,
// so staff of one business can never touch another business's customers.
import { randomUUID } from 'node:crypto'
import { db } from './db.ts'
import { normalizePhone } from './codes.ts'
import { midReady, rewardReady, type CardState, type Program } from './ladder.ts'

export type CounterCustomer = {
  id: string
  name: string
  phone: string
  token: string
  scan_code: string
  usual: string | null
  personal_note: string | null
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

    await tx`
      INSERT INTO card_events (business_id, customer_id, kind, delta, amount, staff_label, batch)
      VALUES (${businessId}, ${customerId}, 'stamp', 1, ${amount}, ${staffLabel}, ${batch})
    `
    await tx`UPDATE customers SET last_visit_at = now() WHERE id = ${customerId}`
    const s = await stateFor(tx, customerId)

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

// The latest thing staff did to this card, if it can still be undone.
export async function lastUndoable(businessId: string, customerId: string, sql: ReturnType<typeof db> = db()): Promise<{ batch: string; kind: string; at: Date } | null> {
  const rows = await sql`
    SELECT e.batch, e.kind, e.created_at
    FROM card_events e
    WHERE e.business_id = ${businessId} AND e.customer_id = ${customerId}
      AND e.kind IN ('stamp', 'redeem', 'mid_used') AND e.batch IS NOT NULL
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
  const what = result === 'stamp' ? 'stamp' : result === 'redeem' ? 'reward' : 'halfway treat'
  return { ok: true, message: `Undone: the last ${what}.`, code: `undo-${result}` }
}

export async function saveNotes(businessId: string, customerId: string, usual: string, note: string): Promise<ActionResult> {
  const u = usual.trim().slice(0, 120) || null
  const n = note.trim().slice(0, 200) || null
  const rows = await db()`
    UPDATE customers SET usual = ${u}, personal_note = ${n}
    WHERE id = ${customerId} AND business_id = ${businessId} RETURNING id
  `
  return rows.length ? { ok: true, message: 'Notes saved.', code: 'notes' } : { ok: false, error: 'Customer not found.' }
}
