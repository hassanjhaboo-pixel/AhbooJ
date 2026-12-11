// Step 4 against a real database: due back, gone quiet, card setup rules.
// Writes test rows; point DATABASE_URL at a test database.
// DATABASE_URL=postgres://... node --experimental-strip-types scripts/owner.integration.ts
import assert from 'node:assert/strict'
import { db } from '../src/lib/db.ts'
import { createBusiness } from '../src/lib/businesses.ts'
import { joinCustomer, getCard } from '../src/lib/cards.ts'
import { stamp } from '../src/lib/counter.ts'
import { customerList, listCounts } from '../src/lib/dashboard.ts'
import { cleanInstagram, getCardSetup, saveCardSetup } from '../src/lib/cardsetup.ts'

const sql = db()
const n = Date.now().toString().slice(-6)
let k = 0
const phone = () => `18687${100000 + ((Number(n) * 100 + ++k) % 900000)}`

const base = {
  kind: 'beauty', plan: 'starter', status: 'active', stampsNeeded: '4', rewardText: 'A free set', midStamp: '', midReward: '',
  headStart: '0', bgColor: '#1f3a32', fgColor: '#ffffff', labelColor: '#d8e6df', slug: '',
}
// Faint colours are the owner's choice: allowed when adding a business.
const faint = await createBusiness({ ...base, name: `Faint ${n}`, ownerName: 'X', ownerPhone: phone(), bgColor: '#f7c6d9' })
assert.equal(faint.ok, true)

const made = await createBusiness({ ...base, name: `List Nails ${n}`, ownerName: 'Asha', ownerPhone: phone() })
const other = await createBusiness({ ...base, name: `List Other ${n}`, ownerName: 'Bo', ownerPhone: phone() })
assert.ok(made.ok && other.ok)
const bid = made.businessId
const [{ slug }] = await sql`SELECT slug FROM businesses WHERE id = ${bid}`
const [{ slug: otherSlug }] = await sql`SELECT slug FROM businesses WHERE id = ${other.businessId}`

// Make a customer, optionally stamp them, then move their dates back.
async function person(name: string, opts: { visitDaysAgo?: number; joinedDaysAgo: number; stamps?: number; business?: string; consent?: boolean }) {
  const j = await joinCustomer({ slug: opts.business ?? slug, name, phone: phone(), consent: opts.consent ?? true })
  assert.ok(j.ok, JSON.stringify(j))
  const c = (await getCard(j.token))!
  const bizId = opts.business === otherSlug ? other.ok && other.businessId : bid
  for (let i = 0; i < (opts.stamps ?? (opts.visitDaysAgo !== undefined ? 1 : 0)); i++) {
    await sql`UPDATE card_events SET created_at = created_at - interval '15 seconds' WHERE customer_id = ${c.customer.id}`
    await stamp(bizId as string, c.customer.id, 'T')
  }
  await sql`
    UPDATE customers SET joined_at = now() - make_interval(days => ${opts.joinedDaysAgo}),
      last_visit_at = ${opts.visitDaysAgo === undefined ? null : sql`now() - make_interval(days => ${opts.visitDaysAgo})`}
    WHERE id = ${c.customer.id}
  `
  return c.customer.id
}
await person('Recent Rae', { visitDaysAgo: 5, joinedDaysAgo: 40 })
await person('Due Bree', { visitDaysAgo: 25, joinedDaysAgo: 90 })
await person('Due Cass', { visitDaysAgo: 59, joinedDaysAgo: 120, stamps: 4 })   // reward waiting
await person('Due Eve', { joinedDaysAgo: 30, consent: false })                   // joined, never came
await person('Quiet Dana', { visitDaysAgo: 61, joinedDaysAgo: 200 })
await person('Quiet Fay', { joinedDaysAgo: 100 })
await person('Other Shop Gia', { visitDaysAgo: 25, joinedDaysAgo: 90, business: otherSlug })

// Defaults: due back after 21 days, gone quiet after 60.
const names = (rows: { name: string }[]) => rows.map((r) => r.name)
const due = await customerList(bid, 'due')
assert.deepEqual(names(due), ['Due Cass', 'Due Eve', 'Due Bree'], 'due back: longest wait first')
assert.deepEqual(names(await customerList(bid, 'quiet')), ['Quiet Dana', 'Quiet Fay'], 'gone quiet: most recent first')
assert.equal((await customerList(bid, 'all')).length, 6, 'another shop’s customer never shows')
assert.deepEqual(await listCounts(bid), { all: 6, due: 3, quiet: 2, rebook_days: 21, lapsed_days: 60 })
assert.equal(due[0].reward_ready, true)
assert.equal(due[1].visited, false)
assert.equal(due[1].consent, false)
assert.deepEqual(names(await customerList(bid, 'due', { limit: 2 })), ['Due Cass', 'Due Eve'])
assert.deepEqual(names(await customerList(bid, 'all', { q: 'quiet' })), ['Quiet Dana', 'Quiet Fay'])
assert.deepEqual(names(await customerList(bid, 'all', { q: '%' })), [], 'wildcards are typed literally')

// ---------- Card setup ----------
const setup = (await getCardSetup(bid))!
const form = {
  bg_color: '#1f3a32', fg_color: '#ffffff', label_color: '#d8e6df', stamps_needed: '6', reward_text: 'A free gel set',
  mid_stamp: '3', mid_reward: '25% off art', head_start: '1', referral_bonus: '1', surprise_every: '',
  silver_perk: 'Free art', gold_perk: '', legacy_perk: '', rebook_days: '30', lapsed_days: '90', signer: 'Asha',
  logo_url: '', booking_url: 'https://book.example.com/glow', instagram: 'https://www.instagram.com/glow.nails/?hl=en',
  whatsapp: '868 555 1234', address: ' 12  Main Road ', hours: '',
}
const bad = async (patch: Record<string, string>, pattern: RegExp) => {
  const r = await saveCardSetup(bid, { ...form, ...patch })
  assert.equal(r.ok, false, JSON.stringify(patch))
  assert.match((r as { error: string }).error, pattern)
}
await bad({ fg_color: 'pink' }, /Pick the three card colours/)
await bad({ lapsed_days: '30' }, /more days than due back/)
await bad({ mid_stamp: '6' }, /lower than stamps needed/)
await bad({ mid_reward: '' }, /fill in both/)
await bad({ booking_url: 'javascript:alert(1)' }, /https/)
await bad({ logo_url: 'http://x.com/a.png' }, /https/)
await bad({ instagram: 'not a handle!' }, /Instagram/)
await bad({ whatsapp: '12' }, /WhatsApp/)
await bad({ surprise_every: '1' }, /surprise/)
assert.deepEqual(await getCardSetup(bid), setup, 'a refused save changes nothing')

const faintSave = await saveCardSetup(bid, { ...form, fg_color: '#3a5a50' })
assert.ok(faintSave.ok, 'faint colours save')
assert.match((faintSave as { warning?: string }).warning ?? '', /too faint.*may struggle/)
assert.ok((await saveCardSetup(bid, form)).ok)
const saved = (await getCardSetup(bid))!
assert.equal(saved.business.instagram, 'glow.nails')
assert.equal(saved.business.whatsapp, '18685551234')
assert.equal(saved.business.address, '12 Main Road')
assert.equal(saved.business.hours, null)
assert.equal(saved.program.stamps_needed, 6)
assert.equal(saved.program.surprise_every, null)
assert.equal(saved.program.levels_on, false, 'owner save keeps levels as they were')
assert.ok((await saveCardSetup(bid, form, { levelsOn: true })).ok)
assert.equal((await getCardSetup(bid))!.program.levels_on, true, 'operator can switch levels on')
assert.equal(cleanInstagram('@glow_nails'), 'glow_nails')

// New timings move people between lists: Bree (25 days) is no longer due at 30,
// and Dana (61 days) is due back again instead of gone quiet.
assert.deepEqual(names(await customerList(bid, 'due')), ['Quiet Dana', 'Due Cass', 'Due Eve'])
assert.deepEqual(names(await customerList(bid, 'quiet')), ['Quiet Fay'], 'gone quiet now starts at 90 days')
// Cass had 4 of 4; with 6 needed her reward is no longer ready, but her stamps stay.
const cass = (await customerList(bid, 'due'))[1]
assert.equal(cass.stamps, 4)
assert.equal(cass.reward_ready, false)
// The other shop was not touched.
assert.equal((await getCardSetup(other.businessId))!.program.rebook_days, 21)

console.log('step 4: due back, gone quiet, order, counts, search, isolation, card setup checks, contrast, links, timings: all OK')
await sql.end()
