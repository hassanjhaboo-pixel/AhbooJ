// Step 5 against a real database: message log, consent, custom wording.
// Writes test rows; point DATABASE_URL at a test database.
// DATABASE_URL=postgres://... node --experimental-strip-types scripts/messages.integration.ts
import assert from 'node:assert/strict'
import { db } from '../src/lib/db.ts'
import { createBusiness } from '../src/lib/businesses.ts'
import { joinCustomer, getCard } from '../src/lib/cards.ts'
import { findByScanCode } from '../src/lib/counter.ts'
import { customerList } from '../src/lib/dashboard.ts'
import { getCardSetup, saveCardSetup } from '../src/lib/cardsetup.ts'
import { lastMessage, logMessage, setConsent } from '../src/lib/messages.ts'
import { DEFAULT_TEMPLATES, composeMessage } from '../src/lib/compose.ts'

const sql = db()
const n = Date.now().toString().slice(-6)
let k = 0
const phone = () => `18687${100000 + ((Number(n) * 100 + ++k) % 900000)}`
const base = {
  kind: 'beauty', plan: 'starter', status: 'active', stampsNeeded: '6', rewardText: 'A free gel set', midStamp: '', midReward: '',
  headStart: '1', bgColor: '#1f3a32', fgColor: '#ffffff', labelColor: '#d8e6df', slug: '',
}
const a = await createBusiness({ ...base, name: `Msg Nails ${n}`, ownerName: 'Asha', ownerPhone: phone() })
const o = await createBusiness({ ...base, name: `Msg Other ${n}`, ownerName: 'Bo', ownerPhone: phone() })
assert.ok(a.ok && o.ok)
const bid = a.businessId, otherId = o.businessId
const [{ slug }] = await sql`SELECT slug FROM businesses WHERE id = ${bid}`

const yes = await joinCustomer({ slug, name: 'Ria Ramdial', phone: phone(), consent: true })
const no = await joinCustomer({ slug, name: 'Nadia Ali', phone: phone(), consent: false })
assert.ok(yes.ok && no.ok)
const ria = (await getCard(yes.token))!.customer, nadia = (await getCard(no.token))!.customer
await sql`UPDATE customers SET last_visit_at = now() - interval '25 days' WHERE id IN (${ria.id}, ${nadia.id})`

// Only customers who said yes, only in your own business, only known kinds.
assert.equal(await logMessage(bid, ria.id, 'rebook', 'Asha'), true)
assert.equal(await logMessage(bid, nadia.id, 'rebook', 'Asha'), false, 'no consent, no log')
assert.equal(await logMessage(otherId, ria.id, 'rebook', 'Bo'), false, 'another business cannot')
assert.equal(await logMessage(bid, ria.id, 'promo', 'Asha'), false, 'unknown kind')
assert.equal(await logMessage(bid, nadia.id, 'followup', 'Kay'), false)
assert.equal(await logMessage(bid, ria.id, 'followup', 'Kay'), true, 'follow-up is a known kind in the database too')
await sql`DELETE FROM messages_sent WHERE customer_id = ${ria.id} AND kind = 'followup'`
assert.deepEqual(await lastMessage(bid, ria.id), { kind: 'rebook', sent_by: 'Asha', days: 0 })
assert.equal(await lastMessage(otherId, ria.id), null)

const rows = await customerList(bid, 'due')
const r = rows.find((x) => x.id === ria.id)!
assert.equal(r.last_msg_kind, 'rebook')
assert.equal(r.last_msg_days, 0)
assert.equal(rows.find((x) => x.id === nadia.id)!.consent, false)

// Staff switch messages off and on. The original yes date is kept.
const [{ consent_at: firstYes }] = await sql`SELECT consent_at FROM customers WHERE id = ${ria.id}`
assert.equal((await setConsent(otherId, ria.id, false)).ok, false, 'another business cannot switch it')
assert.ok((await setConsent(bid, ria.id, false)).ok)
assert.equal((await findByScanCode(bid, ria.scan_code))!.consent, false)
assert.equal(await logMessage(bid, ria.id, 'aftercare', 'Kay'), false, 'off means off')
assert.ok((await setConsent(bid, nadia.id, true)).ok)
assert.ok((await setConsent(bid, nadia.id, true)).ok)
assert.equal((await findByScanCode(bid, nadia.scan_code))!.consent, true)
assert.ok((await setConsent(bid, ria.id, true)).ok)
const [{ consent_at: againYes }] = await sql`SELECT consent_at FROM customers WHERE id = ${ria.id}`
assert.ok(againYes > firstYes, 'saying yes again records the new yes')

// Custom wording: saved, used, reset by emptying, and checked.
const setup = (await getCardSetup(bid))!
const form: Record<string, string> = {
  bg_color: '#1f3a32', fg_color: '#ffffff', label_color: '#d8e6df', stamps_needed: '6', reward_text: 'A free gel set',
  head_start: '1', referral_bonus: '1', rebook_days: '21', lapsed_days: '60', signer: 'Asha',
  msg_rebook: 'Hey {first}, your {usual} is due!\r\nBook: {booking}', msg_aftercare: DEFAULT_TEMPLATES.aftercare, msg_winback: '',
}
assert.ok((await saveCardSetup(bid, form)).ok)
let p = (await getCardSetup(bid))!.program
assert.equal(p.msg_rebook, 'Hey {first}, your {usual} is due!\nBook: {booking}')
assert.equal(p.msg_aftercare, null, 'same as standard wording is stored as standard')
assert.equal(p.msg_winback, null)
const text = composeMessage('rebook', {
  customerName: 'Ria Ramdial', usual: 'Gel fill', visited: true, days: 25, state: { stamps: 2, cards_done: 0, visits: 1, mid_used: false },
  program: p, businessName: setup.business.name, bookingUrl: null, cardUrl: 'x',
})
assert.equal(text, 'Hey Ria, your gel fill is due!', 'booking line left out without a link')

const refused = await saveCardSetup(bid, { ...form, msg_winback: 'Hi {firstname}' })
assert.equal(refused.ok, false)
assert.match((refused as { error: string }).error, /\{firstname\}, which is not a detail/)
assert.equal((await saveCardSetup(bid, { ...form, msg_rebook: 'x'.repeat(701) })).ok, false)
assert.ok((await saveCardSetup(bid, { ...form, msg_rebook: '' })).ok)
p = (await getCardSetup(bid))!.program
assert.equal(p.msg_rebook, null, 'emptying the box goes back to the standard wording')

console.log('step 5: message log, consent on and off, isolation, last message in lists, custom wording, checks: all OK')
await sql.end()
