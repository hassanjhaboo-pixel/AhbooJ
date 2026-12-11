// Google Wallet against the database, with a stand-in for Google's servers:
// add to wallet, a stamp updates the pass, only saved passes are touched,
// a design change updates the class, and a Google outage never breaks a stamp.
import assert from 'node:assert/strict'
import { createVerify, generateKeyPairSync } from 'node:crypto'
import { db } from '../src/lib/db.ts'
import { createBusiness } from '../src/lib/businesses.ts'
import { joinCustomer, getCard } from '../src/lib/cards.ts'
import { stamp, undo } from '../src/lib/counter.ts'
import { forgetAccessToken, saveLink, syncBusiness, syncCustomer } from '../src/lib/gwallet.ts'
import { walletLogo } from '../src/lib/walletlogo.ts'

const sql = db()
const APP = 'https://cards.example.com'
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
process.env.GOOGLE_WALLET_ISSUER_ID = '3388000000012345678'
process.env.GOOGLE_WALLET_KEY = JSON.stringify({ client_email: 'cards@demo.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) })

// ---- Stand-in Google ----
const store = { loyaltyClass: new Map<string, any>(), loyaltyObject: new Map<string, any>() }
const calls: string[] = []
let down = false
const realFetch = globalThis.fetch
const verified = (jwt: string) => { const [h, b, s] = jwt.split('.'); return createVerify('RSA-SHA256').update(`${h}.${b}`).verify(publicKey, Buffer.from(s, 'base64url')) }
const claims = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString())
globalThis.fetch = (async (input: string | URL, init: RequestInit = {}) => {
  const url = String(input), method = init.method ?? 'GET'
  calls.push(`${method} ${url.replace(/^https:\/\/[^/]+/, '')}`)
  if (down) return new Response('unavailable', { status: 503 })
  if (url === 'https://oauth2.googleapis.com/token') {
    const assertion = new URLSearchParams(String(init.body)).get('assertion')!
    assert.ok(verified(assertion), 'login token is signed with the key')
    assert.equal(claims(assertion).scope, 'https://www.googleapis.com/auth/wallet_object.issuer')
    return Response.json({ access_token: 'test-token', expires_in: 3600 })
  }
  assert.equal(new Headers(init.headers).get('authorization'), 'Bearer test-token')
  const m = url.match(/\/walletobjects\/v1\/(loyaltyClass|loyaltyObject)(?:\/(.+))?$/)
  assert.ok(m, url)
  const kind = m[1] as keyof typeof store, id = m[2] && decodeURIComponent(m[2])
  const body = init.body ? JSON.parse(String(init.body)) : null
  if (method === 'POST') {
    if (store[kind].has(body.id)) return new Response('exists', { status: 409 })
    store[kind].set(body.id, body); return Response.json(body)
  }
  if (method === 'PUT') {
    if (!store[kind].has(id!)) return new Response('missing', { status: 404 })
    assert.equal(body.id, id); store[kind].set(id!, body); return Response.json(body)
  }
  return new Response('no', { status: 405 })
}) as typeof fetch

const n = Date.now().toString().slice(-6)
const phone = (k: number) => `18687${100000 + ((Number(n) * 10 + k) % 900000)}`
const made: string[] = []
try {
  const a = await createBusiness({
    name: `Wallet Shop ${n}`, slug: '', kind: 'beauty', plan: 'starter', status: 'active', ownerName: 'Owner', ownerPhone: phone(1),
    stampsNeeded: '6', rewardText: 'A free cut', midStamp: '', midReward: '', headStart: '0', bgColor: '#18191b', fgColor: '#f4f1ea', labelColor: '#c7a158', trialDays: '30',
  })
  assert.ok(a.ok); made.push(a.businessId)
  const [{ slug }] = await sql`SELECT slug FROM businesses WHERE id = ${a.businessId}`
  const ria = await joinCustomer({ slug, name: 'Ria Ramdial', phone: phone(2), consent: true })
  const tam = await joinCustomer({ slug, name: 'Tamika', phone: phone(3), consent: true })
  assert.ok(ria.ok && tam.ok)
  const riaCard = (await getCard(ria.token))!

  // Add to Google Wallet
  const link = await saveLink(ria.token, APP)
  assert.ok(link?.startsWith('https://pay.google.com/gp/v/save/'))
  const jwt = link!.split('/').pop()!
  assert.ok(verified(jwt), 'save link is signed')
  const c = claims(jwt)
  assert.equal(c.aud, 'google'); assert.equal(c.typ, 'savetowallet')
  assert.deepEqual(Object.keys(c.payload.loyaltyObjects[0]).sort(), ['classId', 'id'], 'the link names the pass only, nothing personal')
  const objId = c.payload.loyaltyObjects[0].id
  assert.equal(store.loyaltyObject.get(objId).loyaltyPoints.balance.string, '0 of 6')
  assert.equal(store.loyaltyObject.get(objId).barcode.value, riaCard.customer.scan_code)
  assert.equal(store.loyaltyClass.size, 1)
  assert.ok((await saveLink(ria.token, APP))?.startsWith('https://pay.google.com/'), 'tapping again is fine')
  assert.equal(store.loyaltyClass.size, 1, 'still one class')
  assert.equal(await saveLink('not-a-real-token-at-all-xx', APP), null)

  // A stamp updates the pass
  assert.ok((await stamp(a.businessId, riaCard.customer.id, 'Kay')).ok)
  calls.length = 0
  await syncCustomer(riaCard.customer.id, APP)
  assert.equal(store.loyaltyObject.get(objId).loyaltyPoints.balance.string, '1 of 6')
  assert.deepEqual(calls, [`PUT /walletobjects/v1/loyaltyObject/${encodeURIComponent(objId)}`])

  // Tamika never added it: no calls at all
  const tamCard = (await getCard(tam.token))!
  await stamp(a.businessId, tamCard.customer.id, 'Kay')
  calls.length = 0
  await syncCustomer(tamCard.customer.id, APP)
  assert.deepEqual(calls, [], 'no Google calls for customers without a pass')

  // The owner changes the card: class and passes rewritten
  await sql`UPDATE businesses SET bg_color = '#5b1f3a' WHERE id = ${a.businessId}`
  await sql`UPDATE programs SET reward_text = 'A free fade' WHERE business_id = ${a.businessId}`
  await syncBusiness(a.businessId, APP)
  const cls = [...store.loyaltyClass.values()][0]
  assert.equal(cls.hexBackgroundColor, '#5b1f3a')
  assert.match(cls.programLogo.sourceUri.uri, /-5b1f3a$/, 'new colour, new logo address')
  assert.equal(store.loyaltyObject.get(objId).textModulesData.find((m: any) => m.id === 'reward').body, 'A free fade')

  // Google down: stamping still works and nothing throws
  down = true; forgetAccessToken()
  assert.ok((await undo(a.businessId, riaCard.customer.id, 'Kay')).ok, 'counter work never waits on Google')
  await syncCustomer(riaCard.customer.id, APP)
  await syncBusiness(a.businessId, APP)
  await assert.rejects(saveLink(ria.token, APP), 'adding a pass while Google is down reports an error to the route')
  down = false
  await syncCustomer(riaCard.customer.id, APP)
  assert.equal(store.loyaltyObject.get(objId).loyaltyPoints.balance.string, '0 of 6', 'the next update after an outage catches up')

  // Logo for Google: a 660px PNG, with or without an upload
  const png = (await walletLogo(a.businessId))!
  assert.deepEqual([...png.subarray(1, 4)], [0x50, 0x4e, 0x47])
  assert.equal(png.readUInt32BE(16), 660)
  assert.equal(await walletLogo('nope'), null)

  console.log('google wallet: settings, add to wallet, signed link, stamp updates the pass, no calls without a pass, design change, Google outage, logo: all OK')
} finally {
  globalThis.fetch = realFetch
  for (const id of made) await sql`DELETE FROM businesses WHERE id = ${id}`
  await sql.end()
}
