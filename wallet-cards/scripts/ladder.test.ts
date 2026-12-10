import { test } from 'node:test'
import assert from 'node:assert/strict'
import { levelOf, midReady, nextLine, rewardReady, stampBoxes, type CardState, type Program } from '../src/lib/ladder.ts'

const program: Program = {
  stamps_needed: 6, reward_text: 'A free gel manicure', mid_stamp: 3, mid_reward: '25% off nail art',
  head_start: 1, referral_bonus: 1, surprise_every: null, levels_on: true,
  silver_perk: 'x', gold_perk: 'y', legacy_perk: 'z', rebook_days: 21, lapsed_days: 60, signer: 'Kay',
}
const s = (stamps: number, more: Partial<CardState> = {}): CardState =>
  ({ stamps, cards_done: 0, visits: 0, mid_used: false, ...more })

test('levels climb with visits and finished cards', () => {
  assert.equal(levelOf(program, s(1)), 'Member')
  assert.equal(levelOf(program, s(2, { visits: 1 })), 'Silver')
  assert.equal(levelOf(program, s(0, { visits: 6, cards_done: 1 })), 'Gold')
  assert.equal(levelOf(program, s(0, { visits: 12, cards_done: 2 })), 'Legacy')
  assert.equal(levelOf({ ...program, levels_on: false }, s(0, { cards_done: 3 })), null)
})

test('next line counts down to the halfway reward, then the full one', () => {
  assert.equal(nextLine(program, s(1)), '2 more stamps to 25% off nail art.')
  assert.equal(nextLine(program, s(2)), '1 more stamp to 25% off nail art.')
  assert.equal(nextLine(program, s(3)), 'Unlocked: 25% off nail art. Ask for it on your next visit.')
  assert.equal(nextLine(program, s(4, { mid_used: true })), '2 more stamps to a free gel manicure.')
  assert.equal(nextLine(program, s(6)), 'Your reward is ready: A free gel manicure. Show this card at the counter.')
})

test('a card with no halfway reward counts to the full reward', () => {
  const plain = { ...program, mid_stamp: null, mid_reward: null }
  assert.equal(nextLine(plain, s(0)), '6 more stamps to a free gel manicure.')
  assert.equal(midReady(plain, s(3)), false)
})

test('halfway reward is not offered once the full reward is ready', () => {
  assert.equal(midReady(program, s(6)), false)
  assert.equal(rewardReady(program, s(6)), true)
})

test('stamp boxes mark the halfway and last boxes', () => {
  const boxes = stampBoxes(program, s(4))
  assert.equal(boxes.length, 6)
  assert.equal(boxes.filter((b) => b.filled).length, 4)
  assert.equal(boxes[2].mid, true)
  assert.equal(boxes[5].last, true)
})
