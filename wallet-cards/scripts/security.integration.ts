// Security checks against a real database: counter pairing, login lockouts that
// a stranger cannot use against the owner, and cleaned logo uploads.
// Not part of `npm test`. Writes test rows and removes them; use a test database.
// DATABASE_URL=postgres://... npm run test:security
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { db } from '../src/lib/db.ts'
import { createBusiness } from '../src/lib/businesses.ts'
import { createInvite, logIn, redeemInvite } from '../src/lib/accounts.ts'
import { createPairing, deviceAllowed, forgetDevices, listDevices, pairingInfo, redeemPairing } from '../src/lib/devices.ts'
import { getLogo, redraw, saveLogo } from '../src/lib/logos.ts'

const sql = db()
const n = Date.now().toString().slice(-6)
const phone = (k: number) => `18687${100000 + ((Number(n) * 10 + k) % 900000)}`
const made: string[] = []
const base = {
  kind: 'beauty', plan: 'starter', status: 'active', stampsNeeded: '6', rewardText: 'A free set', midStamp: '', midReward: '',
  headStart: '0', bgColor: '#112233', fgColor: '#ffffff', labelColor: '#cccccc', slug: '', ownerName: 'Owner', trialDays: '30',
}

try {
  const a = await createBusiness({ ...base, name: `Safe Shop ${n}`, ownerPhone: phone(1) })
  const b = await createBusiness({ ...base, name: `Other Shop ${n}`, ownerPhone: phone(2) })
  assert.ok(a.ok && b.ok)
  made.push(a.businessId, b.businessId)

  // ---- Counter pairing ----
  assert.equal(await deviceAllowed(undefined, a.businessId), false, 'no cookie, no counter')
  assert.equal(await deviceAllowed('made-up-token-made-up-token', a.businessId), false)

  const old = await createPairing(a.businessId)
  const link = await createPairing(a.businessId)
  assert.equal(await pairingInfo(old), null, 'a new link cancels the unused older one')
  assert.ok(await pairingInfo(link))
  const r = await redeemPairing(link, 'Front desk')
  assert.ok(r.ok)
  assert.equal(await deviceAllowed(r.deviceToken, a.businessId), true, 'paired device works')
  assert.equal(await deviceAllowed(r.deviceToken, b.businessId), false, 'but only for its own business')
  assert.equal((await redeemPairing(link, 'Second try')).ok, false, 'a link works once')

  const late = await createPairing(a.businessId)
  await sql`UPDATE counter_pairings SET expires_at = now() - interval '1 minute' WHERE business_id = ${a.businessId} AND used_at IS NULL`
  assert.equal((await redeemPairing(late, 'Too late')).ok, false, 'links expire')
  assert.deepEqual((await listDevices(a.businessId)).map((d) => d.label), ['Front desk'])

  await sql`UPDATE businesses SET status = 'cancelled' WHERE id = ${b.businessId}`
  assert.equal((await redeemPairing(await createPairing(b.businessId), 'x')).ok, false, 'no counters for a cancelled business')

  assert.equal(await forgetDevices(a.businessId), 1)
  assert.equal(await deviceAllowed(r.deviceToken, a.businessId), false, 'removed devices stop working')

  // ---- Logins: a stranger's guesses lock out only the stranger ----
  const [owner] = await sql`SELECT id, phone FROM accounts WHERE business_id = ${a.businessId}`
  assert.ok((await redeemInvite(await createInvite(owner.id), 'right-password-1')).ok)
  const stranger = `203.0.113.${Number(n) % 250}`, ownerIp = `198.51.100.${Number(n) % 250}`
  for (let i = 0; i < 5; i++) assert.equal((await logIn(owner.phone, 'wrong', stranger)).ok, false)
  assert.match((await logIn(owner.phone, 'right-password-1', stranger)) .ok ? '' : 'locked', /locked/, 'the guesser is locked out')
  assert.ok((await logIn(owner.phone, 'right-password-1', ownerIp)).ok, 'the owner on their own phone still gets in')

  // One address trying one password on many numbers is stopped after 20.
  const sprayer = `192.0.2.${Number(n) % 250}`
  for (let i = 0; i < 20; i++) await logIn(phone(100 + i), 'Password123!', sprayer)
  const sprayed = await logIn(phone(200), 'Password123!', sprayer)
  assert.ok(!sprayed.ok && /Too many/.test(sprayed.error), 'spraying is cut off')

  // ---- Logos are redrawn, never stored as sent ----
  const noise = Buffer.from(Array.from({ length: 128 * 128 * 3 }, (_, i) => (i * 97 + (i >> 7) * 31) % 256))
  const withGps = await sharp(noise, { raw: { width: 128, height: 128, channels: 3 } })
    .jpeg().withExif({ IFD0: { Copyright: 'secret-note' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '10/1 39/1 0/1' } }).toBuffer()
  assert.ok(withGps.includes(Buffer.from('secret-note')), 'test picture carries metadata')
  assert.ok((await saveLogo(a.businessId, withGps)).ok)
  const stored = await getLogo(a.businessId)
  assert.equal(stored?.mime, 'image/webp')
  assert.ok(!stored!.data.includes(Buffer.from('secret-note')), 'metadata is gone')
  assert.equal((await sharp(stored!.data).metadata()).exif, undefined)

  const fake = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(400, 7)])
  const refused = await saveLogo(a.businessId, fake)
  assert.ok(!refused.ok && /could not be opened/.test(refused.error), 'a file that only starts like a PNG is refused')
  const huge = await sharp({ create: { width: 6000, height: 6000, channels: 3, background: '#000' } }).png().toBuffer()
  await assert.rejects(redraw(huge), 'picture bombs are refused')

  console.log('security: counter pairing, lockouts only hit the guesser, spraying stopped, logos redrawn: all OK')
} finally {
  for (const id of made) await sql`DELETE FROM businesses WHERE id = ${id}`
  await sql`DELETE FROM login_throttle WHERE key LIKE ${'%' + '203.0.113.%'} OR key LIKE ${'%192.0.2.%'} OR key LIKE ${'%198.51.100.%'} OR key LIKE ${'login:18687%'}`
  await sql.end()
}
