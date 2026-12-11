// Business page and booking against a real database. Writes test rows and removes them.
// DATABASE_URL=postgres://... npm run test:booking
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { db } from '../src/lib/db.ts'
import { createBusiness, setPlanAndFee } from '../src/lib/businesses.ts'
import { addPhoto, addService, getPhoto, publicSite, saveBookingRules, saveHours, setExtras, siteFor, updateService } from '../src/lib/site.ts'
import { addOwnerBooking, bookingByToken, bookingMessage, bookingSite, calendarFile, cancelByCustomer, requestBooking, setBookingStatus, slotsOn, waitingBookings } from '../src/lib/booking.ts'
import { addDays, localYmd, timeLabel, zonedTime } from '../src/lib/booktime.ts'

const sql = db()
const n = Date.now().toString().slice(-6)
const phone = (k: number) => `18687${100000 + ((Number(n) * 10 + k) % 900000)}`
const made: string[] = []
const base = {
  kind: 'beauty', plan: 'starter', status: 'active', stampsNeeded: '6', rewardText: 'A free cut', midStamp: '', midReward: '',
  headStart: '0', bgColor: '#18191b', fgColor: '#f4f1ea', labelColor: '#c7a158', slug: '', ownerName: 'Owner', trialDays: '30',
}
const everyDay = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].flatMap((d) => [[`open_${d}`, 'yes'], [`opens_${d}`, '09:00'], [`closes_${d}`, '17:00']]))

try {
  const a = await createBusiness({ ...base, name: `Fade Room ${n}`, ownerPhone: phone(1) })
  const other = await createBusiness({ ...base, name: `Other ${n}`, ownerPhone: phone(2) })
  assert.ok(a.ok && other.ok); made.push(a.businessId, other.businessId)
  const slug = (await siteFor(a.businessId))!.business.slug

  assert.equal(await publicSite(slug), null, 'no page until it is switched on')
  await setExtras(a.businessId, false, true)
  let site = (await siteFor(a.businessId))!
  assert.ok(site.business.page_on && site.business.booking_on, 'booking turns the page on too')

  assert.ok((await addService(a.businessId, { name: 'Skin fade', minutes: '60', price: '150', price_from: 'no' })).ok)
  assert.equal((await addService(a.businessId, { name: '', minutes: '60' })).ok, false)
  assert.ok((await saveHours(a.businessId, everyDay)).ok)
  assert.equal((await saveHours(a.businessId, { open_1: 'yes', opens_1: '17:00', closes_1: '09:00' })).ok, false, 'closing before opening is refused')
  assert.ok((await saveBookingRules(a.businessId, { booking_capacity: '1', booking_step: '30', booking_lead_hours: '0', booking_days: '30', deposit_note: 'TT$50 deposit holds your spot.', payment_url: '' })).ok)
  assert.equal((await saveBookingRules(a.businessId, { booking_capacity: '1', booking_step: '30', booking_lead_hours: '0', booking_days: '30', payment_url: 'javascript:alert(1)' })).ok, false)

  site = (await bookingSite(slug))!
  const svc = site.services[0]
  const day = addDays(localYmd(new Date()), 2)
  const slots = await slotsOn(site, svc.minutes, day)
  assert.equal(slots.length, 15, '9:00 to 16:00 every half hour for a 1-hour service')
  const ten = zonedTime(day, 600)
  const req = (k: number, start = ten, extra: Partial<Parameters<typeof requestBooking>[0]> = {}) =>
    requestBooking({ slug, serviceId: svc.id, start: start.toISOString(), name: `Client ${k}`, phone: phone(10 + k), note: '', ip: `10.9.${n.slice(-2)}.${k}`, trap: '', ...extra })

  const first = await req(1)
  assert.ok(first.ok, JSON.stringify(first))
  const view = (await bookingByToken(first.token))!
  assert.equal(view.booking.status, 'requested')
  assert.equal(timeLabel(view.booking.starts_at), '10:00am')
  assert.match((await req(2)) .ok ? '' : 'taken', /taken/, 'the same time cannot be booked twice with one chair')
  assert.equal((await req(3, ten, { trap: 'http://spam' })).ok, false, 'bots filling the hidden box are refused')
  assert.equal((await req(4, new Date(ten.getTime() + 7 * 60000))).ok, false, 'only real slot times')
  assert.equal((await req(5, zonedTime(day, 16 * 60 + 30))).ok, false, 'cannot run past closing')

  // Five people try the last spot at once: exactly one gets it.
  const eleven = zonedTime(day, 660)
  const race = await Promise.all([20, 21, 22, 23, 24].map((k) => req(k, eleven)))
  assert.equal(race.filter((r) => r.ok).length, 1, 'one winner in a race')

  // One number cannot hold more than 3 upcoming bookings.
  const greedy = (h: number) => req(30, zonedTime(day, h * 60), { ip: `10.8.${n.slice(-2)}.${h}` })
  for (const h of [12, 13, 14]) assert.ok((await greedy(h)).ok)
  assert.equal((await greedy(15)).ok, false)

  // The owner's side
  assert.equal((await waitingBookings(a.businessId)).length, 5)
  assert.equal((await setBookingStatus(other.businessId, view.booking.id, 'confirmed')).ok, false, 'another business cannot touch it')
  const ok = await setBookingStatus(a.businessId, view.booking.id, 'confirmed')
  assert.ok(ok.ok)
  assert.equal((await setBookingStatus(a.businessId, view.booking.id, 'confirmed')).ok, false, 'already confirmed')
  const msg = bookingMessage('confirmed', ok.booking, site.business, 'https://x.test/bk/abc')
  assert.match(msg, /Skin fade at Fade Room .* is confirmed for .* at 10:00am/)
  assert.match(msg, /TT\$50 deposit/)
  const ics = calendarFile(ok.booking, site.business, 'https://x.test/bk/abc')
  assert.match(ics, /BEGIN:VEVENT[\s\S]*TRIGGER:-PT2H[\s\S]*END:VCALENDAR/)

  assert.ok((await cancelByCustomer(first.token)).ok, 'customer can cancel days ahead')
  assert.equal((await cancelByCustomer(first.token)).ok, false, 'but only once')
  assert.ok((await req(2)).ok, 'the freed time can be booked again')

  assert.ok((await addOwnerBooking(a.businessId, { service_id: svc.id, name: 'Walk In', phone: phone(40), date: day, time: '08:00' })).ok, 'owner can book outside hours')
  assert.equal((await addOwnerBooking(a.businessId, { service_id: svc.id, name: 'X', phone: phone(41), date: 'nope', time: '08:00' })).ok, false)
  assert.equal((await updateService(other.businessId, { id: svc.id, name: 'Hacked', minutes: '5' })).ok, false, 'another business cannot edit services')

  // Photos: redrawn, capped, and only public while the page is on.
  const noise = Buffer.from(Array.from({ length: 200 * 200 * 3 }, (_, i) => (i * 131) % 256))
  const jpg = await sharp(noise, { raw: { width: 200, height: 200, channels: 3 } }).jpeg().toBuffer()
  for (let i = 0; i < 8; i++) assert.ok((await addPhoto(a.businessId, jpg)).ok)
  assert.equal((await addPhoto(a.businessId, jpg)).ok, false, 'at most 8')
  const photoId = (await siteFor(a.businessId))!.photos[0]
  assert.ok(await getPhoto(photoId))
  await setExtras(a.businessId, false, false)
  assert.equal(await getPhoto(photoId), null, 'hidden when the page is off')
  assert.equal(await bookingSite(slug), null)

  // Plans: a new plan brings its extras; re-saving the same plan keeps hand-made changes.
  assert.ok((await setPlanAndFee(other.businessId, 'pro', '550')).ok)
  let o = (await siteFor(other.businessId))!.business
  assert.ok(o.page_on && o.booking_on, 'Pro switches on page and booking')
  await setExtras(other.businessId, true, false)
  assert.ok((await setPlanAndFee(other.businessId, 'pro', '500')).ok)
  o = (await siteFor(other.businessId))!.business
  assert.ok(o.page_on && !o.booking_on, 'same plan, new price: extras left alone')
  assert.ok((await setPlanAndFee(other.businessId, 'starter', '300')).ok)
  o = (await siteFor(other.businessId))!.business
  assert.ok(!o.page_on && !o.booking_on, 'Starter has no extras')
  assert.equal((await setPlanAndFee(other.businessId, 'gold', '1')).ok, false)

  console.log('booking: page switch, services, hours, rules, free slots, one winner in a race, 3-booking cap, bot trap, owner confirm, isolation, cancel, calendar file, photos, plan extras: all OK')
} finally {
  for (const id of made) await sql`DELETE FROM businesses WHERE id = ${id}`
  await sql`DELETE FROM login_throttle WHERE key LIKE 'book:10.%'`
  await sql.end()
}
