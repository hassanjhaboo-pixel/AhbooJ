// The perk rules: dates in Trinidad, anniversaries, offers and which message fits.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addDays, birthdayLabel, birthdayTreatReady, daysLeftInMonth, nextAnniversary, offerPhase, offerRunsOn, offerWhen, streakDeadline, todayTT, type Offer } from '../src/lib/perks.ts'
import { composeMessage, composeOffer, kindsFor } from '../src/lib/compose.ts'
import type { Program } from '../src/lib/ladder.ts'

const day = (iso: string) => todayTT(new Date(`${iso}T16:00:00Z`)) // noon in Trinidad

test('today is the Trinidad date, not UTC', () => {
  // 02:00 UTC on 1 Jan is still 31 Dec, 22:00 in Trinidad.
  assert.equal(todayTT(new Date('2027-01-01T02:00:00Z')).iso, '2026-12-31')
  assert.equal(day('2026-12-15').weekday, 2) // a Tuesday
})

test('birthdays', () => {
  assert.equal(birthdayLabel('03-14'), '14 March')
  assert.equal(birthdayTreatReady('Free nail art', '12-02', false, day('2026-12-20')), true)
  assert.equal(birthdayTreatReady('Free nail art', '12-02', true, day('2026-12-20')), false, 'once a year')
  assert.equal(birthdayTreatReady('Free nail art', '11-30', false, day('2026-12-01')), false, 'only in their month')
  assert.equal(birthdayTreatReady(null, '12-02', false, day('2026-12-20')), false, 'off without a treat')
  assert.equal(daysLeftInMonth(day('2026-12-20')), 11)
})

test('card anniversaries start at one year', () => {
  assert.deepEqual(nextAnniversary('2025-12-20', day('2026-12-15')), { days: 5, years: 1 })
  assert.deepEqual(nextAnniversary('2024-12-15', day('2026-12-15')), { days: 0, years: 2 })
  assert.deepEqual(nextAnniversary('2026-06-01', day('2026-12-15')), { days: 168, years: 1 }, 'the first one is next June')
  assert.equal(nextAnniversary('2026-12-15', day('2026-12-15')), null, 'joining day is not an anniversary')
  assert.deepEqual(nextAnniversary('2024-02-29', day('2027-02-20')), { days: 8, years: 3 }, '29 Feb is kept on 28 Feb')
})

test('streak deadline is a real date', () => {
  assert.equal(streakDeadline(new Date('2026-12-01T16:00:00Z'), 21), '2026-12-22')
  assert.equal(streakDeadline(null, 21), null)
  assert.equal(addDays('2026-12-30', 3), '2027-01-02')
})

const offer = (o: Partial<Offer>): Offer => ({
  id: 'x', title: 'Double stamp Tuesdays', details: null, treat: null, bonus_stamps: 1, weekdays: '2',
  starts_on: '2026-12-01', ends_on: '2026-12-29', audience: 'all', message: null, status: 'live', created_by: 'owner', note: null, ...o,
})

test('offers run on their days and dates only', () => {
  assert.equal(offerRunsOn(offer({}), day('2026-12-15')), true)
  assert.equal(offerRunsOn(offer({}), day('2026-12-16')), false, 'a Wednesday')
  assert.equal(offerRunsOn(offer({ status: 'suggested' }), day('2026-12-15')), false, 'not until the owner says yes')
  assert.equal(offerRunsOn(offer({}), day('2026-12-30')), false, 'over')
  assert.equal(offerPhase(offer({}), day('2026-12-16')), 'between')
  assert.equal(offerPhase(offer({ starts_on: '2026-12-20' }), day('2026-12-16')), 'upcoming')
  assert.equal(offerWhen(offer({}), day('2026-12-15')), 'on Tuesdays until Tuesday 29 December')
  assert.equal(offerWhen(offer({ weekdays: null, ends_on: '2026-12-15' }), day('2026-12-15')), 'today only')
  assert.equal(offerWhen(offer({ weekdays: '06' }), day('2026-12-15')), 'on Sundays and Saturdays until Tuesday 29 December')
})

const program = {
  stamps_needed: 6, reward_text: 'A free set', mid_stamp: null, mid_reward: null, head_start: 0, referral_bonus: 1,
  surprise_every: null, levels_on: false, silver_perk: null, gold_perk: null, legacy_perk: null, rebook_days: 21,
  lapsed_days: 60, signer: 'Asha', birthday_treat: 'Free nail art', second_bonus: 1,
} as Program

test('the right message comes first', () => {
  assert.equal(kindsFor(10, true, program, { visits: 4, birthdayMonth: true })[0], 'birthday')
  assert.equal(kindsFor(10, true, program, { visits: 4, anniversaryDays: 3 })[0], 'anniversary')
  assert.equal(kindsFor(4, true, program, { visits: 1 })[0], 'second', 'second visit beats follow-up')
  assert.equal(kindsFor(0, true, program, { visits: 1, birthdayMonth: true })[0], 'aftercare', 'same day: aftercare')
  assert.ok(!kindsFor(10, true, program, { visits: 4 }).includes('birthday'), 'no birthday message outside their month')
  assert.ok(!kindsFor(10, true, program, { visits: 4 }).includes('second'))
})

const input = {
  customerName: 'Kia Joseph', usual: null, visited: true, days: 5, state: { stamps: 2, cards_done: 0, visits: 1, mid_used: false },
  program, businessName: 'Glow Nails', bookingUrl: 'https://glow.example/book', cardUrl: 'https://cards.example/c/x',
}

test('birthday, second visit and offer messages', () => {
  const b = composeMessage('birthday', input)
  assert.match(b, /Happy birthday, Kia!/)
  assert.match(b, /free nail art/)
  const s = composeMessage('second', input)
  assert.match(s, /an extra stamp on top/)
  const noBonus = composeMessage('second', { ...input, program: { ...program, second_bonus: 0 } })
  assert.ok(!noBonus.includes('on top'), 'the bonus line drops out when it is off')
  const o = composeOffer(null, { ...input, offer: { title: 'Double stamp Tuesdays', details: null, treat: null, bonus_stamps: 1, when: 'on Tuesdays until Tuesday 29 December' } })
  assert.match(o, /Double stamp Tuesdays at Glow Nails, on Tuesdays until Tuesday 29 December\./)
  assert.match(o, /an extra stamp per visit/)
  assert.ok(!o.includes('Your treat'), 'no treat line without a treat')
})
