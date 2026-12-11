import { test } from 'node:test'
import assert from 'node:assert/strict'
import { composeMessage, fillTemplate, suggestedKind, timeSince, unknownDetails, whatsappLink, type ComposeInput } from '../src/lib/compose.ts'
import type { Program } from '../src/lib/ladder.ts'

const program: Program = {
  stamps_needed: 6, reward_text: 'A free gel set', mid_stamp: 3, mid_reward: '25% off nail art', head_start: 1,
  referral_bonus: 1, surprise_every: null, levels_on: false, silver_perk: null, gold_perk: null, legacy_perk: null,
  rebook_days: 21, lapsed_days: 60, signer: 'Asha at Glow Nails',
}
const ria: ComposeInput = {
  customerName: 'Ria Ramdial', usual: 'Short almond, nude', visited: true, days: 24,
  state: { stamps: 4, cards_done: 0, visits: 3, mid_used: true }, program, businessName: 'Glow Nails',
  bookingUrl: 'https://book.example.com/glow', cardUrl: 'https://cards.example.com/c/TOKEN',
}

test('rebook for a regular uses their usual, progress and booking link', () => {
  assert.equal(composeMessage('rebook', ria), [
    "Hi Ria, it's been about 3 weeks since your last visit to Glow Nails.",
    'Ready for your short almond, nude again?',
    '2 more stamps to a free gel set.',
    "Reply here and we'll find you a time.",
    'Or book online: https://book.example.com/glow',
    'From Asha at Glow Nails',
  ].join('\n'))
})

test('lines with a missing detail are left out', () => {
  const never = { ...ria, usual: null, visited: false, days: 30, bookingUrl: null, state: { stamps: 1, cards_done: 0, visits: 0, mid_used: false } }
  assert.equal(composeMessage('rebook', never), [
    "Hi Ria, you got your Glow Nails card about 4 weeks ago and we haven't seen you yet.",
    '2 more stamps to 25% off nail art.',
    "Reply here and we'll find you a time.",
    'From Asha at Glow Nails',
  ].join('\n'))
  const zero = composeMessage('winback', { ...ria, days: 75, state: { stamps: 0, cards_done: 1, visits: 6, mid_used: false } })
  assert.ok(!zero.includes('still has'), 'no "0 stamps" line')
  assert.match(zero, /in about 3 months\./)
})

test('aftercare has the card link; a non-https booking link is never used', () => {
  const m = composeMessage('aftercare', { ...ria, bookingUrl: 'javascript:alert(1)' })
  assert.match(m, /Your card: https:\/\/cards\.example\.com\/c\/TOKEN/)
  assert.ok(!composeMessage('rebook', { ...ria, bookingUrl: 'http://x.com' }).includes('book online'))
})

test('the owner’s own wording wins, and unknown details are reported', () => {
  const own = { ...program, msg_rebook: 'Hey {first}! Your {usual} is due. {nope}' }
  assert.equal(composeMessage('rebook', { ...ria, program: own }), 'Hey Ria! Your short almond, nude is due. {nope}')
  assert.deepEqual(unknownDetails(own.msg_rebook), ['nope'])
  assert.equal(fillTemplate('A\n\n\n\nB {first}', { first: 'X' } as never), 'A\n\nB X')
})

test('time, list choice and the WhatsApp link', () => {
  assert.equal(timeSince(1), '1 day')
  assert.equal(timeSince(10), '10 days')
  assert.equal(timeSince(400), 'over a year')
  assert.equal(suggestedKind(20, program), null)
  assert.equal(suggestedKind(21, program), 'rebook')
  assert.equal(suggestedKind(60, program), 'winback')
  assert.equal(whatsappLink('18685551234', 'Hi & bye'), 'https://wa.me/18685551234?text=Hi%20%26%20bye')
})

test('follow-up, and which messages fit whom', async () => {
  const { kindsFor } = await import('../src/lib/compose.ts')
  assert.equal(suggestedKind(3, program), 'followup')
  assert.equal(suggestedKind(3, program, false), null, 'no follow-up before a first visit')
  assert.deepEqual(kindsFor(0, true, program), ['aftercare', 'followup', 'rebook', 'winback'])
  assert.deepEqual(kindsFor(4, true, program), ['followup', 'aftercare', 'rebook', 'winback'])
  assert.deepEqual(kindsFor(30, true, program), ['rebook', 'aftercare', 'followup', 'winback'])
  assert.deepEqual(kindsFor(90, false, program), ['winback', 'rebook'], 'never came in: no aftercare or follow-up')
  assert.equal(composeMessage('followup', { ...ria, days: 3 }), [
    "Hi Ria, it's Glow Nails. Just checking in after your last visit.",
    'How is your short almond, nude holding up?',
    "If anything needs fixing, reply here and we'll sort it out.",
    '2 more stamps to a free gel set.',
    'From Asha at Glow Nails',
  ].join('\n'))
})
