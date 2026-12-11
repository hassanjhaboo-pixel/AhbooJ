// Online booking: free times, requests, the owner's diary and the messages that
// go with them. Server code only, no Next.js imports.
import { db } from './db.ts'
import { newToken, normalizePhone } from './codes.ts'
import { underLimit } from './limits.ts'
import { addDays, dayLabel, freeSlots, isYmd, localYmd, longDay, timeLabel, toMinutes, weekdayOf, zonedTime, type Busy } from './booktime.ts'
import { publicSite, type Site, type SiteBusiness } from './site.ts'

export type BookingStatus = 'requested' | 'confirmed' | 'declined' | 'cancelled' | 'done' | 'no_show'
export type Booking = {
  id: string; business_id: string; service_name: string; minutes: number; customer_name: string; phone: string; note: string | null
  starts_at: Date; ends_at: Date; status: BookingStatus; source: 'online' | 'owner'; token: string; created_at: Date
}
export const STATUS_LABEL: Record<BookingStatus, string> = {
  requested: 'Waiting for you', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled', done: 'Done', no_show: 'No-show',
}
const OPEN = ['requested', 'confirmed']

// The booking page: only when booking is switched on.
export async function bookingSite(slug: string): Promise<Site | null> {
  const s = await publicSite(slug)
  return s && s.business.booking_on ? s : null
}

async function busyBetween(businessId: string, from: Date, to: Date, tx = db()): Promise<Busy[]> {
  const rows = await tx`
    SELECT starts_at, ends_at FROM bookings
    WHERE business_id = ${businessId} AND status IN ('requested', 'confirmed') AND starts_at < ${to} AND ends_at > ${from}`
  return rows.map((r) => ({ start: r.starts_at as Date, end: r.ends_at as Date }))
}

function hoursFor(site: Site, ymd: string) {
  const h = site.hours.find((x) => x.weekday === weekdayOf(ymd))
  return h ? { opens: toMinutes(h.opens)!, closes: toMinutes(h.closes)! } : null
}

// The days a customer can pick from, and which have any free time at all.
export async function bookableDays(site: Site, minutes: number, now = new Date()): Promise<{ ymd: string; free: number }[]> {
  const b = site.business
  const first = localYmd(now), last = addDays(first, b.booking_days - 1)
  const busy = await busyBetween(b.id, zonedTime(first, 0), zonedTime(addDays(last, 1), 0))
  const out: { ymd: string; free: number }[] = []
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const free = freeSlots({ ymd: d, hours: hoursFor(site, d), step: b.booking_step, minutes, now, leadHours: b.booking_lead_hours, capacity: b.booking_capacity, busy }).length
    if (hoursFor(site, d)) out.push({ ymd: d, free })
  }
  return out
}

export async function slotsOn(site: Site, minutes: number, ymd: string, now = new Date(), tx = db()): Promise<Date[]> {
  const b = site.business
  const first = localYmd(now)
  if (!isYmd(ymd) || ymd < first || ymd > addDays(first, b.booking_days - 1)) return []
  const busy = await busyBetween(b.id, zonedTime(ymd, 0), zonedTime(addDays(ymd, 1), 0), tx)
  return freeSlots({ ymd, hours: hoursFor(site, ymd), step: b.booking_step, minutes, now, leadHours: b.booking_lead_hours, capacity: b.booking_capacity, busy })
}

// ---------- A customer asks for a time ----------
export type RequestInput = { slug: string; serviceId: string; start: string; name: string; phone: string; note: string; ip: string; trap: string }
export async function requestBooking(x: RequestInput): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  // A hidden field people never see. Bots that fill every box fill it too.
  if (x.trap) return { ok: false, error: 'Something went wrong. Please try again.' }
  const site = await bookingSite(x.slug)
  if (!site) return { ok: false, error: 'This business is not taking online bookings right now.' }
  const service = site.services.find((s) => s.id === x.serviceId)
  if (!service) return { ok: false, error: 'Pick a service.' }
  const name = x.name.trim().replace(/\s+/g, ' ')
  if (!name || name.length > 60) return { ok: false, error: 'Please type your name.' }
  const phone = normalizePhone(x.phone)
  if (!phone) return { ok: false, error: 'Please check your WhatsApp number.' }
  const note = x.note.trim().slice(0, 300)
  const start = new Date(x.start)
  if (Number.isNaN(start.getTime())) return { ok: false, error: 'Pick a time.' }
  if (!(await underLimit(`book:${x.ip}`, 8, 60))) return { ok: false, error: 'Too many bookings from this phone in the last hour. Please message the business instead.' }

  const b = site.business
  const token = newToken()
  const result = await db().begin(async (tx) => {
    // One booking at a time per business, so two people cannot take the last spot together.
    await tx`SELECT pg_advisory_xact_lock(hashtext(${'book:' + b.id}))`
    const [{ open }] = await tx`
      SELECT count(*)::int AS open FROM bookings
      WHERE business_id = ${b.id} AND phone = ${phone} AND status IN ('requested', 'confirmed') AND starts_at > now()`
    if (open >= 3) return 'You already have 3 bookings coming up here. Message the business to change one.'
    const ymd = localYmd(start)
    const free = await slotsOn(site, service.minutes, ymd, new Date(), tx as unknown as ReturnType<typeof db>)
    if (!free.some((s) => s.getTime() === start.getTime())) return 'Sorry, that time was just taken. Please pick another.'
    await tx`
      INSERT INTO bookings (business_id, service_id, service_name, minutes, customer_name, phone, note, starts_at, ends_at, status, token)
      VALUES (${b.id}, ${service.id}, ${service.name}, ${service.minutes}, ${name}, ${phone}, ${note || null},
              ${start}, ${new Date(start.getTime() + service.minutes * 60000)}, ${b.booking_auto ? 'confirmed' : 'requested'}, ${token})`
    return null
  })
  return result ? { ok: false, error: result } : { ok: true, token }
}

// ---------- The customer's own link ----------
export type BookingView = { booking: Booking; business: SiteBusiness }
export async function bookingByToken(token: string): Promise<BookingView | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null
  const [r] = await db()`
    SELECT row_to_json(k.*) AS booking, row_to_json(b.*) AS business
    FROM bookings k JOIN businesses b ON b.id = k.business_id WHERE k.token = ${token}`
  if (!r) return null
  const booking = r.booking as Booking
  booking.starts_at = new Date(booking.starts_at); booking.ends_at = new Date(booking.ends_at)
  return { booking, business: r.business as SiteBusiness }
}

export const CUSTOMER_CANCEL_HOURS = 2
export async function cancelByCustomer(token: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const rows = await db()`
    UPDATE bookings SET status = 'cancelled', updated_at = now()
    WHERE token = ${token} AND status IN ('requested', 'confirmed') AND starts_at > now() + make_interval(hours => ${CUSTOMER_CANCEL_HOURS})
    RETURNING 1`
  return rows.length ? { ok: true } : { ok: false, error: `This booking can no longer be cancelled here. Message the business instead.` }
}

// ---------- The owner's diary ----------
export async function listBookings(businessId: string, from: Date, to: Date): Promise<Booking[]> {
  const rows = await db()`
    SELECT * FROM bookings WHERE business_id = ${businessId} AND starts_at >= ${from} AND starts_at < ${to} ORDER BY starts_at`
  return rows as unknown as Booking[]
}
export async function waitingBookings(businessId: string): Promise<Booking[]> {
  const rows = await db()`SELECT * FROM bookings WHERE business_id = ${businessId} AND status = 'requested' AND starts_at > now() ORDER BY starts_at`
  return rows as unknown as Booking[]
}
// Confirmed bookings that have ended and still need marking as done or no-show.
export async function unmarkedBookings(businessId: string): Promise<Booking[]> {
  const rows = await db()`
    SELECT * FROM bookings WHERE business_id = ${businessId} AND status = 'confirmed' AND ends_at < now() AND ends_at > now() - interval '14 days'
    ORDER BY starts_at`
  return rows as unknown as Booking[]
}
export async function waitingCount(businessId: string): Promise<number> {
  const [r] = await db()`SELECT count(*)::int AS n FROM bookings WHERE business_id = ${businessId} AND status = 'requested' AND starts_at > now()`
  return r.n as number
}

// Which changes make sense from each state.
const NEXT: Record<BookingStatus, BookingStatus[]> = {
  requested: ['confirmed', 'declined'], confirmed: ['cancelled', 'done', 'no_show'],
  declined: [], cancelled: [], done: ['no_show'], no_show: ['done'],
}
export async function setBookingStatus(businessId: string, id: string, status: string): Promise<{ ok: true; booking: Booking } | { ok: false; error: string }> {
  if (!/^[0-9a-f-]{36}$/.test(id) || !(status in STATUS_LABEL)) return { ok: false, error: 'That did not work. Reload the page.' }
  const [cur] = await db()`SELECT status FROM bookings WHERE id = ${id} AND business_id = ${businessId}`
  if (!cur) return { ok: false, error: 'That booking is gone. Reload the page.' }
  if (!NEXT[cur.status as BookingStatus].includes(status as BookingStatus)) return { ok: false, error: `It is already ${STATUS_LABEL[cur.status as BookingStatus].toLowerCase()}.` }
  const [b] = await db()`UPDATE bookings SET status = ${status}, updated_at = now() WHERE id = ${id} AND business_id = ${businessId} RETURNING *`
  return { ok: true, booking: b as unknown as Booking }
}

// A booking taken by phone or WhatsApp, added by the owner. It skips the
// opening-hours check (the owner decides) but still needs a real time and service.
export async function addOwnerBooking(businessId: string, f: Record<string, string>): Promise<{ ok: true } | { ok: false; error: string }> {
  const [svc] = await db()`SELECT id, name, minutes FROM services WHERE id = ${/^[0-9a-f-]{36}$/.test(f.service_id ?? '') ? f.service_id : '00000000-0000-0000-0000-000000000000'} AND business_id = ${businessId}`
  if (!svc) return { ok: false, error: 'Pick a service.' }
  const name = (f.name ?? '').trim().replace(/\s+/g, ' ')
  const phone = normalizePhone(f.phone ?? '')
  const min = toMinutes(f.time ?? '')
  if (!name || name.length > 60) return { ok: false, error: 'Type their name.' }
  if (!phone) return { ok: false, error: 'Check their WhatsApp number.' }
  if (!isYmd(f.date ?? '') || min === null) return { ok: false, error: 'Pick a date and time.' }
  const start = zonedTime(f.date, min)
  await db()`
    INSERT INTO bookings (business_id, service_id, service_name, minutes, customer_name, phone, note, starts_at, ends_at, status, source, token)
    VALUES (${businessId}, ${svc.id}, ${svc.name}, ${svc.minutes}, ${name}, ${phone}, ${(f.note ?? '').trim().slice(0, 300) || null},
            ${start}, ${new Date(start.getTime() + (svc.minutes as number) * 60000)}, 'confirmed', 'owner', ${newToken()})`
  return { ok: true }
}

// ---------- Words ----------
export const when = (k: Pick<Booking, 'starts_at'>) => `${longDay(new Date(k.starts_at))} at ${timeLabel(new Date(k.starts_at))}`
export const shortWhen = (k: Pick<Booking, 'starts_at'>) => `${dayLabel(new Date(k.starts_at))}, ${timeLabel(new Date(k.starts_at))}`

export type BookingMessage = 'confirmed' | 'declined' | 'reminder' | 'cancelled'
export function bookingMessage(kind: BookingMessage, k: Booking, b: Pick<SiteBusiness, 'name' | 'address' | 'deposit_note' | 'payment_url'>, link: string): string {
  const first = k.customer_name.split(' ')[0]
  const lines: string[] = []
  if (kind === 'confirmed') {
    lines.push(`Hi ${first}, your ${k.service_name} at ${b.name} is confirmed for ${when(k)}.`)
    if (b.address) lines.push(`We're at ${b.address}.`)
    if (b.deposit_note) lines.push(b.deposit_note)
    if (b.payment_url) lines.push(`Pay here: ${b.payment_url}`)
    lines.push(`Your booking: ${link}`)
  } else if (kind === 'reminder') {
    lines.push(`Hi ${first}, a reminder of your ${k.service_name} at ${b.name}, ${when(k)}.`, `If you can't make it, reply here so we can give the time to someone else.`, `Your booking: ${link}`)
  } else if (kind === 'declined') {
    lines.push(`Hi ${first}, sorry, we can't do ${when(k)} for your ${k.service_name}. Reply here and we'll find you another time.`)
  } else {
    lines.push(`Hi ${first}, your ${k.service_name} at ${b.name} on ${when(k)} has been cancelled. Reply here if you'd like a new time.`)
  }
  return lines.join('\n')
}

// A calendar file, so the booking sits in the customer's own calendar with a
// reminder two hours before. Free, and no text messages needed.
export function calendarFile(k: Booking, b: Pick<SiteBusiness, 'name' | 'address'>, link: string): string {
  const stamp = (d: Date) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => '\\' + c).replace(/\r?\n/g, '\\n')
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//wallet-cards//booking//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${k.id}@wallet-cards`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(k.starts_at)}`, `DTEND:${stamp(k.ends_at)}`,
    `SUMMARY:${esc(`${k.service_name} at ${b.name}`)}`, ...(b.address ? [`LOCATION:${esc(b.address)}`] : []), `DESCRIPTION:${esc(link)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT2H', `DESCRIPTION:${esc(`${k.service_name} at ${b.name}`)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n')
}
