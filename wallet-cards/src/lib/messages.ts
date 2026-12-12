// Recording message taps and the customer's yes or no to messages.
// Server code only. Every function takes the business id from the login,
// so one business can never message or change another business's customers.
import { db } from './db.ts'
import { MESSAGE_KINDS, type MessageKind } from './compose.ts'
import type { ActionResult } from './counter.ts'

// Only for customers who said yes to messages.
export async function logMessage(businessId: string, customerId: string, kind: string, sentBy: string): Promise<boolean> {
  if (!MESSAGE_KINDS.includes(kind as MessageKind)) return false
  const rows = await db()`
    INSERT INTO messages_sent (business_id, customer_id, kind, sent_by)
    SELECT ${businessId}, c.id, ${kind}, ${sentBy.slice(0, 60)}
    FROM customers c
    WHERE c.id = ${customerId} AND c.business_id = ${businessId} AND c.consent_at IS NOT NULL
    RETURNING id
  `
  return rows.length === 1
}

// Staff switch this off when a customer asks to stop, or on when they say yes in person.
export async function setConsent(businessId: string, customerId: string, yes: boolean): Promise<ActionResult> {
  const rows = await db()`
    UPDATE customers SET consent_at = ${yes ? db()`COALESCE(consent_at, now())` : null}
    WHERE id = ${customerId} AND business_id = ${businessId}
    RETURNING id
  `
  if (!rows.length) return { ok: false, error: 'Customer not found.' }
  return yes
    ? { ok: true, message: 'Messages on.', code: 'consent-on' }
    : { ok: true, message: 'Messages off. No send buttons will show for them.', code: 'consent-off' }
}

export async function lastMessage(businessId: string, customerId: string): Promise<{ kind: MessageKind; days: number; sent_by: string | null } | null> {
  const [r] = await db()`
    SELECT kind, sent_by, floor(extract(epoch FROM now() - created_at) / 86400)::int AS days
    FROM messages_sent WHERE business_id = ${businessId} AND customer_id = ${customerId}
    ORDER BY created_at DESC LIMIT 1
  `
  return (r as unknown as { kind: MessageKind; days: number; sent_by: string | null }) ?? null
}

// An offer message: logged against the offer, so the owner sees who has had it.
export async function logOfferMessage(businessId: string, customerId: string, offerId: string, sentBy: string): Promise<boolean> {
  const rows = await db()`
    INSERT INTO messages_sent (business_id, customer_id, kind, sent_by, offer_id)
    SELECT ${businessId}, c.id, 'offer', ${sentBy.slice(0, 60)}, o.id
    FROM customers c JOIN offers o ON o.business_id = c.business_id
    WHERE c.id = ${customerId} AND c.business_id = ${businessId} AND c.consent_at IS NOT NULL
      AND o.id = ${offerId} AND o.status = 'live'
    RETURNING id
  `
  return rows.length === 1
}
