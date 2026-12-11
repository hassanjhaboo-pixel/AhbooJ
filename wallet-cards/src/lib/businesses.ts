// Adding and listing client businesses (operator) and the owner's summary.
// Server code only, no Next.js imports.
import { db } from './db.ts'
import { PLAN_EXTRAS } from './site.ts'
import { normalizePhone } from './codes.ts'
import { isHex } from './contrast.ts'
import { heldLeadFor } from './contractors.ts'

export type NewBusiness = {
  name: string
  slug: string
  kind: string
  plan: string
  status: string
  ownerName: string
  ownerPhone: string
  stampsNeeded: string
  rewardText: string
  midStamp: string
  midReward: string
  headStart: string
  bgColor: string
  fgColor: string
  labelColor: string
  trialDays?: string
  monthlyFee?: string
  contractor?: string     // 'auto' (from a held lead), 'none', or a contractor id
}

// Default monthly price per plan, in TT$. The operator can change it per client.
// Plus is not settled yet (400 or 450); 400 until it is.
export const PLAN_FEE: Record<string, number> = { starter: 300, plus: 400, pro: 550, founding: 250 }
export const PLAN_LABEL: Record<string, string> = { starter: 'Starter', plus: 'Plus', pro: 'Pro', founding: 'Founding' }
export const PLANS = ['starter', 'plus', 'pro', 'founding']

const KINDS = ['beauty', 'food', 'fitness', 'pets', 'cars', 'other']

export function slugify(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
}

export async function createBusiness(input: NewBusiness): Promise<{ ok: true; businessId: string; ownerId: string } | { ok: false; error: string }> {
  const name = input.name.trim()
  if (!name || name.length > 60) return { ok: false, error: 'Type the business name.' }
  const slug = slugify(input.slug || name)
  if (!slug) return { ok: false, error: 'The link name needs letters or numbers.' }
  const kind = KINDS.includes(input.kind) ? input.kind : 'other'
  const plan = PLANS.includes(input.plan) ? input.plan : 'starter'
  const status = ['trial', 'active'].includes(input.status) ? input.status : 'active'
  const ownerName = input.ownerName.trim()
  const ownerPhone = normalizePhone(input.ownerPhone)
  if (!ownerName) return { ok: false, error: "Type the owner's name." }
  if (!ownerPhone) return { ok: false, error: "Check the owner's WhatsApp number." }

  const stampsNeeded = Number(input.stampsNeeded || 6)
  if (!Number.isInteger(stampsNeeded) || stampsNeeded < 2 || stampsNeeded > 20) return { ok: false, error: 'Stamps needed must be 2 to 20.' }
  const rewardText = input.rewardText.trim()
  if (!rewardText) return { ok: false, error: 'Type the reward, e.g. "A free gel manicure".' }
  const midStamp = input.midStamp ? Number(input.midStamp) : null
  const midReward = input.midReward.trim() || null
  if ((midStamp === null) !== (midReward === null)) return { ok: false, error: 'For a halfway treat, fill in both the stamp number and the treat.' }
  if (midStamp !== null && (!Number.isInteger(midStamp) || midStamp < 1 || midStamp >= stampsNeeded)) {
    return { ok: false, error: 'The halfway stamp must be lower than stamps needed.' }
  }
  const headStart = Number(input.headStart || 0)
  if (!Number.isInteger(headStart) || headStart < 0 || headStart > 3) return { ok: false, error: 'Head start must be 0 to 3.' }
  const colors = [input.bgColor, input.fgColor, input.labelColor]
  if (!colors.every(isHex)) return { ok: false, error: 'Pick the three card colours.' }
  const trialDays = Number(input.trialDays || 30)
  if (![30, 60].includes(trialDays)) return { ok: false, error: 'A trial is 30 or 60 days.' }
  const fee = input.monthlyFee?.trim() ? Number(input.monthlyFee) : PLAN_FEE[plan]
  if (!Number.isFinite(fee) || fee < 0 || fee > 100000) return { ok: false, error: 'Check the monthly price.' }

  // Who brought them in. 'auto' looks for a contractor's lead with the
  // owner's WhatsApp number that is still held, so the 30-day claim is kept
  // without you having to remember it.
  const choice = input.contractor ?? 'auto'
  const lead = choice === 'none' ? null : await heldLeadFor(ownerPhone, null)
  const contractorId = choice === 'auto' ? lead?.contractor_id ?? null
    : choice === 'none' ? null
    : /^[0-9a-f-]{36}$/.test(choice) ? choice : null

  try {
    return await db().begin(async (tx) => {
      const [b] = await tx`
        INSERT INTO businesses (slug, name, kind, plan, status, bg_color, fg_color, label_color, whatsapp,
                                trial_ends_on, monthly_fee, contractor_id, page_on, booking_on)
        VALUES (${slug}, ${name}, ${kind}, ${plan}, ${status}, ${colors[0]}, ${colors[1]}, ${colors[2]}, ${ownerPhone},
                ${status === 'trial' ? new Date(Date.now() + trialDays * 864e5).toISOString().slice(0, 10) : null}, ${fee}, ${contractorId},
                ${PLAN_EXTRAS[plan].page}, ${PLAN_EXTRAS[plan].booking})
        RETURNING id
      `
      // The lead this client came from is now signed.
      if (lead && lead.contractor_id === contractorId) {
        await tx`UPDATE leads SET stage = 'won', business_id = ${b.id}, updated_at = now() WHERE id = ${lead.id}`
      }
      await tx`
        INSERT INTO programs (business_id, stamps_needed, reward_text, mid_stamp, mid_reward, head_start, levels_on)
        VALUES (${b.id}, ${stampsNeeded}, ${rewardText}, ${midStamp}, ${midReward}, ${headStart}, ${plan === 'plus' || plan === 'pro'})
      `
      const [o] = await tx`
        INSERT INTO accounts (role, business_id, name, phone) VALUES ('owner', ${b.id}, ${ownerName}, ${ownerPhone})
        RETURNING id
      `
      return { ok: true as const, businessId: b.id as string, ownerId: o.id as string }
    })
  } catch (err) {
    const e = err as { code?: string; constraint_name?: string }
    if (e.code === '23505' && e.constraint_name === 'businesses_slug_key') return { ok: false, error: `The link name "${slug}" is taken. Try another.` }
    if (e.code === '23505' && e.constraint_name === 'accounts_phone_key') return { ok: false, error: 'That WhatsApp number already has a login.' }
    throw err
  }
}

export type BusinessRow = {
  id: string; slug: string; name: string; plan: string; status: string; trial_ends_on: Date | null
  owner_id: string | null; owner_name: string | null; owner_phone: string | null; owner_ready: boolean
  customers: number; visits_30d: number; last_stamp_days: number | null
  monthly_fee: number; contractor_id: string | null; contractor_name: string | null; commission_rate: number | null
  client_number: number | null; paid_until: Date | null; payments: number
}

export async function listBusinesses(id?: string): Promise<BusinessRow[]> {
  const rows = await db()`
    SELECT b.id, b.slug, b.name, b.plan, b.status, b.trial_ends_on,
           b.monthly_fee::float, b.contractor_id, k.name AS contractor_name, b.commission_rate::float, b.client_number,
           (SELECT max(p.covers_to) FROM payments p WHERE p.business_id = b.id) AS paid_until,
           (SELECT count(*) FROM payments p WHERE p.business_id = b.id)::int AS payments,
           a.id AS owner_id, a.name AS owner_name, a.phone AS owner_phone, (a.password_hash IS NOT NULL) AS owner_ready,
           (SELECT count(*) FROM customers c WHERE c.business_id = b.id)::int AS customers,
           (SELECT count(*) FROM card_events e WHERE e.business_id = b.id AND e.kind = 'stamp'
              AND e.created_at > now() - interval '30 days'
              AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id))::int AS visits_30d,
           (SELECT floor(extract(epoch FROM now() - max(e.created_at)) / 86400)::int FROM card_events e
              WHERE e.business_id = b.id AND e.kind = 'stamp') AS last_stamp_days
    FROM businesses b LEFT JOIN accounts a ON a.business_id = b.id AND a.role = 'owner'
    LEFT JOIN contractors k ON k.id = b.contractor_id
    WHERE ${id ? db()`b.id = ${id}` : db()`true`}
    ORDER BY b.created_at DESC
  `
  return rows as unknown as BusinessRow[]
}

export async function getBusinessRow(id: string): Promise<BusinessRow | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null
  return (await listBusinesses(id))[0] ?? null
}

export async function setStatus(id: string, status: string): Promise<void> {
  if (!['trial', 'active', 'paused', 'cancelled'].includes(status)) return
  await db()`UPDATE businesses SET status = ${status} WHERE id = ${id}`
  // A cancelled business's owner and staff are logged out.
  if (status === 'cancelled') {
    await db()`DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts WHERE business_id = ${id})`
    await db()`DELETE FROM staff_sessions WHERE business_id = ${id}`
  }
}

export async function setPlanAndFee(id: string, planInput: string, feeInput: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!PLANS.includes(planInput)) return { ok: false, error: 'Pick a plan.' }
  const fee = Number(feeInput)
  if (!feeInput.trim() || !Number.isFinite(fee) || fee < 0 || fee > 100000) return { ok: false, error: 'Check the monthly price.' }
  // A new plan brings its extras (website, booking). Keeping the same plan
  // leaves any extras you switched on by hand alone.
  const x = PLAN_EXTRAS[planInput]
  await db()`
    UPDATE businesses SET monthly_fee = ${fee},
      page_on = CASE WHEN plan = ${planInput} THEN page_on ELSE ${x.page || x.booking} END,
      booking_on = CASE WHEN plan = ${planInput} THEN booking_on ELSE ${x.booking} END,
      plan = ${planInput}
    WHERE id = ${id}`
  return { ok: true }
}

// Push a trial's end date back. From today if it already ended.
export async function extendTrial(id: string, days: number): Promise<void> {
  if (![7, 14, 30].includes(days)) return
  await db()`
    UPDATE businesses SET status = 'trial',
      trial_ends_on = GREATEST(COALESCE(trial_ends_on, current_date), current_date) + ${days}::int
    WHERE id = ${id} AND status IN ('trial', 'paused')
  `
}

// Who brought a client in. Fixed once they have paid, because the commission
// already earned was worked out for that person.
export async function setContractorFor(id: string, contractorId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const target = contractorId === 'none' ? null : /^[0-9a-f-]{36}$/.test(contractorId) ? contractorId : undefined
  if (target === undefined) return { ok: false, error: 'Pick a contractor.' }
  const rows = await db()`
    UPDATE businesses SET contractor_id = ${target}
    WHERE id = ${id} AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.business_id = ${id})
    RETURNING id
  `
  return rows.length ? { ok: true } : { ok: false, error: 'This client has already paid, so who brought them in is fixed.' }
}

export async function businessForCounter(slug: string): Promise<{ id: string; slug: string; name: string } | null> {
  const rows = await db()`SELECT id, slug, name FROM businesses WHERE slug = ${slug} AND status IN ('active', 'trial')`
  return (rows[0] as unknown as { id: string; slug: string; name: string }) ?? null
}

export async function ownerSummary(businessId: string) {
  const [r] = await db()`
    SELECT b.name, b.slug, b.status, b.trial_ends_on,
      (SELECT count(*) FROM customers c WHERE c.business_id = b.id)::int AS customers,
      (SELECT count(*) FROM customers c WHERE c.business_id = b.id AND c.joined_at > now() - interval '30 days')::int AS joined_30d,
      (SELECT count(*) FROM card_events e WHERE e.business_id = b.id AND e.kind = 'stamp'
         AND e.created_at > now() - interval '30 days'
         AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id))::int AS visits_30d,
      (SELECT count(*) FROM card_events e WHERE e.business_id = b.id AND e.kind = 'redeem'
         AND e.created_at > now() - interval '30 days'
         AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id))::int AS rewards_30d
    FROM businesses b WHERE b.id = ${businessId}
  `
  return r as unknown as { name: string; slug: string; status: string; trial_ends_on: Date | null; customers: number; joined_30d: number; visits_30d: number; rewards_30d: number }
}

// What you see about a client from the operator console: how they are using
// the card, not their customers' details.
export async function businessActivity(id: string) {
  const [r] = await db()`
    SELECT
      (SELECT count(*) FROM card_events e WHERE e.business_id = ${id} AND e.kind = 'stamp' AND e.created_at > now() - interval '7 days'
         AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id))::int AS visits_7d,
      (SELECT count(*) FROM customers c WHERE c.business_id = ${id} AND c.joined_at > now() - interval '30 days')::int AS joined_30d,
      (SELECT count(*) FROM card_events e WHERE e.business_id = ${id} AND e.kind = 'redeem' AND e.created_at > now() - interval '30 days'
         AND NOT EXISTS (SELECT 1 FROM card_events v WHERE v.voids_event = e.id))::int AS rewards_30d,
      (SELECT count(*) FROM messages_sent m WHERE m.business_id = ${id} AND m.created_at > now() - interval '30 days')::int AS messages_30d,
      (SELECT count(*) FROM staff s WHERE s.business_id = ${id} AND s.active)::int AS staff,
      (SELECT max(a.last_login_at) FROM accounts a WHERE a.business_id = ${id}) AS owner_last_login,
      (SELECT max(e.created_at) FROM card_events e WHERE e.business_id = ${id} AND e.kind = 'stamp') AS last_stamp
  `
  return r as unknown as {
    visits_7d: number; joined_30d: number; rewards_30d: number; messages_30d: number; staff: number
    owner_last_login: Date | null; last_stamp: Date | null
  }
}
