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

test('made-up numbers are refused, real ones from elsewhere pass', () => {
  for (const fake of ['0000000', '000-0000', '1111111', '868 000 0000', '1234567', '7654321', '868 123 4567', '1 800 012 3456', '011 868 555 1234']) {
    assert.equal(normalizePhone(fake), null, fake)
  }
  assert.equal(normalizePhone('868 788 2134'), '18687882134')
  assert.equal(normalizePhone('305 555 0142'), '13055550142', 'a US number typed without +1')
  assert.equal(normalizePhone('+44 7911 123456'), '447911123456', 'UK mobile with country code')
})
