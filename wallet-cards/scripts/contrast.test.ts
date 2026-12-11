import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cardColourProblem, contrast } from '../src/lib/contrast.ts'

test('black on white is 21:1 and order does not matter', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21)
  assert.equal(contrast('#ffffff', '#000000'), 21)
  assert.equal(contrast('#336699', '#336699'), 1)
})

test('known edge: #777777 on white just fails 4.5', () => {
  assert.equal(contrast('#777777', '#ffffff'), 4.4)
  assert.ok(contrast('#767676', '#ffffff') >= 4.5)
})

test('the default card colours pass', () => {
  assert.equal(cardColourProblem('#1f3a32', '#ffffff', '#d8e6df'), null)
})

test('faint text or labels are refused with the ratio', () => {
  assert.match(cardColourProblem('#f7c6d9', '#ffffff', '#000000')!, /text colour is too faint/)
  assert.match(cardColourProblem('#1f3a32', '#ffffff', '#3a5a50')!, /label colour is too faint on the card colour \(1\.6:1\)/)
  assert.equal(cardColourProblem('pink', '#ffffff', '#000000'), 'Pick the three card colours.')
})
