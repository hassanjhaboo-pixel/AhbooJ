import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addMonths, commissionFor, coverage, rateForClientNumber } from '../src/lib/commission.ts'

test('every 4th paying client earns 75%, the rest 25%', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 12].map(rateForClientNumber), [0.25, 0.25, 0.25, 0.75, 0.25, 0.25, 0.25, 0.75, 0.25, 0.75])
})

test('commission stops after 12 paid months', () => {
  assert.equal(commissionFor({ amount: 300, months: 1, priorMonths: 0, rate: 0.25 }), 75)
  assert.equal(commissionFor({ amount: 300, months: 1, priorMonths: 11, rate: 0.25 }), 75)
  assert.equal(commissionFor({ amount: 300, months: 1, priorMonths: 12, rate: 0.25 }), 0)
  // 3 months paid in month 11: only 2 of them count
  assert.equal(commissionFor({ amount: 900, months: 3, priorMonths: 10, rate: 0.25 }), 150)
  // a year up front from a 4th client
  assert.equal(commissionFor({ amount: 3000, months: 12, priorMonths: 0, rate: 0.75 }), 2250)
  // odd amounts round to cents
  assert.equal(commissionFor({ amount: 250, months: 3, priorMonths: 10, rate: 0.25 }), 41.67)
})

test('months add like a calendar, short months clamp', () => {
  assert.equal(addMonths('2026-01-15', 1), '2026-02-15')
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28')
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29')
  assert.equal(addMonths('2026-11-30', 3), '2027-02-28')
  assert.equal(addMonths('2026-12-11', 12), '2027-12-11')
})

test('a payment picks up where the last one ended, or today if behind', () => {
  assert.deepEqual(coverage('2026-12-11', 1, null), { from: '2026-12-11', to: '2027-01-11' })
  assert.deepEqual(coverage('2026-12-05', 2, '2026-12-20'), { from: '2026-12-20', to: '2027-02-20' })   // paid early
  assert.deepEqual(coverage('2026-12-11', 1, '2026-11-01'), { from: '2026-12-11', to: '2027-01-11' })   // fell behind
})

import { standing } from '../src/lib/billing.ts'

test('a client\'s money line', () => {
  const t = '2026-12-11'
  assert.deepEqual(standing({ status: 'trial', trial_ends_on: '2026-12-31', paid_until: null }, t), { text: 'Free trial, ends in 20 days (31 Dec 2026)', warn: false })
  assert.deepEqual(standing({ status: 'trial', trial_ends_on: '2026-12-15', paid_until: null }, t).warn, true)
  assert.equal(standing({ status: 'trial', trial_ends_on: '2026-12-11', paid_until: null }, t).text, 'Free trial ends today')
  assert.equal(standing({ status: 'trial', trial_ends_on: '2026-12-08', paid_until: null }, t).text, 'Free trial ended 3 days ago')
  assert.equal(standing({ status: 'active', trial_ends_on: null, paid_until: null }, t).text, 'Paying, no payment recorded yet')
  assert.deepEqual(standing({ status: 'active', trial_ends_on: null, paid_until: '2027-01-11' }, t), { text: 'Paid until 11 Jan 2027', warn: false })
  assert.equal(standing({ status: 'active', trial_ends_on: null, paid_until: '2026-12-13' }, t).text, 'Paid until 13 Dec 2026, due in 2 days')
  assert.equal(standing({ status: 'active', trial_ends_on: null, paid_until: '2026-12-11' }, t).text, 'Payment due since 11 Dec 2026')
  assert.equal(standing({ status: 'active', trial_ends_on: null, paid_until: new Date('2026-11-01') }, t).text, 'Payment due since 1 Nov 2026')
})
