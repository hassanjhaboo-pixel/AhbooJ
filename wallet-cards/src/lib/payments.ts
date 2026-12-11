// Client payments, the commission each one earns, and the money figures on
// the operator console. Server code only, no Next.js imports.
import { db } from './db.ts'
import { commissionFor, coverage, rateForClientNumber } from './commission.ts'

type Fail = { ok: false; error: string }
export const METHODS = ['bank', 'cash', 'card', 'other'] as const
export const METHOD_LABEL: Record<string, string> = { bank: 'Bank transfer', cash: 'Cash', card: 'Card', other: 'Other' }

// Today's date in Trinidad, as 'YYYY-MM-DD'.
export function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Port_of_Spain' }).format(new Date())
}
const day = (d: Date | string) => (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10))

export type PaymentInput = { amount: string; months: string; method: string; note: string; paidOn?: string }
export type PaymentResult = { ok: true; commission: number; rate: number | null; coversTo: string; contractorName: string | null } | Fail

export async function recordPayment(businessId: string, input: PaymentInput): Promise<PaymentResult> {
  const amount = Math.round(Number(input.amount) * 100) / 100
  const months = Number(input.months || 1)
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return { ok: false, error: 'Type the amount they paid.' }
  if (!Number.isInteger(months) || months < 1 || months > 12) return { ok: false, error: 'A payment covers 1 to 12 months.' }
  const method = (METHODS as readonly string[]).includes(input.method) ? input.method : 'other'
  const paidOn = input.paidOn && /^\d{4}-\d{2}-\d{2}$/.test(input.paidOn) ? input.paidOn : today()
  if (paidOn > today()) return { ok: false, error: 'The payment date cannot be in the future.' }
  const note = input.note.trim().slice(0, 200) || null

  return db().begin(async (tx): Promise<PaymentResult> => {
    // Lock this client's row, so two payments saved at once still chain their dates.
    const [b] = await tx`
      SELECT b.id, b.status, b.contractor_id, b.commission_rate::float AS rate, k.name AS contractor_name
      FROM businesses b LEFT JOIN contractors k ON k.id = b.contractor_id
      WHERE b.id = ${businessId} FOR UPDATE OF b
    `
    if (!b) return { ok: false, error: 'That business no longer exists.' }
    let rate = b.rate as number | null
    if (b.contractor_id && rate === null) {
      // First payment from this contractor's client: it becomes their next
      // numbered client, and every 4th one earns the higher rate.
      await tx`SELECT pg_advisory_xact_lock(hashtext(${'clients:' + b.contractor_id}))`
      const [n] = await tx`SELECT COALESCE(max(client_number), 0)::int + 1 AS n FROM businesses WHERE contractor_id = ${b.contractor_id}`
      rate = rateForClientNumber(n.n as number)
      await tx`UPDATE businesses SET client_number = ${n.n}, commission_rate = ${rate} WHERE id = ${businessId}`
    }
    const [prior] = await tx`
      SELECT COALESCE(sum(months), 0)::int AS months, max(covers_to) AS last_to FROM payments WHERE business_id = ${businessId}
    `
    const cover = coverage(paidOn, months, prior.last_to ? day(prior.last_to as Date) : null)
    const commission = b.contractor_id && rate !== null ? commissionFor({ amount, months, priorMonths: prior.months as number, rate }) : 0
    await tx`
      INSERT INTO payments (business_id, amount, months, covers_from, covers_to, method, note, contractor_id, commission, paid_on)
      VALUES (${businessId}, ${amount}, ${months}, ${cover.from}, ${cover.to}, ${method}, ${note}, ${b.contractor_id}, ${commission}, ${paidOn})
    `
    // A trial that pays has become a paying client.
    if (b.status === 'trial') await tx`UPDATE businesses SET status = 'active' WHERE id = ${businessId}`
    return { ok: true, commission, rate, coversTo: cover.to, contractorName: (b.contractor_name as string) ?? null }
  })
}

// Only the newest payment can be removed, so the paid-up dates stay a chain.
export async function removeLastPayment(businessId: string): Promise<{ ok: true } | Fail> {
  return db().begin(async (tx) => {
    const [b] = await tx`SELECT contractor_id, client_number FROM businesses WHERE id = ${businessId} FOR UPDATE`
    const rows = await tx`
      DELETE FROM payments WHERE id = (
        SELECT id FROM payments WHERE business_id = ${businessId} ORDER BY covers_to DESC, created_at DESC LIMIT 1
      ) RETURNING id
    `
    if (!rows.length) return { ok: false as const, error: 'There is no payment to remove.' }
    // If that was their only payment, and no later client of the same
    // contractor has been numbered since, they go back to not paying yet.
    const [left] = await tx`SELECT count(*)::int AS n FROM payments WHERE business_id = ${businessId}`
    if (left.n === 0 && b?.contractor_id && b.client_number) {
      const [top] = await tx`SELECT max(client_number)::int AS n FROM businesses WHERE contractor_id = ${b.contractor_id}`
      if (top.n === b.client_number) await tx`UPDATE businesses SET client_number = NULL, commission_rate = NULL WHERE id = ${businessId}`
    }
    return { ok: true as const }
  })
}

export type Payment = {
  id: string; amount: number; months: number; covers_from: Date; covers_to: Date; method: string; note: string | null
  commission: number; contractor_name: string | null; paid_on: Date
}

export async function paymentsFor(businessId: string): Promise<Payment[]> {
  const rows = await db()`
    SELECT p.id, p.amount::float, p.months, p.covers_from, p.covers_to, p.method, p.note, p.commission::float, k.name AS contractor_name, p.paid_on
    FROM payments p LEFT JOIN contractors k ON k.id = p.contractor_id
    WHERE p.business_id = ${businessId} ORDER BY p.covers_to DESC, p.created_at DESC
  `
  return rows as unknown as Payment[]
}

export async function recentPayments(limit = 50) {
  const rows = await db()`
    SELECT p.id, p.amount::float, p.months, p.covers_to, p.method, p.commission::float, p.paid_on,
           b.id AS business_id, b.name AS business_name, k.name AS contractor_name
    FROM payments p JOIN businesses b ON b.id = p.business_id LEFT JOIN contractors k ON k.id = p.contractor_id
    ORDER BY p.paid_on DESC, p.created_at DESC LIMIT ${limit}
  `
  return rows as unknown as {
    id: string; amount: number; months: number; covers_to: Date; method: string; commission: number; paid_on: Date
    business_id: string; business_name: string; contractor_name: string | null
  }[]
}

// The figures at the top of the console.
export async function moneyOverview() {
  const t = today()
  const [r] = await db()`
    SELECT
      COALESCE((SELECT sum(monthly_fee) FROM businesses WHERE status = 'active'), 0)::float AS monthly,
      (SELECT count(*) FROM businesses WHERE status = 'active')::int AS paying,
      (SELECT count(*) FROM businesses WHERE status = 'trial')::int AS trials,
      (SELECT count(*) FROM businesses WHERE status = 'trial' AND trial_ends_on <= ${t}::date + 7)::int AS trials_ending,
      (SELECT count(*) FROM businesses b WHERE b.status = 'active'
         AND COALESCE((SELECT max(covers_to) FROM payments p WHERE p.business_id = b.id), '-infinity') <= ${t}::date)::int AS overdue,
      COALESCE((SELECT sum(amount) FROM payments WHERE paid_on > ${t}::date - 30), 0)::float AS received_30d,
      (COALESCE((SELECT sum(commission) FROM payments), 0) - COALESCE((SELECT sum(amount) FROM payouts), 0))::float AS owed
  `
  return r as unknown as { monthly: number; paying: number; trials: number; trials_ending: number; overdue: number; received_30d: number; owed: number }
}
