// Client profile: page details, private notes, the brand kit, and that one
// client's kit can never be reached or changed through another client.
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { db } from '../src/lib/db.ts'
import { createBusiness } from '../src/lib/businesses.ts'
import { savePageText, siteFor, setExtras, publicSite } from '../src/lib/site.ts'
import { addAsset, assetToLogo, assetToPhoto, getAsset, getProfile, listAssets, removeAsset, saveProfile, ASSET_MAX } from '../src/lib/profile.ts'

const sql = db()
const n = Date.now().toString().slice(-6)
const phone = (k: number) => `18687${100000 + ((Number(n) * 10 + k) % 900000)}`
const base = {
  kind: 'beauty', plan: 'starter', status: 'active', stampsNeeded: '6', rewardText: 'A free set', midStamp: '', midReward: '',
  headStart: '0', bgColor: '#18191b', fgColor: '#f4f1ea', labelColor: '#c7a158', slug: '', ownerName: 'Owner', trialDays: '30',
}
const made: string[] = []
try {
  const a = await createBusiness({ ...base, name: `Kit Shop ${n}`, ownerPhone: phone(1) })
  const other = await createBusiness({ ...base, name: `Kit Other ${n}`, ownerPhone: phone(2) })
  assert.ok(a.ok && other.ok); made.push(a.businessId, other.businessId)
  const id = a.businessId

  // Page details
  const page = { tagline: 'Gel sets in Chaguanas', about: 'Started at home in 2019.', specialties: 'Gel sets\nNail art, Bridal nails',
    why_us: 'Sets last three weeks.', directions: 'Upstairs by the pharmacy.', tiktok: 'https://www.tiktok.com/@glow.nails?lang=en', facebook: 'https://facebook.com/glow', review_url: '' }
  assert.ok((await savePageText(id, page)).ok)
  const b = (await siteFor(id))!.business
  assert.equal(b.specialties, 'Gel sets\nNail art\nBridal nails', 'one per line or comma')
  assert.equal(b.tiktok, 'glow.nails', 'a pasted TikTok link becomes the name')
  assert.equal((await savePageText(id, { ...page, facebook: 'javascript:alert(1)' })).ok, false)
  assert.equal((await savePageText(id, { ...page, specialties: 'a\nb\nc\nd\ne\nf\ng\nh\ni' })).ok, false, 'at most 8')
  assert.equal((await savePageText(id, { ...page, tiktok: 'bad name!' })).ok, false)
  await setExtras(id, true, false)
  assert.equal((await publicSite((await siteFor(id))!.business.slug))!.business.why_us, 'Sets last three weeks.')

  // Private notes
  assert.ok((await saveProfile(id, { audience: 'Young professionals', voice: 'Warm, no slang', fonts: '', goals: 'Fill Tuesdays', notes: 'Deal: first month free' })).ok)
  assert.equal((await getProfile(id)).goals, 'Fill Tuesdays')
  assert.equal((await getProfile(other.businessId)).goals, null, 'notes stay with their client')
  assert.equal((await saveProfile(id, { notes: 'x'.repeat(2001) })).ok, false)

  // Brand kit
  const noise = (w: number, h: number) => Buffer.from(Array.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? (i % 7 ? 255 : 0) : (i * 131) % 256)))
  const png = await sharp(noise(300, 200), { raw: { width: 300, height: 200, channels: 4 } }).png().toBuffer()
  const jpg = await sharp(noise(400, 400), { raw: { width: 400, height: 400, channels: 4 } }).removeAlpha().jpeg().toBuffer()
  assert.ok((await addAsset(id, png, 'Main logo.png')).ok)
  assert.ok((await addAsset(id, jpg, 'Shop front <script>.jpg')).ok)
  assert.equal((await addAsset(id, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'.padEnd(200)), 'logo.svg')).ok, false, 'SVG refused')
  const kit = await listAssets(id)
  assert.equal(kit.length, 2)
  const logo = kit.find((x) => x.label === 'Main logo')!, front = kit.find((x) => x.label.startsWith('Shop front'))!
  assert.equal(logo.mime, 'image/png', 'PNG stays PNG')
  assert.equal(front.mime, 'image/webp')
  assert.ok(!front.label.includes('<'), 'labels are cleaned')
  assert.deepEqual([logo.width, logo.height], [300, 200])

  // Another client cannot use, copy or delete this kit
  assert.equal((await assetToLogo(other.businessId, logo.id)).ok, false)
  assert.equal((await assetToPhoto(other.businessId, front.id)).ok, false)
  await removeAsset(other.businessId, logo.id)
  assert.equal((await listAssets(id)).length, 2, 'not removed through another client')

  // One tap to the card logo and the page photos
  assert.ok((await assetToLogo(id, logo.id)).ok)
  assert.ok((await siteFor(id))!.business.logo_version)
  assert.ok((await assetToPhoto(id, front.id)).ok)
  assert.equal((await siteFor(id))!.photos.length, 1)
  assert.ok(await getAsset(front.id), 'the kit keeps its own copy')
  await removeAsset(id, front.id)
  assert.equal((await siteFor(id))!.photos.length, 1, 'removing from the kit leaves the page photo')

  // The cap holds
  for (let i = (await listAssets(id)).length; i < ASSET_MAX; i++) assert.ok((await addAsset(id, png, `Extra ${i}`)).ok)
  assert.equal((await addAsset(id, png, 'One too many')).ok, false)

  console.log('client profile: page details, link cleaning, private notes, brand kit, PNG kept, SVG refused, isolation, logo and photo in one tap, cap: all OK')
} finally {
  for (const id of made) await sql`DELETE FROM businesses WHERE id = ${id}`
  await sql.end()
}
