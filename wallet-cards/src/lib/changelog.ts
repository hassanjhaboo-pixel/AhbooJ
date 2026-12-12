// Change logs for the operator console.
//
// A client's setup is read into one flat list of label/value pairs (a
// snapshot). After every save, the new snapshot is compared with the last one
// kept, and each difference becomes a row in change_log with who did it.
// Before a save, the same check runs once as "outside the app", so a change
// made straight in the database or by a script is never credited to the next
// person who saves. The operator console also runs that check when it opens.
//
// Server code only, no Next.js imports. Logging never breaks a save: every
// failure here is caught and printed, and the save goes on.
import { randomUUID } from 'node:crypto'
import { db } from './db.ts'
import { todayTT } from './perks.ts'

type Sql = ReturnType<typeof db>
export type Actor = { role: 'operator' | 'owner' | 'counter' | 'outside' | 'system'; name?: string | null }
export const OUTSIDE: Actor = { role: 'outside', name: null }

export type Item = { area: string; label: string; value: string }
export type Snapshot = Record<string, Item>

export const ACTOR_LABEL: Record<Actor['role'], string> = {
  operator: 'You',
  owner: 'Owner',
  counter: 'Counter screen',
  outside: 'Outside the app',
  system: 'System',
}

const NOT_SET = 'Not set'
const str = (v: unknown) => (v === null || v === undefined || v === '' ? NOT_SET : String(v))
const onOff = (v: unknown) => (v ? 'On' : 'Off')
const num = (v: unknown, zero = 'Off') => (v === null || v === undefined || Number(v) === 0 ? zero : String(v))
const iso = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : d ? String(d).slice(0, 10) : '')
const tt = (n: unknown) => (n === null || n === undefined ? 'No price' : `TT$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`)
const wording = (v: unknown) => (v ? String(v) : 'Standard wording')

const PLAN_NAME: Record<string, string> = { starter: 'Starter', plus: 'Plus', pro: 'Pro', founding: 'Founding' }
const STATUS_NAME: Record<string, string> = { trial: 'Free trial', active: 'Paying', paused: 'Paused', cancelled: 'Cancelled' }
const OFFER_STATUS: Record<string, string> = { suggested: 'Waiting for the owner', live: 'Live', declined: 'Declined', stopped: 'Stopped' }

// Everything about a client that someone can switch on, off or change.
// Keys are stable names; labels are what the console shows.
export async function snapshot(businessId: string, sql: Sql = db()): Promise<Snapshot | null> {
  const [b] = await sql`
    SELECT b.*, p.*, k.name AS contractor_name,
      (SELECT to_char(max(covers_to), 'YYYY-MM-DD') FROM payments x WHERE x.business_id = b.id) AS paid_until,
      (SELECT count(*) FROM business_photos x WHERE x.business_id = b.id)::int AS photo_count,
      (SELECT count(*) FROM counter_devices x WHERE x.business_id = b.id)::int AS device_count,
      (SELECT count(*) FROM brand_assets x WHERE x.business_id = b.id)::int AS asset_count,
      (SELECT string_agg(label, ', ' ORDER BY label) FROM staff x WHERE x.business_id = b.id AND x.active) AS staff_names,
      (SELECT string_agg((ARRAY['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])[x.weekday + 1] || ' ' || to_char(x.opens, 'HH24:MI')
                         || ' to ' || to_char(x.closes, 'HH24:MI'), ', ' ORDER BY x.weekday)
         FROM business_hours x WHERE x.business_id = b.id) AS opening_hours,
      (a.password_hash IS NOT NULL) AS owner_ready
    FROM businesses b
    LEFT JOIN programs p ON p.business_id = b.id
    LEFT JOIN contractors k ON k.id = b.contractor_id
    LEFT JOIN accounts a ON a.business_id = b.id AND a.role = 'owner'
    WHERE b.id = ${businessId}`
  if (!b) return null
  const [services, offers, profile] = await Promise.all([
    sql`SELECT id, name, minutes, price, price_from, active FROM services WHERE business_id = ${businessId} ORDER BY position, name`,
    sql`SELECT id, title, status, treat, bonus_stamps, to_char(starts_on, 'YYYY-MM-DD') AS starts_on, to_char(ends_on, 'YYYY-MM-DD') AS ends_on
        FROM offers WHERE business_id = ${businessId} AND status <> 'declined' ORDER BY created_at DESC LIMIT 40`,
    sql`SELECT audience, voice, fonts, goals, notes FROM client_profiles WHERE business_id = ${businessId}`,
  ])

  const s: Snapshot = {}
  const put = (key: string, area: string, label: string, value: string) => { s[key] = { area, label, value } }

  // Plan and money (only the operator changes these)
  put('plan.plan', 'Plan', 'Plan', PLAN_NAME[b.plan] ?? b.plan)
  put('plan.fee', 'Plan', 'Monthly price', tt(b.monthly_fee))
  put('plan.status', 'Plan', 'Status', STATUS_NAME[b.status] ?? b.status)
  put('plan.trial_ends', 'Plan', 'Trial ends', iso(b.trial_ends_on) || NOT_SET)
  put('plan.paid_until', 'Plan', 'Paid until', b.paid_until ?? 'No payments yet')
  put('plan.contractor', 'Plan', 'Brought in by', b.contractor_name ?? 'Nobody')
  put('plan.owner_login', 'Plan', 'Owner has set a password', b.owner_ready ? 'Yes' : 'No')

  // The card
  put('biz.name', 'Card', 'Business name', str(b.name))
  put('biz.slug', 'Card', 'Link name', str(b.slug))
  put('biz.kind', 'Card', 'Kind of business', str(b.kind))
  put('card.logo', 'Card', 'Logo', b.logo_version ? `Uploaded (version ${b.logo_version})` : b.logo_url ? 'Linked from the web' : 'None')
  put('card.colours', 'Card', 'Card colours', `${b.bg_color} background, ${b.fg_color} text, ${b.label_color} labels`)
  put('card.stamps', 'Card', 'Stamps for the reward', str(b.stamps_needed))
  put('card.reward', 'Card', 'Reward', str(b.reward_text))
  put('card.mid', 'Card', 'Halfway reward', b.mid_stamp ? `${b.mid_reward} at stamp ${b.mid_stamp}` : 'Off')
  put('card.head_start', 'Card', 'Free stamps on joining', num(b.head_start))
  put('card.referral', 'Card', 'Friend referral bonus', num(b.referral_bonus))
  put('card.surprise', 'Card', 'Surprise stamp', b.surprise_every ? `Every ${b.surprise_every} visits` : 'Off')
  put('card.levels', 'Card', 'Levels (Silver, Gold, Legacy)', onOff(b.levels_on))
  put('card.level_perks', 'Card', 'Level perks', [b.silver_perk, b.gold_perk, b.legacy_perk].map((v, i) => `${['Silver', 'Gold', 'Legacy'][i]}: ${v || 'none'}`).join('; '))
  put('card.timing', 'Card', 'Due back and gone quiet', `Due back after ${b.rebook_days} days, gone quiet after ${b.lapsed_days}`)
  put('back.whatsapp', 'Card', 'WhatsApp on the card', str(b.whatsapp))
  put('back.booking_url', 'Card', 'Booking link on the card', str(b.booking_url))
  put('back.instagram', 'Card', 'Instagram', str(b.instagram))
  put('back.address', 'Card', 'Address', str(b.address))
  put('back.hours', 'Card', 'Hours on the card', str(b.hours))

  // Extra perks
  put('perk.birthday', 'Perks', 'Birthday treat', str(b.birthday_treat === null ? 'Off' : b.birthday_treat))
  put('perk.streak', 'Perks', 'Streak bonus', b.streak_days ? `Back within ${b.streak_days} days` : 'Off')
  put('perk.comeback', 'Perks', 'Welcome back bonus', b.comeback_bonus ? `${b.comeback_bonus} extra` : 'Off')
  put('perk.second', 'Perks', 'Second visit bonus', b.second_bonus ? `${b.second_bonus} extra` : 'Off')
  put('perk.partner', 'Perks', 'Partner perk', b.partner_perk ?? 'Off')
  put('perk.packages', 'Perks', 'Packages', onOff(b.packages_on))
  put('perk.credit', 'Perks', 'Prepaid credit', onOff(b.credit_on))

  // Message wording
  put('msg.signer', 'Messages', 'Messages signed by', str(b.signer))
  for (const [k, label] of [
    ['msg_aftercare', 'Aftercare message'], ['msg_followup', 'Follow-up message'], ['msg_rebook', 'Rebook message'],
    ['msg_winback', 'Win-back message'], ['msg_birthday', 'Birthday message'], ['msg_anniversary', 'Anniversary message'],
    ['msg_second', 'Second visit message'],
  ] as const) put(`msg.${k.slice(4)}`, 'Messages', label, wording(b[k]))

  // Counter
  put('counter.staff', 'Counter', 'Staff with a PIN', b.staff_names ?? 'None')
  put('counter.devices', 'Counter', 'Paired counter screens', String(b.device_count))

  // Business page
  put('page.on', 'Page', 'Business page', onOff(b.page_on))
  put('page.tagline', 'Page', 'One-liner', str(b.tagline))
  put('page.about', 'Page', 'About', str(b.about))
  put('page.specialties', 'Page', 'Known for', str(b.specialties))
  put('page.why_us', 'Page', 'Why clients choose them', str(b.why_us))
  put('page.directions', 'Page', 'Directions', str(b.directions))
  put('page.tiktok', 'Page', 'TikTok', str(b.tiktok))
  put('page.facebook', 'Page', 'Facebook', str(b.facebook))
  put('page.review_url', 'Page', 'Google review link', str(b.review_url))
  put('page.hours', 'Page', 'Opening hours', b.opening_hours ?? 'None')
  put('page.photos', 'Page', 'Page photos', String(b.photo_count))
  for (const v of services) {
    const price = v.price === null ? 'no price' : `${v.price_from ? 'from ' : ''}${tt(v.price)}`
    put(`service.${v.id}`, 'Services', `Service: ${v.name}`, `${v.name}, ${price}, ${v.minutes} min${v.active ? '' : ', hidden'}`)
  }

  // Booking
  put('booking.on', 'Booking', 'Online booking', onOff(b.booking_on))
  put('booking.auto', 'Booking', 'Confirm straight away', onOff(b.booking_auto))
  put('booking.rules', 'Booking', 'Booking rules',
    `${b.booking_capacity} at a time, ${b.booking_step} minute slots, ${b.booking_lead_hours} hours notice, up to ${b.booking_days} days ahead`)
  put('booking.deposit', 'Booking', 'Deposit note', str(b.deposit_note))
  put('booking.payment_url', 'Booking', 'Payment link', str(b.payment_url))

  // Offers
  for (const o of offers) {
    const what = [o.treat, o.bonus_stamps ? `+${o.bonus_stamps} stamp${o.bonus_stamps === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')
    put(`offer.${o.id}`, 'Offers', `Offer: ${o.title}`, `${OFFER_STATUS[o.status] ?? o.status}, ${o.starts_on} to ${o.ends_on}${what ? `, ${what}` : ''}`)
  }

  // The operator's private client profile
  const pr = profile[0] ?? {}
  for (const [k, label] of [['audience', 'Their clients'], ['voice', 'How they talk'], ['fonts', 'Fonts'], ['goals', 'Goals'], ['notes', 'Notes']] as const) {
    put(`profile.${k}`, 'Profile', `Profile: ${label}`, str(pr[k]))
  }
  put('profile.assets', 'Profile', 'Brand kit pictures', String(b.asset_count))

  return s
}

export type Diff = { key: string; area: string; label: string; before: string | null; after: string | null }

export function diffSnapshots(before: Snapshot, after: Snapshot): Diff[] {
  const out: Diff[] = []
  for (const [key, a] of Object.entries(after)) {
    const b = before[key]
    if (!b) out.push({ key, area: a.area, label: a.label, before: null, after: a.value })
    else if (b.value !== a.value) out.push({ key, area: a.area, label: a.label, before: b.value, after: a.value })
  }
  for (const [key, b] of Object.entries(before)) {
    if (!after[key]) out.push({ key, area: b.area, label: b.label, before: b.value, after: null })
  }
  return out
}

const cut = (v: string | null, n: number) => (v === null ? null : v.length > n ? v.slice(0, n - 3) + '...' : v)

// Compares the client's setup with the last one kept, logs the differences as
// done by `actor`, and keeps the new one. Returns how many rows were logged.
export async function recordChanges(businessId: string, actor: Actor): Promise<number> {
  if (!/^[0-9a-f-]{36}$/i.test(businessId)) return 0
  try {
    return await db().begin(async (tx) => {
      // One check at a time per client, so two saves never log the same change twice.
      await tx`SELECT pg_advisory_xact_lock(hashtext(${'setup:' + businessId}))`
      const now = await snapshot(businessId, tx as unknown as Sql)
      if (!now) return 0
      const [kept] = await tx`SELECT data FROM setup_snapshots WHERE business_id = ${businessId}`
      if (!kept) {
        // First time this client is seen: keep a starting point, log one line.
        await tx`INSERT INTO setup_snapshots (business_id, data) VALUES (${businessId}, ${tx.json(now as never)})`
        await tx`INSERT INTO change_log (business_id, batch, actor_role, actor_name, area, label)
                 VALUES (${businessId}, ${randomUUID()}, 'system', NULL, 'Tracking', 'Started keeping a change log for this client')`
        return 0
      }
      const diffs = diffSnapshots(kept.data as Snapshot, now)
      if (diffs.length === 0) return 0
      const batch = randomUUID()
      for (const d of diffs) {
        await tx`INSERT INTO change_log (business_id, batch, actor_role, actor_name, area, item_key, label, before, after)
                 VALUES (${businessId}, ${batch}, ${actor.role}, ${cut(actor.name ?? null, 80)}, ${d.area}, ${d.key.slice(0, 80)},
                         ${cut(d.label, 160)}, ${cut(d.before, 800)}, ${cut(d.after, 800)})`
      }
      await tx`UPDATE setup_snapshots SET data = ${tx.json(now as never)}, taken_at = now() WHERE business_id = ${businessId}`
      return diffs.length
    })
  } catch (err) {
    console.error('change log: could not record', err)
    return 0
  }
}

// Wraps a save: anything changed outside the app first is logged as such,
// then the save runs, then what it changed is logged under `actor`.
// Errors and redirects from the save pass straight through.
export async function tracked<T>(businessId: string, actor: Actor, run: () => Promise<T>): Promise<T> {
  await recordChanges(businessId, OUTSIDE)
  try {
    return await run()
  } finally {
    await recordChanges(businessId, actor)
  }
}

// A thing that happened rather than a setting that changed: a payment, a
// login link, a new contractor. businessId null means a system change.
export async function logEvent(businessId: string | null, actor: Actor, area: string, label: string, detail?: string | null): Promise<void> {
  try {
    await db()`INSERT INTO change_log (business_id, batch, actor_role, actor_name, area, label, after)
               VALUES (${businessId}, ${randomUUID()}, ${actor.role}, ${cut(actor.name ?? null, 80)}, ${area.slice(0, 40)},
                       ${cut(label, 160)}, ${cut(detail ?? null, 800)})`
  } catch (err) {
    console.error('change log: could not log event', err)
  }
}

// Looks for changes made outside the app, for every client not checked in the
// last `everySeconds`. Run when the console opens and while it is on screen.
export async function sweepOutsideChanges(everySeconds = 20, businessId?: string): Promise<void> {
  try {
    const rows = await db()`
      SELECT b.id FROM businesses b LEFT JOIN setup_snapshots s ON s.business_id = b.id
      WHERE (s.taken_at IS NULL OR s.taken_at < now() - make_interval(secs => ${everySeconds}))
        AND ${businessId ? db()`b.id = ${businessId}` : db()`true`}
      LIMIT 200`
    for (const r of rows) {
      await recordChanges(r.id, OUTSIDE)
      // Nothing changed still counts as a check.
      await db()`UPDATE setup_snapshots SET taken_at = now() WHERE business_id = ${r.id}`
    }
  } catch (err) {
    console.error('change log: sweep failed', err)
  }
}

// ---------- Reading the log ----------
export type LogRow = {
  id: string; business_id: string | null; business_name: string | null; batch: string
  actor_role: Actor['role']; actor_name: string | null; area: string; item_key: string | null
  label: string; before: string | null; after: string | null; created_at: Date
}
export type LogGroup = { batch: string; business_id: string | null; business_name: string | null; actor_role: Actor['role']; actor_name: string | null; created_at: Date; rows: LogRow[] }

export async function readLog(opts: { businessId?: string | null; system?: boolean; limit?: number; area?: string } = {}): Promise<LogGroup[]> {
  const limit = Math.min(Math.max(opts.limit ?? 200, 1), 1000)
  const where = opts.system
    ? db()`l.business_id IS NULL`
    : opts.businessId ? db()`l.business_id = ${opts.businessId}` : db()`l.business_id IS NOT NULL`
  const rows = (await db()`
    SELECT l.id::text, l.business_id, b.name AS business_name, l.batch, l.actor_role, l.actor_name, l.area, l.item_key,
           l.label, l.before, l.after, l.created_at
    FROM change_log l LEFT JOIN businesses b ON b.id = l.business_id
    WHERE ${where} AND ${opts.area ? db()`l.area = ${opts.area}` : db()`true`}
    ORDER BY l.created_at DESC, l.id DESC LIMIT ${limit}`) as unknown as LogRow[]
  const groups: LogGroup[] = []
  for (const r of rows) {
    const last = groups[groups.length - 1]
    if (last && last.batch === r.batch) last.rows.push(r)
    else groups.push({ batch: r.batch, business_id: r.business_id, business_name: r.business_name, actor_role: r.actor_role, actor_name: r.actor_name, created_at: r.created_at, rows: [r] })
  }
  return groups
}

// Changes since the page loaded? The newest log id, for the live refresh.
export async function logVersion(businessId?: string | null): Promise<string> {
  const [r] = await db()`SELECT coalesce(max(id), 0)::text AS v FROM change_log
                         WHERE ${businessId ? db()`business_id = ${businessId}` : db()`true`}`
  return r.v
}

// ---------- What a client uses, out of what their plan gives them ----------
export type Feature = {
  key: string; label: string; plan: 'starter' | 'plus' | 'pro'; on: boolean; detail: string; keys: string[]
}
export type Coverage = {
  features: (Feature & { included: boolean; since: Date | null; by: string | null })[]
  used: number; total: number; percent: number; trackingSince: Date | null
}

const PLAN_RANK: Record<string, number> = { starter: 0, founding: 0, plus: 1, pro: 2 }
const NEEDS: Record<Feature['plan'], number> = { starter: 0, plus: 1, pro: 2 }

export async function coverage(businessId: string): Promise<Coverage | null> {
  const snap = await snapshot(businessId)
  if (!snap) return null
  const t = todayTT()
  const v = (k: string) => snap[k]?.value ?? NOT_SET
  const set = (k: string) => ![NOT_SET, 'Off', 'None', '0', 'No'].includes(v(k))
  const offerKeys = Object.keys(snap).filter((k) => k.startsWith('offer.'))
  const runningOffers = offerKeys.filter((k) => {
    const m = /^Live, (\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})/.exec(v(k))
    return m && m[2] >= t.iso
  })
  const serviceKeys = Object.keys(snap).filter((k) => k.startsWith('service.') && !v(k).endsWith(', hidden'))
  const msgKeys = Object.keys(snap).filter((k) => k.startsWith('msg.') && k !== 'msg.signer')
  const customMsgs = msgKeys.filter((k) => v(k) !== 'Standard wording')

  const f = (key: string, label: string, plan: Feature['plan'], on: boolean, detail: string, keys = [key]): Feature => ({ key, label, plan, on, detail, keys })
  const list: Feature[] = [
    f('plan.owner_login', 'Owner can log in', 'starter', v('plan.owner_login') === 'Yes', v('plan.owner_login') === 'Yes' ? 'Password set' : 'Has not used their login link'),
    f('card.logo', 'Logo on the card', 'starter', v('card.logo') !== 'None', v('card.logo')),
    f('counter.staff', 'Staff PINs for the counter', 'starter', set('counter.staff'), v('counter.staff')),
    f('counter.devices', 'A paired counter screen', 'starter', set('counter.devices'), `${v('counter.devices')} paired`),
    f('card.mid', 'Halfway reward', 'starter', set('card.mid'), v('card.mid')),
    f('card.head_start', 'Free stamps on joining', 'starter', set('card.head_start'), v('card.head_start')),
    f('card.referral', 'Friend referral bonus', 'starter', set('card.referral'), v('card.referral')),
    f('card.surprise', 'Surprise stamp', 'starter', set('card.surprise'), v('card.surprise')),
    f('back.whatsapp', 'WhatsApp on the card', 'starter', set('back.whatsapp'), v('back.whatsapp')),
    f('page.review_url', 'Google review link', 'starter', set('page.review_url'), set('page.review_url') ? 'Thank-you messages ask for a review' : NOT_SET),
    f('msg.custom', 'Own message wording', 'starter', customMsgs.length > 0, `${customMsgs.length} of ${msgKeys.length} messages reworded`, msgKeys),
    f('perk.birthday', 'Birthday treat', 'starter', set('perk.birthday'), v('perk.birthday')),
    f('perk.streak', 'Streak bonus', 'starter', set('perk.streak'), v('perk.streak')),
    f('perk.comeback', 'Welcome back bonus', 'starter', set('perk.comeback'), v('perk.comeback')),
    f('perk.second', 'Second visit bonus', 'starter', set('perk.second'), v('perk.second')),
    f('perk.partner', 'Partner perk', 'starter', set('perk.partner'), v('perk.partner')),
    f('perk.packages', 'Packages', 'starter', v('perk.packages') === 'On', v('perk.packages')),
    f('perk.credit', 'Prepaid credit', 'starter', v('perk.credit') === 'On', v('perk.credit')),
    f('offers', 'An offer running or coming up', 'starter', runningOffers.length > 0,
      runningOffers.length ? runningOffers.map((k) => snap[k].label.replace(/^Offer: /, '')).join(', ') : 'None', offerKeys.length ? offerKeys : ['offers']),
    f('card.levels', 'Levels (Silver, Gold, Legacy)', 'plus', v('card.levels') === 'On', v('card.levels')),
    f('page.on', 'Business page', 'plus', v('page.on') === 'On', v('page.on')),
    f('page.about', 'Page text (one-liner and about)', 'plus', set('page.about') || set('page.tagline'), set('page.about') ? 'Written' : NOT_SET, ['page.about', 'page.tagline']),
    f('services', 'Services and prices', 'plus', serviceKeys.length > 0, `${serviceKeys.length} listed`, Object.keys(snap).filter((k) => k.startsWith('service.')).concat('services')),
    f('page.hours', 'Opening hours', 'plus', set('page.hours'), v('page.hours')),
    f('page.photos', 'Page photos', 'plus', set('page.photos'), `${v('page.photos')} photos`),
    f('booking.on', 'Online booking', 'pro', v('booking.on') === 'On', v('booking.on')),
    f('booking.payment', 'Deposit note or payment link', 'pro', set('booking.deposit') || set('booking.payment_url'),
      set('booking.payment_url') ? 'Payment link set' : set('booking.deposit') ? 'Deposit note only' : NOT_SET, ['booking.deposit', 'booking.payment_url']),
  ]

  const [snapRow] = await db()`SELECT tracking_since FROM setup_snapshots WHERE business_id = ${businessId}`
  const allKeys = [...new Set(list.flatMap((x) => x.keys))]
  const lastRows = await db()`
    SELECT DISTINCT ON (item_key) item_key, created_at, actor_role, actor_name
    FROM change_log WHERE business_id = ${businessId} AND item_key = ANY(${allKeys})
    ORDER BY item_key, created_at DESC`
  const last = new Map(lastRows.map((r) => [r.item_key as string, r]))
  const [b] = await db()`SELECT plan FROM businesses WHERE id = ${businessId}`
  const rank = PLAN_RANK[b.plan] ?? 0

  const features = list.map((x) => {
    let since: Date | null = null
    let by: string | null = null
    for (const k of x.keys) {
      const r = last.get(k)
      if (r && (!since || r.created_at > since)) {
        since = r.created_at
        by = r.actor_role === 'owner' || r.actor_role === 'operator' ? `${ACTOR_LABEL[r.actor_role as Actor['role']]}${r.actor_name && r.actor_role === 'owner' ? ` (${r.actor_name})` : ''}` : ACTOR_LABEL[r.actor_role as Actor['role']]
      }
    }
    return { ...x, included: NEEDS[x.plan] <= rank, since, by }
  })
  const inPlan = features.filter((x) => x.included)
  const used = inPlan.filter((x) => x.on).length
  return {
    features, used, total: inPlan.length,
    percent: inPlan.length ? Math.round((used / inPlan.length) * 100) : 0,
    trackingSince: snapRow?.tracking_since ?? null,
  }
}

// ---------- Versions of the app ----------
export type Version = { sha: string; message: string | null; built_at: Date | null; first_seen_at: Date }

export function currentBuild(): { sha: string | null; message: string | null; builtAt: string | null } {
  const sha = (process.env.BUILD_SHA || process.env.VERCEL_GIT_COMMIT_SHA || '').trim()
  return {
    sha: /^[0-9a-f]{7,40}$/.test(sha) ? sha : null,
    message: (process.env.BUILD_MESSAGE || process.env.VERCEL_GIT_COMMIT_MESSAGE || '').trim() || null,
    builtAt: process.env.BUILT_AT || null,
  }
}

// Notes the version that is live now, once. Cheap enough to run on each console visit.
export async function noteCurrentVersion(): Promise<void> {
  const v = currentBuild()
  if (!v.sha) return
  try {
    await db()`INSERT INTO system_versions (sha, message, built_at)
               VALUES (${v.sha}, ${v.message ? v.message.slice(0, 2000) : null}, ${v.builtAt && !Number.isNaN(Date.parse(v.builtAt)) ? new Date(v.builtAt) : null})
               ON CONFLICT (sha) DO NOTHING`
  } catch (err) {
    console.error('change log: could not note version', err)
  }
}

export async function listVersions(limit = 100): Promise<Version[]> {
  return (await db()`SELECT sha, message, built_at, first_seen_at FROM system_versions ORDER BY coalesce(built_at, first_seen_at) DESC LIMIT ${limit}`) as unknown as Version[]
}

export const planName = (plan: string) => PLAN_NAME[plan] ?? plan
