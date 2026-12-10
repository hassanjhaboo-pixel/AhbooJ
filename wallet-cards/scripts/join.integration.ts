// Runs the join and card code against a real database. Not part of `npm test`.
// DATABASE_URL=postgres://... node --experimental-strip-types scripts/join.integration.ts
import assert from 'node:assert/strict'
import { getCard, joinCustomer } from '../src/lib/cards.ts'
import { db } from '../src/lib/db.ts'

const phone = String(5000000 + Math.floor(Math.random() * 999999))
const first = await joinCustomer({ slug: 'demo-nails', name: '  Asha   Ramdial ', phone, consent: true, birthdayMonth: '3', birthdayDay: '9' })
assert.ok(first.ok, JSON.stringify(first))

const card = await getCard(first.token)
assert.ok(card)
assert.equal(card.customer.name, 'Asha Ramdial')
assert.equal(card.state.stamps, 1, 'head start stamp')
assert.equal(card.state.visits, 0)

const again = await joinCustomer({ slug: 'demo-nails', name: 'Someone else', phone: '868' + phone, consent: true })
assert.equal(again.ok, false, 'same number must not get the card link')

const friend = await joinCustomer({
  slug: 'demo-nails', name: 'Bree', phone: String(Number(phone) + 1), consent: true, ref: card.customer.referral_code.toLowerCase(),
})
assert.ok(friend.ok)
const [row] = await db()`SELECT referred_by FROM customers WHERE token = ${friend.token}`
assert.equal(row.referred_by, card.customer.id, 'referral recorded')

assert.equal((await joinCustomer({ slug: 'no-such-place', name: 'X', phone, consent: true })).ok, false)
assert.equal(await getCard('not a token'), null)

// Ledger: a stamp, then voiding it, leaves the count where it was.
const sql = db()
const [ev] = await sql`INSERT INTO card_events (business_id, customer_id, kind, delta)
  SELECT business_id, id, 'stamp', 1 FROM customers WHERE id = ${card.customer.id} RETURNING id, business_id`
assert.equal((await getCard(first.token))!.state.stamps, 2)
await sql`INSERT INTO card_events (business_id, customer_id, kind, delta, voids_event)
  VALUES (${ev.business_id}, ${card.customer.id}, 'void', 0, ${ev.id})`
const after = (await getCard(first.token))!.state
assert.equal(after.stamps, 1)
assert.equal(after.visits, 0)

console.log('join, duplicate number, referral, bad slug, bad token and void: all OK')
await sql.end()
