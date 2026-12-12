// The change logs against a real database: a save is logged under who made
// it, a change made outside the app is logged as such and never credited to
// the next person, nothing is logged when nothing changed, one client's log
// never shows another's, and "what they use" follows the plan.
import assert from 'node:assert/strict'
import { db } from '../src/lib/db.ts'
import { createBusiness } from '../src/lib/businesses.ts'
import { saveCardSetup } from '../src/lib/cardsetup.ts'
import { addService, setExtras } from '../src/lib/site.ts'
import { addStaff } from '../src/lib/accounts.ts'
import { coverage, logEvent, logVersion, readLog, recordChanges, sweepOutsideChanges, tracked } from '../src/lib/changelog.ts'

const sql = db()
const n = Date.now().toString().slice(-6)
const phone = (k: number) => `18687${100000 + ((Number(n) * 10 + k) % 900000)}`
const base = {
  kind: 'beauty', plan: 'pro', status: 'active', stampsNeeded: '10', rewardText: 'A free set', midStamp: '', midReward: '',
  headStart: '0', bgColor: '#18191b', fgColor: '#f4f1ea', labelColor: '#c7a158', slug: '', ownerName: 'Owner', trialDays: '30',
}
const made: string[] = []
const owner = { role: 'owner' as const, name: 'Asha' }
const me = { role: 'operator' as const, name: 'Op' }
const form = (extra: Record<string, string>) => ({
  bg_color: '#18191b', fg_color: '#f4f1ea', label_color: '#c7a158', stamps_needed: '10', reward_text: 'A free set',
  head_start: '0', referral_bonus: '1', rebook_days: '21', lapsed_days: '60', signer: 'Asha', ...extra,
})
const rows = async (id: string) => (await readLog({ businessId: id, limit: 500 })).flatMap((g) => g.rows.map((r) => ({ ...r, who: g.actor_role })))

try {
  const a = await createBusiness({ ...base, name: `Log Shop ${n}`, ownerPhone: phone(1) })
  const other = await createBusiness({ ...base, name: `Log Other ${n}`, ownerPhone: phone(2) })
  assert.ok(a.ok && other.ok); made.push(a.businessId, other.businessId)
  const id = a.businessId

  // First look: a starting point and one "started" line, no changes.
  assert.equal(await recordChanges(id, me), 0)
  assert.equal((await rows(id)).length, 1)
  assert.equal((await rows(id))[0].label, 'Started keeping a change log for this client')

  // An owner save is logged under the owner, field by field.
  await tracked(id, owner, () => saveCardSetup(id, form({ birthday_treat: 'Free nail art', streak_days: '14' })))
  let r = await rows(id)
  const bday = r.find((x) => x.item_key === 'perk.birthday')
  assert.ok(bday, 'birthday change logged')
  assert.equal(bday!.who, 'owner')
  assert.equal(bday!.before, 'Off'); assert.equal(bday!.after, 'Free nail art')
  assert.ok(r.find((x) => x.item_key === 'perk.streak' && x.after === 'Back within 14 days'))
  assert.ok(r.find((x) => x.item_key === 'msg.signer' && x.after === 'Asha'))

  // Saving the same thing again logs nothing new.
  const count = r.length
  await tracked(id, owner, () => saveCardSetup(id, form({ birthday_treat: 'Free nail art', streak_days: '14' })))
  assert.equal((await rows(id)).length, count, 'no change, no rows')

  // A change made outside the app is logged as outside, not as the next saver.
  await sql`UPDATE programs SET reward_text = 'A free full set' WHERE business_id = ${id}`
  await tracked(id, me, () => addService(id, { name: 'Gel fill', minutes: '60', price: '150' }))
  r = await rows(id)
  const reward = r.find((x) => x.item_key === 'card.reward')
  assert.equal(reward?.who, 'outside', 'direct database change credited to outside')
  const svc = r.find((x) => x.item_key?.startsWith('service.'))
  assert.equal(svc?.who, 'operator'); assert.equal(svc?.before, null); assert.match(svc!.after!, /Gel fill, TT\$150, 60 min/)

  // The sweep also catches outside changes, at most once per window.
  await sql`UPDATE businesses SET instagram = 'logshop' WHERE id = ${id}`
  await sql`UPDATE setup_snapshots SET taken_at = now() - interval '1 minute' WHERE business_id = ${id}`
  await sweepOutsideChanges(20, id)
  assert.ok((await rows(id)).find((x) => x.item_key === 'back.instagram' && x.who === 'outside' && x.after === 'logshop'))

  // Errors inside a save pass through, and what did change is still logged.
  await assert.rejects(tracked(id, owner, async () => { await addStaff(id, 'Kay', '4821'); throw new Error('boom') }), /boom/)
  assert.ok((await rows(id)).find((x) => x.item_key === 'counter.staff' && x.after === 'Kay' && x.who === 'owner'))

  // Events and system changes.
  await logEvent(id, me, 'Money', 'Payment recorded', 'TT$550 for 1 month(s)')
  await logEvent(null, me, 'Contractors', `Added a contractor: Test ${n}`)
  assert.ok((await rows(id)).find((x) => x.label === 'Payment recorded' && x.after === 'TT$550 for 1 month(s)'))
  const system = (await readLog({ system: true, limit: 50 })).flatMap((g) => g.rows)
  assert.ok(system.find((x) => x.label === `Added a contractor: Test ${n}`))
  assert.ok(!system.find((x) => x.business_id), 'system log holds no client rows')

  // One client's log never shows another's.
  await recordChanges(other.businessId, me)
  await tracked(other.businessId, owner, () => saveCardSetup(other.businessId, form({ partner_perk: 'Other perk' })))
  assert.ok(!(await rows(id)).find((x) => x.business_id !== id))
  assert.ok(!(await rows(other.businessId)).find((x) => x.business_id !== other.businessId))

  // The version moves when something is logged.
  const v1 = await logVersion(id)
  await tracked(id, owner, () => saveCardSetup(id, form({ birthday_treat: 'Free nail art', streak_days: '21' })))
  assert.notEqual(await logVersion(id), v1)

  // What they use: Pro includes everything; a Starter client sees the rest as not in their plan.
  let c = (await coverage(id))!
  assert.ok(c.features.every((f) => f.included))
  const bf = c.features.find((f) => f.key === 'perk.birthday')!
  assert.equal(bf.on, true); assert.ok(bf.since, 'birthday has a since date'); assert.match(bf.by!, /Owner/)
  assert.equal(c.features.find((f) => f.key === 'services')!.on, true)
  assert.equal(c.features.find((f) => f.key === 'counter.staff')!.on, true)
  assert.equal(c.features.find((f) => f.key === 'booking.on')!.on, true, 'a new Pro client starts with booking on')
  await tracked(id, me, () => setExtras(id, true, false))
  c = (await coverage(id))!
  assert.equal(c.features.find((f) => f.key === 'booking.on')!.on, false)
  assert.ok((await rows(id)).find((x) => x.item_key === 'booking.on' && x.before === 'On' && x.after === 'Off'))
  await tracked(id, me, () => setExtras(id, true, true))
  c = (await coverage(id))!
  assert.equal(c.features.find((f) => f.key === 'booking.on')!.on, true)
  assert.equal(c.percent, Math.round((c.used / c.total) * 100))
  await tracked(id, me, async () => { await sql`UPDATE businesses SET plan = 'starter' WHERE id = ${id}` })
  c = (await coverage(id))!
  assert.equal(c.features.find((f) => f.key === 'booking.on')!.included, false)
  assert.equal(c.features.find((f) => f.key === 'perk.birthday')!.included, true)
  assert.ok((await rows(id)).find((x) => x.item_key === 'plan.plan' && x.before === 'Pro' && x.after === 'Starter' && x.who === 'operator'))

  console.log('change log: all checks passed')
} finally {
  for (const id of made) await sql`DELETE FROM businesses WHERE id = ${id}`
  await sql`DELETE FROM change_log WHERE business_id IS NULL AND label = ${`Added a contractor: Test ${n}`}`
  await sql.end()
}
