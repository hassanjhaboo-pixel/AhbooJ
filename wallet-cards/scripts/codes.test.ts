import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newReferralCode, newScanCode, newToken, normalizePhone } from '../src/lib/codes.ts'

test('phone numbers become full international digits', () => {
  assert.equal(normalizePhone('555-1234'), '18685551234')
  assert.equal(normalizePhone('868 555 1234'), '18685551234')
  assert.equal(normalizePhone('+1 (868) 555-1234'), '18685551234')
  assert.equal(normalizePhone('12'), null)
})

test('codes have the right length and alphabet', () => {
  assert.match(newToken(), /^[A-Za-z0-9_-]{32}$/)
  assert.match(newScanCode(), /^[2-9A-HJKMNP-Z]{8}$/)
  assert.match(newReferralCode(), /^[2-9A-HJKMNP-Z]{6}$/)
})
