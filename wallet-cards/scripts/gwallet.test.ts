// Google Wallet pieces that need no database: settings, signing, the pass contents.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createVerify, generateKeyPairSync } from 'node:crypto'
import { passClass, passObject, signJwt, walletConfig } from '../src/lib/gwallet.ts'

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
const keyJson = JSON.stringify({ client_email: 'cards@demo.iam.gserviceaccount.com', private_key: pem })

test('settings: off until both are set, JSON or base64, junk refused', () => {
  assert.equal(walletConfig({}), null)
  assert.equal(walletConfig({ GOOGLE_WALLET_ISSUER_ID: '3388000000012345678' }), null)
  assert.equal(walletConfig({ GOOGLE_WALLET_ISSUER_ID: 'abc', GOOGLE_WALLET_KEY: keyJson }), null)
  assert.equal(walletConfig({ GOOGLE_WALLET_ISSUER_ID: '3388000000012345678', GOOGLE_WALLET_KEY: 'not a key' }), null)
  assert.equal(walletConfig({ GOOGLE_WALLET_ISSUER_ID: '3388000000012345678', GOOGLE_WALLET_KEY: keyJson })?.email, 'cards@demo.iam.gserviceaccount.com')
  const b64 = Buffer.from(keyJson).toString('base64')
  assert.ok(walletConfig({ GOOGLE_WALLET_ISSUER_ID: '3388000000012345678', GOOGLE_WALLET_KEY: b64 })?.key.includes('PRIVATE KEY'))
})

test('signing: a standard RS256 token that the public key verifies', () => {
  const jwt = signJwt({ iss: 'x', aud: 'google' }, pem)
  const [h, b, s] = jwt.split('.')
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url').toString()), { alg: 'RS256', typ: 'JWT' })
  assert.equal(JSON.parse(Buffer.from(b, 'base64url').toString()).aud, 'google')
  assert.ok(createVerify('RSA-SHA256').update(`${h}.${b}`).verify(publicKey, Buffer.from(s, 'base64url')))
})

test('pass: shows the same stamps, next step and scan code as the web card', () => {
  const c = walletConfig({ GOOGLE_WALLET_ISSUER_ID: '3388000000012345678', GOOGLE_WALLET_KEY: keyJson })!
  const v = {
    business: { id: '6acff5e7-80e8-4497-bd7a-454569528d1c', slug: 'gaymers', name: 'Gaymers', kind: 'other', plan: 'starter', status: 'active',
      bg_color: '#18191b', fg_color: '#f4f1ea', label_color: '#c7a158', logo_url: null, logo_version: 2, whatsapp: '18687001234',
      booking_url: null, instagram: null, address: null, hours: null },
    program: { stamps_needed: 6, reward_text: 'A free hour', mid_stamp: null, mid_reward: null, head_start: 0, referral_bonus: 1,
      surprise_every: null, levels_on: true, silver_perk: null, gold_perk: null, legacy_perk: null, rebook_days: 21, lapsed_days: 60, signer: 'Kay' },
    customer: { id: '0b7a3f9e-1111-4222-8333-444455556666', name: 'Ria Test', token: 'tok_abcdefghijklmnopqrstuvwxyz', scan_code: 'K7QX2M', referral_code: 'RIA1', joined_at: new Date() },
    state: { stamps: 3, cards_done: 0, visits: 3, mid_used: false },
  } as Parameters<typeof passObject>[1]
  const cls = passClass(c, v, 'https://cards.example.com')
  assert.equal(cls.id, '3388000000012345678.biz-6acff5e7-80e8-4497-bd7a-454569528d1c')
  assert.equal(cls.hexBackgroundColor, '#18191b')
  assert.match(cls.programLogo.sourceUri.uri, /^https:\/\/cards\.example\.com\/wallet-logo\/6acff5e7-80e8-4497-bd7a-454569528d1c\?v=2-18191b$/)
  const obj = passObject(c, v, 'https://cards.example.com')
  assert.equal(obj.classId, cls.id)
  assert.match(obj.id, /^[0-9]+\.[A-Za-z0-9._-]+$/, 'Google ids: issuer id, a dot, then letters, digits, dot, dash or underscore')
  assert.equal(obj.loyaltyPoints.balance.string, '3 of 6')
  assert.deepEqual(obj.barcode, { type: 'QR_CODE', value: 'K7QX2M', alternateText: 'K7QX2M' })
  assert.equal(obj.textModulesData[0].body, '3 more stamps to a free hour.')
  assert.equal(obj.textModulesData.find((m) => m.id === 'level')?.body, 'Silver')
  assert.equal(obj.linksModuleData.uris[0].uri, 'https://cards.example.com/c/tok_abcdefghijklmnopqrstuvwxyz')
})
