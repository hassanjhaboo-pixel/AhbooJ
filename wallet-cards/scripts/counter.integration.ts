// Step 3 against a real database: logins, lockouts, PINs and the counter.
// Not part of `npm test`. Writes test rows; point DATABASE_URL at a test database.
// DATABASE_URL=postgres://... node --experimental-strip-types scripts/counter.integration.ts
import assert from 'node:assert/strict'
import { db } from '../src/lib/db.ts'
import { underLimit } from '../src/lib/limits.ts'
import { createBusiness } from '../src/lib/businesses.ts'
import {
  accountForToken, addStaff, createInvite, createOperator, endSession, inviteInfo, logIn, redeemInvite,
  removeStaff, staffForToken, staffLogIn,
} from '../src/lib/accounts.ts'
import { joinCustomer, getCard } from '../src/lib/cards.ts'
import { findByScanCode, lastUndoable, redeem, saveNotes, search, stamp, undo, useHalfway } from '../src/lib/counter.ts'

const sql = db()
// Real stamps are seconds apart; move a card's stamps back so the next tap is not a double tap.
const later = (id: string) => sql`UPDATE card_events SET created_at = created_at - interval '15 seconds' WHERE customer_id = ${id}`
const n = Date.now().toString().slice(-6)
const phone = (k: number) => `18687${100000 + ((Number(n) * 10 + k) % 900000)}`

// ---------- Operator: only one, ever ----------
const hadOperator = (await sql`SELECT 1 FROM accounts WHERE role = 'operator'`).length > 0
const op = await createOperator('Test Operator', phone(1), 'operator-pass-1')
if (hadOperator) assert.equal(op.ok, false, 'second operator refused')
else {
  assert.ok(op.ok)
  assert.equal((await createOperator('Another', phone(2), 'operator-pass-2')).ok, false, 'second operator refused')
}

// ---------- A business and its owner ----------
const base = {
  kind: 'beauty', plan: 'plus', status: 'trial', stampsNeeded: '4', rewardText: 'A free set', midStamp: '2',
  midReward: '25% off art', headStart: '0', bgColor: '#112233', fgColor: '#ffffff', labelColor: '#cccccc',
}
const made = await createBusiness({ ...base, name: `Test Nails ${n}`, slug: '', ownerName: 'Asha Owner', ownerPhone: phone(3) })
assert.ok(made.ok, JSON.stringify(made))
const dupSlug = await createBusiness({ ...base, name: `Test Nails ${n}`, slug: '', ownerName: 'X', ownerPhone: phone(4) })
assert.equal(dupSlug.ok, false, 'same link name refused')
const dupPhone = await createBusiness({ ...base, name: `Other ${n}`, slug: '', ownerName: 'X', ownerPhone: phone(3) })
assert.equal(dupPhone.ok, false, 'same owner number refused')
const other = await createBusiness({ ...base, name: `Other Shop ${n}`, slug: '', ownerName: 'Bo', ownerPhone: phone(5) })
assert.ok(other.ok)
const bid = made.businessId
const [{ slug }] = await sql`SELECT slug FROM businesses WHERE id = ${bid}`

// No password yet: cannot log in.
assert.equal((await logIn(phone(3), 'whatever-1')).ok, false)

// Invite: works once, and only the newest link works.
const oldInvite = await createInvite(made.ownerId)
const invite = await createInvite(made.ownerId)
assert.equal(await inviteInfo(oldInvite), null, 'older link cancelled')
assert.equal((await inviteInfo(invite))?.name, 'Asha Owner')
assert.equal((await redeemInvite(invite, 'short')).ok, false, 'short password refused')
const set = await redeemInvite(invite, 'owner-pass-1')
assert.ok(set.ok)
assert.equal((await redeemInvite(invite, 'owner-pass-2')).ok, false, 'link works once')
assert.equal((await accountForToken(set.token))?.business_id, bid)

// Log in, log out.
const login = await logIn('868 ' + phone(3).slice(4), 'owner-pass-1')
assert.ok(login.ok, 'logs in with a local-format number')
await endSession(login.token)
assert.equal(await accountForToken(login.token), null, 'logged out')

// Five wrong passwords lock the number, even for the right password.
for (let i = 0; i < 5; i++) assert.equal((await logIn(phone(3), 'wrong-pass')).ok, false)
const locked = await logIn(phone(3), 'owner-pass-1')
assert.equal(locked.ok, false)
assert.match((locked as { error: string }).error, /Too many/)
await sql`DELETE FROM login_throttle WHERE key LIKE ${'login:' + phone(3) + '%'}`

// Four wrong tries, then a quiet spell: the count starts again instead of locking on the next slip.
for (let i = 0; i < 4; i++) await logIn(phone(3), 'wrong-pass')
await sql`UPDATE login_throttle SET updated_at = now() - interval '20 minutes' WHERE key LIKE ${'login:' + phone(3) + '%'}`
await logIn(phone(3), 'wrong-pass')
assert.ok((await logIn(phone(3), 'owner-pass-1')).ok, 'old wrong tries do not lock you out')

// A password reset logs out every device.
const s2 = await logIn(phone(3), 'owner-pass-1')
assert.ok(s2.ok)
assert.ok((await redeemInvite(await createInvite(made.ownerId), 'owner-pass-3')).ok)
assert.equal(await accountForToken(s2.token), null, 'old sessions ended by reset')

// ---------- Staff PINs ----------
assert.equal((await addStaff(bid, 'Kay', '12')).ok, false, 'PIN too short')
assert.ok((await addStaff(bid, 'Kay', '4821')).ok)
assert.equal((await addStaff(bid, 'Dee', '4821')).ok, false, 'same PIN refused')
assert.ok((await addStaff(bid, 'Dee', '907153')).ok)
assert.equal((await staffLogIn(bid, '0000')).ok, false)
const kay = await staffLogIn(bid, '4821')
assert.ok(kay.ok)
assert.equal((await staffForToken(kay.token, bid))?.label, 'Kay')
assert.equal(await staffForToken(kay.token, other.ok ? other.businessId : ''), null, 'PIN login is for one business only')
assert.equal((await staffLogIn(other.ok ? other.businessId : '', '4821')).ok, false, 'PIN does not open another business')

// ---------- Customers at the counter ----------
const a = await joinCustomer({ slug, name: 'Ria Ramdial', phone: phone(6), consent: true })
assert.ok(a.ok)
const ria = (await getCard(a.token))!
const b = await joinCustomer({ slug, name: 'Tamika', phone: phone(7), consent: true, ref: ria.customer.referral_code })
assert.ok(b.ok)
const tam = (await getCard(b.token))!

// Find by scan code, name, last digits.
assert.equal((await findByScanCode(bid, ria.customer.scan_code.toLowerCase()))?.name, 'Ria Ramdial')
assert.equal((await search(bid, 'ramd')).length, 1)
assert.equal((await search(bid, phone(7).slice(-4))).length, 1)
const otherId = other.ok ? other.businessId : ''
assert.equal(await findByScanCode(otherId, ria.customer.scan_code), null, 'another business cannot find her')
assert.equal((await stamp(otherId, ria.customer.id, 'X')).ok, false, 'another business cannot stamp her')

// Tamika's first visit pays the referral bonus to both.
const first = await stamp(bid, tam.customer.id, 'Kay', '250')
assert.ok(first.ok)
assert.match((first as { message: string }).message, /friend bonus/)
assert.equal((await findByScanCode(bid, tam.customer.scan_code))!.state.stamps, 2)
assert.equal((await findByScanCode(bid, ria.customer.scan_code))!.state.stamps, 1)

// Undo takes back the stamp and both bonuses, and the bonus can be paid again later.
assert.ok((await undo(bid, tam.customer.id, 'Kay')).ok)
assert.equal((await findByScanCode(bid, tam.customer.scan_code))!.state.stamps, 0)
assert.equal((await findByScanCode(bid, ria.customer.scan_code))!.state.stamps, 0)
assert.equal((await findByScanCode(bid, tam.customer.scan_code))!.last_visit_at, null)
assert.equal((await undo(bid, tam.customer.id, 'Kay')).ok, false, 'nothing left to undo')
await later(tam.customer.id)
assert.ok((await stamp(bid, tam.customer.id, 'Kay')).ok)
assert.equal((await findByScanCode(bid, ria.customer.scan_code))!.state.stamps, 1, 'bonus paid again after undo')

// Halfway treat at 2, reward at 4, extra stamps carry over.
assert.equal((await useHalfway(bid, ria.customer.id, 'Kay')).ok, false, 'halfway not reached yet')
await later(ria.customer.id); await stamp(bid, ria.customer.id, 'Kay')
assert.ok((await useHalfway(bid, ria.customer.id, 'Kay')).ok)
assert.equal((await useHalfway(bid, ria.customer.id, 'Kay')).ok, false, 'halfway used once per card')
assert.equal((await redeem(bid, ria.customer.id, 'Kay')).ok, false, 'reward not ready')
await later(ria.customer.id); await stamp(bid, ria.customer.id, 'Kay')
await later(ria.customer.id); await stamp(bid, ria.customer.id, 'Kay')
await later(ria.customer.id); await stamp(bid, ria.customer.id, 'Kay')
assert.equal((await findByScanCode(bid, ria.customer.scan_code))!.state.stamps, 5)
assert.ok((await redeem(bid, ria.customer.id, 'Kay')).ok)
const after = (await findByScanCode(bid, ria.customer.scan_code))!.state
assert.deepEqual(after, { stamps: 1, cards_done: 1, visits: 4, mid_used: false }, 'one stamp carried over, new card')
assert.equal((await lastUndoable(bid, ria.customer.id))?.kind, 'redeem')

// Two taps at the same moment (double tap, or two staff on one card): one stamp only.
await later(ria.customer.id)
const both = await Promise.all([stamp(bid, ria.customer.id, 'Kay'), stamp(bid, ria.customer.id, 'Dee')])
assert.equal(both.filter((r) => r.ok).length, 1, 'exactly one of two simultaneous taps counts')
assert.match((both.find((r) => !r.ok) as { error: string }).error, /stamped a few seconds ago/)
assert.equal((await findByScanCode(bid, ria.customer.scan_code))!.state.stamps, 2)
// Ten seconds on, a second stamp is allowed.
await later(ria.customer.id)
assert.ok((await stamp(bid, ria.customer.id, 'Dee')).ok)
assert.equal((await findByScanCode(bid, ria.customer.scan_code))!.state.stamps, 3)

// Notes.
assert.ok((await saveNotes(bid, ria.customer.id, 'Short almond, nude', 'Wedding in March')).ok)
assert.equal((await findByScanCode(bid, ria.customer.scan_code))!.usual, 'Short almond, nude')
assert.equal((await saveNotes(otherId, ria.customer.id, 'x', 'y')).ok, false, 'another business cannot edit notes')

// Removing staff ends their counter login.
const dee = (await sql`SELECT id FROM staff WHERE business_id = ${bid} AND label = 'Dee'`)[0].id as string
const deeLogin = await staffLogIn(bid, '907153')
assert.ok(deeLogin.ok)
await removeStaff(bid, dee)
assert.equal(await staffForToken(deeLogin.token, bid), null)
assert.equal((await staffLogIn(bid, '907153')).ok, false)

// Nothing secret is stored in plain text.
const [acc] = await sql`SELECT password_hash FROM accounts WHERE id = ${made.ownerId}`
assert.match(acc.password_hash as string, /^s1\$/)
assert.equal((await sql`SELECT 1 FROM sessions WHERE token_hash = ${set.token}`).length, 0, 'raw token not stored')

// Join limit: 3 allowed in the window, the 4th refused, and a new window starts fresh.
const key = `test-limit:${n}`
const uses = [await underLimit(key, 3, 60), await underLimit(key, 3, 60), await underLimit(key, 3, 60), await underLimit(key, 3, 60)]
assert.deepEqual(uses, [true, true, true, false])
await sql`UPDATE login_throttle SET locked_until = now() - interval '1 minute' WHERE key = ${key}`
assert.equal(await underLimit(key, 3, 60), true, 'next hour starts fresh')
await sql`DELETE FROM login_throttle WHERE key = ${key}`

console.log('step 3: operator, invites, logins, lockout, reset, PINs, find, stamp, referral, undo, halfway, redeem, carry-over, race, notes, isolation: all OK')
await sql.end()
