// The extra perks against a real database: streak, welcome-back, second-visit
// and offer bonuses; birthday and offer treats once each; packages and credit;
// the celebration lists; and that one business can never touch another's.
import assert from 'node:assert/strict'
import { db } from '../src/lib/db.ts'
import { createBusiness } from '../src/lib/businesses.ts'
import { getCard, joinCustomer } from '../src/lib/cards.ts'
import { stamp, undo, useBirthday, useOfferTreat } from '../src/lib/counter.ts'
import { addCredit, getBalance, sellPackage, undoBalance, useCredit, useSession } from '../src/lib/balances.ts'
import { createOffer, listOffers, offerAudience, offerOpportunities, runningOffers, setOfferStatus } from '../src/lib/offers.ts'
import { customerList } from '../src/lib/dashboard.ts'
import { perkLines, setOwnBirthday } from '../src/lib/cardperks.ts'
import { logOfferMessage } from '../src/lib/messages.ts'
import { saveCardSetup, getCardSetup } from '../src/lib/cardsetup.ts'
import { addDays, todayTT } from '../src/lib/perks.ts'

const sql = db()
const n = Date.now().toString().slice(-6)
const phone = (k: number) => `18687${100000 + ((Number(n) * 10 + k) % 900000)}`
const base = {
  kind: 'beauty', plan: 'starter', status: 'active', stampsNeeded: '10', rewardText: 'A free set', midStamp: '', midReward: '',
  headStart: '0', bgColor: '#18191b', fgColor: '#f4f1ea', labelColor: '#c7a158', slug: '', ownerName: 'Owner', trialDays: '30',
}
const made: string[] = []
const t = todayTT()
const month = String(t.month).padStart(2, '0')
// Move a customer's history back in time, so gaps between visits can be tested
// without waiting, and the double-tap guard does not refuse the next stamp.
const ageBy = async (customerId: string, days: number) => {
  await sql`UPDATE customers SET last_visit_at = last_visit_at - make_interval(days => ${days}) WHERE id = ${customerId}`
  await sql`UPDATE card_events SET created_at = created_at - make_interval(days => ${days}) WHERE customer_id = ${customerId}`
}
const stamps = async (token: string) => (await getCard(token))!.state.stamps

try {
  const a = await createBusiness({ ...base, name: `Perk Shop ${n}`, ownerPhone: phone(1) })
  const other = await createBusiness({ ...base, name: `Perk Other ${n}`, ownerPhone: phone(2) })
  assert.ok(a.ok && other.ok); made.push(a.businessId, other.businessId)
  const id = a.businessId
  const setup = (await getCardSetup(id))!
  const slug = setup.business.slug

  // Card setup saves the perks, and checks them.
  const form = (extra: Record<string, string>) => ({
    bg_color: '#18191b', fg_color: '#f4f1ea', label_color: '#c7a158', stamps_needed: '10', reward_text: 'A free set',
    head_start: '0', referral_bonus: '1', rebook_days: '21', lapsed_days: '60', signer: 'Asha', ...extra,
  })
  assert.equal((await saveCardSetup(id, form({ streak_days: '70' }))).ok, false, 'streak must be shorter than gone quiet')
  assert.equal((await saveCardSetup(id, form({ comeback_bonus: '4' }))).ok, false)
  assert.ok((await saveCardSetup(id, form({
    birthday_treat: 'Free nail art', streak_days: '14', comeback_bonus: '2', second_bonus: '1', partner_perk: '10% off at Lime Cafe',
    packages_on: 'on', credit_on: 'on',
  }))).ok)
  const p = (await getCardSetup(id))!.program
  assert.equal(p.streak_days, 14); assert.equal(p.comeback_bonus, 2); assert.equal(p.packages_on, true)

  const j = await joinCustomer({ slug, name: 'Kia Joseph', phone: phone(5), consent: true })
  assert.ok(j.ok)
  const kia = (await getCard(j.token))!
  const kid = kia.customer.id

  // Visit 1: nothing extra. Visit 2, 5 days later: streak and second-visit bonus.
  assert.equal((await stamp(id, kid, 'Asha')).ok, true)
  assert.equal(await stamps(j.token), 1)
  await ageBy(kid, 5)
  const second = await stamp(id, kid, 'Asha')
  assert.ok(second.ok && second.code === 'stamp-streak-second', `got ${second.ok && second.code}`)
  assert.equal(await stamps(j.token), 4, '1 + stamp + streak + second')

  // Undo takes the whole tap back, bonuses too.
  assert.ok((await undo(id, kid, 'Asha')).ok)
  assert.equal(await stamps(j.token), 1)
  await stamp(id, kid, 'Asha')
  assert.equal(await stamps(j.token), 4)

  // Back after 70 days: the welcome-back bonus, not a streak.
  await ageBy(kid, 70)
  const back = await stamp(id, kid, 'Asha')
  assert.ok(back.ok && back.code === 'stamp-comeback', `got ${back.ok && back.code}`)
  assert.equal(await stamps(j.token), 7, '+1 stamp +2 welcome back')

  // Offers: checked, suggested ones wait, live ones add their bonus.
  const end = addDays(t.iso, 6)
  assert.equal((await createOffer(id, { title: 'Nothing', bonus_stamps: '0', ends_on: end }, 'owner')).ok, false, 'needs a treat or a bonus')
  assert.equal((await createOffer(id, { title: 'Forever', bonus_stamps: '1', ends_on: addDays(t.iso, 200) }, 'owner')).ok, false, 'four months at most')
  assert.equal((await createOffer(id, { title: 'Past', bonus_stamps: '1', starts_on: addDays(t.iso, -10), ends_on: addDays(t.iso, -1) }, 'owner')).ok, false)
  assert.equal((await createOffer(id, { title: 'Bad', bonus_stamps: '1', ends_on: end, message: 'Hi {nope}' }, 'owner')).ok, false)
  const sug = await createOffer(id, { title: 'Welcome back month', bonus_stamps: '1', treat: 'Free paraffin dip', ends_on: end, audience: 'quiet', note: '22 gone quiet' }, 'operator')
  assert.ok(sug.ok)
  assert.equal((await runningOffers(id)).length, 0, 'a suggestion does nothing until the owner says yes')
  assert.equal(await setOfferStatus(other.businessId, sug.id, 'approve'), false, 'another business cannot approve it')
  assert.equal(await setOfferStatus(id, sug.id, 'approve'), true)
  assert.equal((await runningOffers(id)).length, 1)

  await ageBy(kid, 1)
  const offerVisit = await stamp(id, kid, 'Asha')
  assert.ok(offerVisit.ok && offerVisit.code.includes('offer'), `got ${offerVisit.ok && offerVisit.code}`)
  assert.equal(await stamps(j.token), 10, '+1 stamp +1 streak +1 offer')

  assert.ok((await useOfferTreat(id, kid, sug.id, 'Asha')).ok)
  assert.equal((await useOfferTreat(id, kid, sug.id, 'Asha')).ok, false, 'once per customer')
  assert.equal((await useOfferTreat(other.businessId, kid, sug.id, 'X')).ok, false, 'not from another business')

  // Offer messages: only to customers who said yes, only for a live offer.
  const quiet = await joinCustomer({ slug, name: 'Dee Quiet', phone: phone(6), consent: true })
  const noMsg = await joinCustomer({ slug, name: 'No Messages', phone: phone(7), consent: false })
  assert.ok(quiet.ok && noMsg.ok)
  const quietId = (await getCard(quiet.token))!.customer.id
  await sql`UPDATE customers SET joined_at = now() - interval '90 days' WHERE id = ${quietId}`
  const offer = (await listOffers(id)).find((o) => o.id === sug.id)!
  const aud = await offerAudience(id, offer)
  assert.deepEqual(aud.map((x) => x.name), ['Dee Quiet'], 'quiet audience, consent only')
  assert.equal(await logOfferMessage(id, quietId, sug.id, 'Asha'), true)
  assert.equal(await logOfferMessage(id, (await getCard(noMsg.token))!.customer.id, sug.id, 'Asha'), false)
  assert.equal((await listOffers(id)).find((o) => o.id === sug.id)!.sent, 1)
  assert.ok(await setOfferStatus(id, sug.id, 'stop'))
  assert.equal((await runningOffers(id)).length, 0)

  // Birthday: once a year, only in their month, undo gives it back.
  assert.equal((await useBirthday(id, kid, 'Asha')).ok, false, 'no birthday on file')
  assert.equal(await setOwnBirthday(j.token, `${month}-01`), true)
  assert.equal(await setOwnBirthday(j.token, '01-01'), false, 'customers cannot move it once saved')
  assert.ok((await useBirthday(id, kid, 'Asha')).ok)
  assert.equal((await useBirthday(id, kid, 'Asha')).ok, false, 'once a year')
  assert.ok((await undo(id, kid, 'Asha')).ok)
  assert.ok((await useBirthday(id, kid, 'Asha')).ok, 'back after undo')
  await sql`UPDATE customers SET birthday_md = ${month === '01' ? '02-01' : '01-01'} WHERE id = ${quietId}`
  assert.equal((await useBirthday(id, quietId, 'Asha')).ok, false, 'not their month')

  // Packages and credit.
  assert.ok((await sellPackage(id, kid, '6 gel fills', '6', 'Asha')).ok)
  assert.ok((await useSession(id, kid, 'Asha')).ok)
  assert.equal((await getBalance(kid)).sessions, 5)
  assert.ok((await undoBalance(id, kid, 'Asha')).ok)
  assert.equal((await getBalance(kid)).sessions, 6)
  assert.equal((await sellPackage(id, kid, '', '6', 'Asha')).ok, false)
  assert.ok((await addCredit(id, kid, '100', 'Asha')).ok)
  assert.equal((await useCredit(id, kid, '150', 'Asha')).ok, false, 'not more than they have')
  assert.ok((await useCredit(id, kid, '40', 'Asha')).ok)
  assert.equal((await getBalance(kid)).credit, 60)
  assert.equal((await useSession(other.businessId, kid, 'X')).ok, false, 'another business cannot use it')
  assert.equal((await addCredit(other.businessId, kid, '500', 'X')).ok, false)

  // What the customer sees.
  const lines = await perkLines((await getCard(j.token))!)
  const ids = lines.map((x) => x.id)
  for (const want of ['birthday', 'streak', 'package', 'credit', 'partner']) assert.ok(ids.includes(want), `card shows ${want}`)
  assert.ok(lines.find((x) => x.id === 'streak')!.hot, 'streak date is shown as happening now')
  assert.match(lines.find((x) => x.id === 'credit')!.body, /TT\$60/)

  // The owner's celebration lists.
  assert.ok((await customerList(id, 'birthday')).some((r) => r.id === kid && r.birthday_used))
  await sql`UPDATE customers SET joined_at = now() - interval '1 year' + interval '3 days' WHERE id = ${quietId}`
  const ann = await customerList(id, 'anniversary')
  assert.equal(ann.length, 1); assert.equal(ann[0].anniv_years, 1); assert.ok(ann[0].anniv_days >= 2 && ann[0].anniv_days <= 4)
  const once = await joinCustomer({ slug, name: 'Once Only', phone: phone(8), consent: true })
  assert.ok(once.ok)
  const onceId = (await getCard(once.token))!.customer.id
  await stamp(id, onceId, 'Asha')
  await ageBy(onceId, 5)
  assert.deepEqual((await customerList(id, 'once')).map((r) => r.name), ['Once Only'])
  assert.equal((await customerList(other.businessId, 'once')).length, 0)

  // The operator's suggestions list counts only.
  await sql`UPDATE customers SET joined_at = now() - interval '200 days' WHERE business_id = ${id}`
  const chances = await offerOpportunities()
  assert.ok(Array.isArray(chances))

  console.log('perks: streak, welcome-back, second-visit and offer bonuses, undo, suggested offers wait for the owner, offer treats once, offer messages to consenting audience, birthday once a year, packages, credit, card lines, celebration lists, isolation: all OK')
} finally {
  for (const id of made) await sql`DELETE FROM businesses WHERE id = ${id}`
  await sql.end()
}
