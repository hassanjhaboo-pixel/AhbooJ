// Contractors (people who sell the card for you) and their leads.
// Server code only, no Next.js imports.
import { db } from './db.ts'
import { normalizePhone } from './codes.ts'
import { cleanInstagram } from './cardsetup.ts'

export const CLAIM_DAYS = 30
export const LEAD_STAGES = ['new', 'talking', 'demo', 'won', 'lost'] as const
export type LeadStage = (typeof LEAD_STAGES)[number]
export const STAGE_LABEL: Record<LeadStage, string> = {
  new: 'Not contacted yet', talking: 'Talking', demo: 'Shown the card', won: 'Signed', lost: 'Not interested',
}

type Fail = { ok: false; error: string }

// ---------- Contractors ----------
export async function createContractor(nameInput: string, phoneInput: string): Promise<{ ok: true; contractorId: string; accountId: string } | Fail> {
  const name = nameInput.trim()
  const phone = normalizePhone(phoneInput)
  if (!name || name.length > 60) return { ok: false, error: "Type the contractor's name." }
  if (!phone) return { ok: false, error: 'Check their WhatsApp number.' }
  try {
    return await db().begin(async (tx) => {
      const [k] = await tx`INSERT INTO contractors (name, phone) VALUES (${name}, ${phone}) RETURNING id`
      const [a] = await tx`
        INSERT INTO accounts (role, contractor_id, name, phone) VALUES ('contractor', ${k.id}, ${name}, ${phone}) RETURNING id
      `
      return { ok: true as const, contractorId: k.id as string, accountId: a.id as string }
    })
  } catch (err) {
    const e = err as { code?: string }
    if (e.code === '23505') return { ok: false, error: 'That WhatsApp number already has a login.' }
    throw err
  }
}

export type ContractorRow = {
  id: string; name: string; phone: string; active: boolean; account_id: string; ready: boolean
  clients: number; paying_clients: number; open_leads: number; earned: number; paid_out: number; owed: number
  earned_30d: number; last_login_at: Date | null
}

export async function listContractors(id?: string): Promise<ContractorRow[]> {
  const rows = await db()`
    SELECT k.id, k.name, k.phone, k.active, a.id AS account_id, (a.password_hash IS NOT NULL) AS ready, a.last_login_at,
      (SELECT count(*) FROM businesses b WHERE b.contractor_id = k.id)::int AS clients,
      (SELECT count(*) FROM businesses b WHERE b.contractor_id = k.id AND b.client_number IS NOT NULL)::int AS paying_clients,
      (SELECT count(*) FROM leads l WHERE l.contractor_id = k.id AND l.stage NOT IN ('won', 'lost') AND l.claim_ends_at > now())::int AS open_leads,
      COALESCE((SELECT sum(p.commission) FROM payments p WHERE p.contractor_id = k.id), 0)::float AS earned,
      COALESCE((SELECT sum(p.commission) FROM payments p WHERE p.contractor_id = k.id AND p.paid_on > current_date - 30), 0)::float AS earned_30d,
      COALESCE((SELECT sum(o.amount) FROM payouts o WHERE o.contractor_id = k.id), 0)::float AS paid_out
    FROM contractors k JOIN accounts a ON a.contractor_id = k.id
    WHERE ${id ? db()`k.id = ${id}` : db()`true`}
    ORDER BY k.active DESC, k.name
  `
  return rows.map((r) => ({ ...r, owed: Math.round((Number(r.earned) - Number(r.paid_out)) * 100) / 100 })) as unknown as ContractorRow[]
}

export async function getContractor(id: string): Promise<ContractorRow | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null
  return (await listContractors(id))[0] ?? null
}

// Switching a contractor off logs them out and frees their open leads for
// someone else. What they already earned stays, so you can still pay it.
export async function setContractorActive(id: string, active: boolean): Promise<void> {
  await db().begin(async (tx) => {
    await tx`UPDATE contractors SET active = ${active} WHERE id = ${id}`
    if (!active) {
      await tx`DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts WHERE contractor_id = ${id})`
      await tx`UPDATE leads SET claim_ends_at = now(), updated_at = now() WHERE contractor_id = ${id} AND stage NOT IN ('won', 'lost') AND claim_ends_at > now()`
    }
  })
}

export async function recordPayout(contractorId: string, amountInput: string, note: string): Promise<{ ok: true } | Fail> {
  const amount = Number(amountInput)
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return { ok: false, error: 'Type the amount you paid them.' }
  await db()`INSERT INTO payouts (contractor_id, amount, note) VALUES (${contractorId}, ${Math.round(amount * 100) / 100}, ${note.trim().slice(0, 200) || null})`
  return { ok: true }
}

export async function payoutsFor(contractorId: string) {
  const rows = await db()`SELECT id, amount::float, note, paid_on FROM payouts WHERE contractor_id = ${contractorId} ORDER BY paid_on DESC, created_at DESC LIMIT 50`
  return rows as unknown as { id: string; amount: number; note: string | null; paid_on: Date }[]
}

// A contractor's clients and what each has earned them. Names, plan and
// payments only: never the client's customers.
export async function clientsOf(contractorId: string) {
  const rows = await db()`
    SELECT b.id, b.name, b.plan, b.status, b.monthly_fee::float, b.commission_rate::float, b.client_number, b.trial_ends_on,
      COALESCE((SELECT sum(p.months) FROM payments p WHERE p.business_id = b.id), 0)::int AS months_paid,
      COALESCE((SELECT sum(p.commission) FROM payments p WHERE p.business_id = b.id AND p.contractor_id = ${contractorId}), 0)::float AS earned,
      (SELECT max(p.covers_to) FROM payments p WHERE p.business_id = b.id) AS paid_until
    FROM businesses b WHERE b.contractor_id = ${contractorId}
    ORDER BY b.client_number NULLS LAST, b.created_at
  `
  return rows as unknown as {
    id: string; name: string; plan: string; status: string; monthly_fee: number; commission_rate: number | null
    client_number: number | null; trial_ends_on: Date | null; months_paid: number; earned: number; paid_until: Date | null
  }[]
}

// The next paying client: how many they have, and whether the next one is a 75% one.
export async function nextClientNumber(contractorId: string): Promise<number> {
  const [r] = await db()`SELECT COALESCE(max(client_number), 0)::int AS n FROM businesses WHERE contractor_id = ${contractorId}`
  return (r.n as number) + 1
}

// ---------- Leads ----------
export type Lead = {
  id: string; contractor_id: string | null; contractor_name: string | null; business_name: string; phone: string | null
  instagram: string | null; area: string | null; notes: string | null; stage: LeadStage; claim_ends_at: Date
  business_id: string | null; created_at: Date; updated_at: Date; held: boolean
}

const LEAD_COLUMNS = (sql: ReturnType<typeof db>) => sql`
  l.id, l.contractor_id, k.name AS contractor_name, l.business_name, l.phone, l.instagram, l.area, l.notes, l.stage,
  l.claim_ends_at, l.business_id, l.created_at, l.updated_at,
  (l.stage NOT IN ('won', 'lost') AND l.claim_ends_at > now()) AS held
`

export type LeadInput = { businessName: string; phone: string; instagram: string; area: string; notes: string }
type AddResult = { ok: true; id: string } | Fail

// Log a lead. If someone else holds the same shop (same WhatsApp number or
// Instagram) the lead is refused and you are told until when; if the shop is
// already a client, it is refused too.
export async function addLead(contractorId: string | null, input: LeadInput): Promise<AddResult> {
  const businessName = input.businessName.trim()
  if (!businessName || businessName.length > 80) return { ok: false, error: 'Type the business name.' }
  const phone = input.phone.trim() ? normalizePhone(input.phone) : null
  if (input.phone.trim() && !phone) return { ok: false, error: 'Check the WhatsApp number, or leave it empty.' }
  const ig = cleanInstagram(input.instagram)
  if (ig === false) return { ok: false, error: 'Check the Instagram name, or leave it empty.' }
  const instagram = ig ? ig.toLowerCase() : null
  if (!phone && !instagram) return { ok: false, error: 'Add their WhatsApp number or Instagram, so the lead can be told apart from others.' }
  const area = input.area.trim().slice(0, 60) || null
  const notes = input.notes.trim().slice(0, 500) || null

  const sql = db()
  return sql.begin(async (tx): Promise<AddResult> => {
    // One lead at a time, so two contractors logging the same shop at the
    // same moment cannot both get it.
    await tx`SELECT pg_advisory_xact_lock(4243)`
    const client = await tx`
      SELECT 1 FROM businesses b
      WHERE (${phone}::text IS NOT NULL AND (b.whatsapp = ${phone} OR EXISTS (SELECT 1 FROM accounts a WHERE a.business_id = b.id AND a.phone = ${phone})))
         OR (${instagram}::text IS NOT NULL AND lower(b.instagram) = ${instagram})
      LIMIT 1
    `
    if (client.length) return { ok: false, error: 'That business is already a client.' }
    const held = await tx`
      SELECT contractor_id, claim_ends_at FROM leads
      WHERE stage NOT IN ('won', 'lost') AND claim_ends_at > now()
        AND ((${phone}::text IS NOT NULL AND phone = ${phone}) OR (${instagram}::text IS NOT NULL AND instagram = ${instagram}))
      ORDER BY claim_ends_at DESC LIMIT 1
    `
    if (held.length) {
      const until = new Date(held[0].claim_ends_at as Date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'America/Port_of_Spain' })
      return held[0].contractor_id === contractorId
        ? { ok: false, error: 'You already have this lead.' }
        : { ok: false, error: `Someone else is already talking to this business. It is theirs until ${until}.` }
    }
    const [row] = await tx`
      INSERT INTO leads (contractor_id, business_name, phone, instagram, area, notes, claim_ends_at)
      VALUES (${contractorId}, ${businessName}, ${phone}, ${instagram}, ${area}, ${notes}, now() + make_interval(days => ${CLAIM_DAYS}))
      RETURNING id
    `
    return { ok: true, id: row.id as string }
  })
}

export async function listLeads(filter: { contractorId?: string | null; all?: boolean } = {}): Promise<Lead[]> {
  const sql = db()
  const who = filter.all ? sql`true` : filter.contractorId ? sql`l.contractor_id = ${filter.contractorId}` : sql`l.contractor_id IS NULL`
  const rows = await sql`
    SELECT ${LEAD_COLUMNS(sql)}
    FROM leads l LEFT JOIN contractors k ON k.id = l.contractor_id
    WHERE ${who}
    ORDER BY (l.stage NOT IN ('won', 'lost') AND l.claim_ends_at > now()) DESC, l.claim_ends_at ASC
    LIMIT 300
  `
  return rows as unknown as Lead[]
}

// Contractors move their own leads along; you can move anyone's. Won and lost
// are final for the contractor. Only you (the operator) reopen one.
export async function setLeadStage(leadId: string, stage: string, contractorId: string | null): Promise<{ ok: true } | Fail> {
  if (!(LEAD_STAGES as readonly string[]).includes(stage)) return { ok: false, error: 'Pick a stage.' }
  if (contractorId && stage === 'won') return { ok: false, error: 'A lead is marked signed when the business is added.' }
  const rows = await db()`
    UPDATE leads SET stage = ${stage}, updated_at = now()
    WHERE id = ${leadId} AND ${contractorId ? db()`contractor_id = ${contractorId} AND stage NOT IN ('won', 'lost')` : db()`true`}
    RETURNING id
  `
  return rows.length ? { ok: true } : { ok: false, error: 'That lead can no longer be changed.' }
}

// Only the operator extends a hold, so a contractor cannot sit on a shop forever.
export async function extendClaim(leadId: string, days = CLAIM_DAYS): Promise<void> {
  await db()`
    UPDATE leads SET claim_ends_at = GREATEST(claim_ends_at, now()) + make_interval(days => ${days}), updated_at = now()
    WHERE id = ${leadId} AND stage NOT IN ('won', 'lost')
  `
}

export async function releaseLead(leadId: string): Promise<void> {
  await db()`UPDATE leads SET claim_ends_at = now(), updated_at = now() WHERE id = ${leadId}`
}

// The lead a new client came from, if a contractor still holds it.
export async function heldLeadFor(phone: string | null, instagramInput: string | null) {
  const instagram = instagramInput ? instagramInput.toLowerCase() : null
  if (!phone && !instagram) return null
  const rows = await db()`
    SELECT id, contractor_id FROM leads
    WHERE stage NOT IN ('won', 'lost') AND claim_ends_at > now()
      AND ((${phone}::text IS NOT NULL AND phone = ${phone}) OR (${instagram}::text IS NOT NULL AND instagram = ${instagram}))
    ORDER BY created_at ASC LIMIT 1
  `
  return (rows[0] as unknown as { id: string; contractor_id: string | null }) ?? null
}
