// Prepaid packages and store credit, kept as a ledger like the stamps.
// Server code only. Every function matches on the business id from the login.
import { db } from './db.ts'
import type { ActionResult } from './counter.ts'

type Sql = ReturnType<typeof db>
const UNDO_MINUTES = 30

export type Balance = { sessions: number; packageLabel: string | null; credit: number }

const live = `NOT EXISTS (SELECT 1 FROM balance_events v WHERE v.voids_event = e.id) AND e.kind <> 'void'`

export async function getBalance(customerId: string, sql: Sql = db()): Promise<Balance> {
  const [r] = await sql.unsafe(`
    SELECT COALESCE(sum(e.sessions), 0)::int AS sessions, COALESCE(sum(e.amount), 0)::float AS credit,
           (SELECT e2.label FROM balance_events e2 WHERE e2.customer_id = $1 AND e2.kind = 'package_sold'
              AND NOT EXISTS (SELECT 1 FROM balance_events v WHERE v.voids_event = e2.id)
            ORDER BY e2.created_at DESC LIMIT 1) AS label
    FROM balance_events e WHERE e.customer_id = $1 AND ${live}`, [customerId])
  return { sessions: r?.sessions ?? 0, credit: Math.round((r?.credit ?? 0) * 100) / 100, packageLabel: (r?.label as string) ?? null }
}

export const money = (n: number) => `TT$${Number.isInteger(n) ? n : n.toFixed(2)}`

function amountFrom(v: string | undefined): number | null {
  const n = Number((v ?? '').replace(/[^0-9.]/g, ''))
  return Number.isFinite(n) && n > 0 && n <= 100000 ? Math.round(n * 100) / 100 : null
}

async function locked<T>(businessId: string, customerId: string, fn: (tx: Sql) => Promise<T>): Promise<T | null> {
  return db().begin(async (tx) => {
    const rows = await tx`
      SELECT c.id FROM customers c JOIN programs p ON p.business_id = c.business_id
      WHERE c.id = ${customerId} AND c.business_id = ${businessId} FOR UPDATE OF c
    `
    if (!rows.length) return null
    return fn(tx as unknown as Sql)
  }) as Promise<T | null>
}

const add = (tx: Sql, b: string, c: string, kind: string, sessions: number, amount: number, label: string | null, who: string) => tx`
  INSERT INTO balance_events (business_id, customer_id, kind, sessions, amount, label, staff_label)
  VALUES (${b}, ${c}, ${kind}, ${sessions}, ${amount}, ${label}, ${who})
`

export async function sellPackage(businessId: string, customerId: string, label: string, sessionsInput: string, who: string): Promise<ActionResult> {
  const name = label.trim().replace(/\s+/g, ' ').slice(0, 60)
  const sessions = Number(sessionsInput)
  if (!name) return { ok: false, error: 'Name the package, e.g. "6 gel fills".' }
  if (!Number.isInteger(sessions) || sessions < 1 || sessions > 50) return { ok: false, error: 'Sessions must be 1 to 50.' }
  const r = await locked(businessId, customerId, async (tx) => { await add(tx, businessId, customerId, 'package_sold', sessions, 0, name, who); return true })
  return r ? { ok: true, message: `Package added: ${sessions} sessions.`, code: 'package' } : { ok: false, error: 'Customer not found.' }
}

export async function useSession(businessId: string, customerId: string, who: string): Promise<ActionResult> {
  const r = await locked(businessId, customerId, async (tx) => {
    if ((await getBalance(customerId, tx)).sessions < 1) return 'none' as const
    await add(tx, businessId, customerId, 'session_used', -1, 0, null, who)
    return 'ok' as const
  })
  if (r === null) return { ok: false, error: 'Customer not found.' }
  if (r === 'none') return { ok: false, error: 'No sessions left on their package.' }
  return { ok: true, message: 'One package session used.', code: 'session' }
}

export async function addCredit(businessId: string, customerId: string, amountInput: string, who: string): Promise<ActionResult> {
  const amount = amountFrom(amountInput)
  if (amount === null) return { ok: false, error: 'Type the amount, e.g. 100.' }
  const r = await locked(businessId, customerId, async (tx) => { await add(tx, businessId, customerId, 'credit_added', 0, amount, null, who); return true })
  return r ? { ok: true, message: `${money(amount)} credit added.`, code: 'credit-add' } : { ok: false, error: 'Customer not found.' }
}

export async function useCredit(businessId: string, customerId: string, amountInput: string, who: string): Promise<ActionResult> {
  const amount = amountFrom(amountInput)
  if (amount === null) return { ok: false, error: 'Type the amount to take off, e.g. 50.' }
  const r = await locked(businessId, customerId, async (tx) => {
    const have = (await getBalance(customerId, tx)).credit
    if (amount > have) return have
    await add(tx, businessId, customerId, 'credit_used', 0, -amount, null, who)
    return 'ok' as const
  })
  if (r === null) return { ok: false, error: 'Customer not found.' }
  if (r !== 'ok') return { ok: false, error: `They only have ${money(r)} credit.` }
  return { ok: true, message: `${money(amount)} credit used.`, code: 'credit-use' }
}

const KIND_WORD: Record<string, string> = { package_sold: 'package sale', session_used: 'package session', credit_added: 'credit top-up', credit_used: 'credit use' }

export async function lastBalanceChange(businessId: string, customerId: string): Promise<{ id: string; what: string } | null> {
  const [r] = await db().unsafe(`
    SELECT e.id, e.kind FROM balance_events e
    WHERE e.business_id = $1 AND e.customer_id = $2 AND ${live}
      AND e.created_at > now() - make_interval(mins => ${UNDO_MINUTES})
    ORDER BY e.created_at DESC LIMIT 1`, [businessId, customerId])
  return r ? { id: r.id as string, what: KIND_WORD[r.kind as string] ?? 'change' } : null
}

export async function undoBalance(businessId: string, customerId: string, who: string): Promise<ActionResult> {
  const r = await locked(businessId, customerId, async (tx) => {
    const [e] = await tx.unsafe(`
      SELECT e.id, e.kind, e.sessions, e.amount FROM balance_events e
      WHERE e.business_id = $1 AND e.customer_id = $2 AND ${live}
        AND e.created_at > now() - make_interval(mins => ${UNDO_MINUTES})
      ORDER BY e.created_at DESC LIMIT 1`, [businessId, customerId])
    if (!e) return null
    await tx`
      INSERT INTO balance_events (business_id, customer_id, kind, voids_event, staff_label)
      VALUES (${businessId}, ${customerId}, 'void', ${e.id}, ${who})
    `
    return KIND_WORD[e.kind as string] ?? 'change'
  })
  if (!r) return { ok: false, error: `Nothing to undo. Only the last package or credit change in the past ${UNDO_MINUTES} minutes can be undone.` }
  return { ok: true, message: `Undone: the last ${r}.`, code: 'balance-undo' }
}
