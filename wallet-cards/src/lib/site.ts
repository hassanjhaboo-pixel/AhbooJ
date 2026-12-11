// The business page and its parts: services, opening hours, photos, page text,
// and which extras a business has. Server code only, no Next.js imports.
// Every write takes the business id from the login, and every row it touches
// is matched on that id too, so one business can never change another's.
import sharp from 'sharp'
import { db } from './db.ts'
import { sniffImage } from './logos.ts'
import { toMinutes } from './booktime.ts'
import type { Business } from './cards.ts'

export type Service = { id: string; name: string; minutes: number; price: string | null; price_from: boolean; active: boolean }
export type Hours = { weekday: number; opens: string; closes: string }   // "09:00"
export type SiteBusiness = Business & {
  page_on: boolean; booking_on: boolean; tagline: string | null; about: string | null; review_url: string | null
  booking_capacity: number; booking_auto: boolean; booking_step: number; booking_lead_hours: number; booking_days: number
  deposit_note: string | null; payment_url: string | null
  specialties: string | null; why_us: string | null; directions: string | null; tiktok: string | null; facebook: string | null
}
export type Site = { business: SiteBusiness; services: Service[]; hours: Hours[]; photos: string[] }

type Result = { ok: true; message?: string } | { ok: false; error: string }
const https = (s: string) => { const t = s.trim(); return t === '' ? null : /^https:\/\/[^\s"<>]{3,500}$/.test(t) ? t : false }

export const PLAN_EXTRAS: Record<string, { page: boolean; booking: boolean }> = {
  starter: { page: false, booking: false }, founding: { page: false, booking: false },
  plus: { page: true, booking: false }, pro: { page: true, booking: true },
}

async function load(where: { id?: string; slug?: string }): Promise<Site | null> {
  const [b] = where.id
    ? await db()`SELECT * FROM businesses WHERE id = ${where.id}`
    : await db()`SELECT * FROM businesses WHERE slug = ${where.slug ?? ''}`
  if (!b) return null
  const [services, hours, photos] = await Promise.all([
    db()`SELECT id, name, minutes, price::text AS price, price_from, active FROM services WHERE business_id = ${b.id} ORDER BY position, name`,
    db()`SELECT weekday, to_char(opens, 'HH24:MI') AS opens, to_char(closes, 'HH24:MI') AS closes FROM business_hours WHERE business_id = ${b.id} ORDER BY weekday`,
    db()`SELECT id FROM business_photos WHERE business_id = ${b.id} ORDER BY position, created_at`,
  ])
  return {
    business: b as unknown as SiteBusiness,
    services: services as unknown as Service[],
    hours: hours as unknown as Hours[],
    photos: photos.map((p) => p.id as string),
  }
}

export const siteFor = (businessId: string) => load({ id: businessId })

// The public page: only while the page is switched on and the business is live or on trial.
export async function publicSite(slug: string): Promise<Site | null> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return null
  const s = await load({ slug })
  if (!s || !s.business.page_on || !['active', 'trial'].includes(s.business.status)) return null
  return { ...s, services: s.services.filter((x) => x.active) }
}

// ---------- Operator: which extras a business has ----------
export async function setExtras(businessId: string, page: boolean, booking: boolean): Promise<void> {
  await db()`UPDATE businesses SET page_on = ${page || booking}, booking_on = ${booking} WHERE id = ${businessId}`
}

// ---------- Page text ----------
export async function savePageText(businessId: string, f: Record<string, string>): Promise<Result> {
  const line = (k: string) => (f[k] ?? '').trim().replace(/\s+/g, ' ')
  const block = (k: string) => (f[k] ?? '').trim().replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n')
  const tagline = line('tagline'), about = block('about'), whyUs = block('why_us'), directions = line('directions')
  // "Known for": one per line or comma, at most 8, each up to 40 letters.
  const specialties = (f.specialties ?? '').split(/[\n,]+/).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)
  const tiktok = line('tiktok').replace(/^@/, '').replace(/^https?:\/\/(www\.)?tiktok\.com\/@?/i, '').replace(/[/?].*$/, '')
  const review = https(f.review_url ?? '')
  const facebook = https(f.facebook ?? '')
  if (tagline.length > 120) return { ok: false, error: 'Keep the one-line description under 120 characters.' }
  if (about.length > 800) return { ok: false, error: 'Keep the about text under 800 characters.' }
  if (whyUs.length > 500) return { ok: false, error: 'Keep "why clients choose you" under 500 characters.' }
  if (directions.length > 300) return { ok: false, error: 'Keep the directions under 300 characters.' }
  if (specialties.length > 8 || specialties.some((x) => x.length > 40)) return { ok: false, error: 'List up to 8 things you are known for, each short.' }
  if (tiktok && !/^[A-Za-z0-9._]{1,30}$/.test(tiktok)) return { ok: false, error: 'Check the TikTok name, e.g. glow.nails' }
  if (review === false) return { ok: false, error: 'The review link must start with https://' }
  if (facebook === false) return { ok: false, error: 'The Facebook link must start with https://' }
  await db()`
    UPDATE businesses SET tagline = ${tagline || null}, about = ${about || null}, review_url = ${review},
      why_us = ${whyUs || null}, directions = ${directions || null}, specialties = ${specialties.join('\n') || null},
      tiktok = ${tiktok || null}, facebook = ${facebook}
    WHERE id = ${businessId}`
  return { ok: true, message: 'Saved. The page shows it now.' }
}

// ---------- Services ----------
function readService(f: Record<string, string>): { name: string; minutes: number; price: number | null; from: boolean } | string {
  const name = (f.name ?? '').trim().replace(/\s+/g, ' ')
  const minutes = Number(f.minutes)
  const priceText = (f.price ?? '').replace(/[^0-9.]/g, '')
  const price = priceText === '' ? null : Number(priceText)
  if (!name || name.length > 60) return 'Type the service name (up to 60 letters).'
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 600) return 'Pick how long it takes.'
  if (price !== null && (!Number.isFinite(price) || price > 100000)) return 'Check the price.'
  return { name, minutes, price, from: f.price_from === 'yes' }
}

export async function addService(businessId: string, f: Record<string, string>): Promise<Result> {
  const s = readService(f)
  if (typeof s === 'string') return { ok: false, error: s }
  const [{ n }] = await db()`SELECT count(*)::int AS n FROM services WHERE business_id = ${businessId}`
  if (n >= 40) return { ok: false, error: 'That is the most services a page can list (40).' }
  await db()`INSERT INTO services (business_id, name, minutes, price, price_from, position) VALUES (${businessId}, ${s.name}, ${s.minutes}, ${s.price}, ${s.from}, ${n})`
  return { ok: true, message: `Added ${s.name}.` }
}

export async function updateService(businessId: string, f: Record<string, string>): Promise<Result> {
  const s = readService(f)
  if (typeof s === 'string') return { ok: false, error: s }
  const rows = await db()`
    UPDATE services SET name = ${s.name}, minutes = ${s.minutes}, price = ${s.price}, price_from = ${s.from}, active = ${f.active !== 'no'}
    WHERE id = ${uuid(f.id)} AND business_id = ${businessId} RETURNING 1`
  return rows.length ? { ok: true, message: 'Saved.' } : { ok: false, error: 'That service is gone. Reload the page.' }
}

export async function removeService(businessId: string, id: string): Promise<void> {
  await db()`DELETE FROM services WHERE id = ${uuid(id)} AND business_id = ${businessId}`
}

// A malformed id would make Postgres throw; this makes it match nothing instead.
const uuid = (s: string | undefined) => (/^[0-9a-f-]{36}$/.test(s ?? '') ? s! : '00000000-0000-0000-0000-000000000000')

// ---------- Opening hours ----------
export async function saveHours(businessId: string, f: Record<string, string>): Promise<Result> {
  const rows: { weekday: number; opens: string; closes: string }[] = []
  for (let d = 0; d < 7; d++) {
    if (f[`open_${d}`] !== 'yes') continue
    const o = toMinutes(f[`opens_${d}`] ?? ''), c = toMinutes(f[`closes_${d}`] ?? '')
    if (o === null || c === null || c <= o) return { ok: false, error: 'Each open day needs a closing time after its opening time.' }
    rows.push({ weekday: d, opens: f[`opens_${d}`].slice(0, 5), closes: f[`closes_${d}`].slice(0, 5) })
  }
  await db().begin(async (tx) => {
    await tx`DELETE FROM business_hours WHERE business_id = ${businessId}`
    for (const r of rows) await tx`INSERT INTO business_hours (business_id, weekday, opens, closes) VALUES (${businessId}, ${r.weekday}, ${r.opens}, ${r.closes})`
  })
  return { ok: true, message: 'Hours saved.' }
}

// ---------- Booking rules ----------
export async function saveBookingRules(businessId: string, f: Record<string, string>): Promise<Result> {
  const capacity = Number(f.booking_capacity), step = Number(f.booking_step), lead = Number(f.booking_lead_hours), days = Number(f.booking_days)
  const note = (f.deposit_note ?? '').trim()
  const pay = https(f.payment_url ?? '')
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 20) return { ok: false, error: 'Bookings at the same time: 1 to 20.' }
  if (![15, 30, 60].includes(step)) return { ok: false, error: 'Pick how often a booking can start.' }
  if (!Number.isInteger(lead) || lead < 0 || lead > 72) return { ok: false, error: 'Notice needed: 0 to 72 hours.' }
  if (!Number.isInteger(days) || days < 1 || days > 120) return { ok: false, error: 'How far ahead: 1 to 120 days.' }
  if (note.length > 300) return { ok: false, error: 'Keep the deposit note under 300 characters.' }
  if (pay === false) return { ok: false, error: 'The payment link must start with https://' }
  await db()`
    UPDATE businesses SET booking_capacity = ${capacity}, booking_step = ${step}, booking_lead_hours = ${lead}, booking_days = ${days},
      booking_auto = ${f.booking_auto === 'yes'}, deposit_note = ${note || null}, payment_url = ${pay}
    WHERE id = ${businessId}`
  return { ok: true, message: 'Booking rules saved.' }
}

// ---------- Photos ----------
export const PHOTO_MAX = 8
export async function addPhoto(businessId: string, bytes: Uint8Array): Promise<Result> {
  if (bytes.length < 100 || bytes.length > 1_000_000) return { ok: false, error: 'Pick a picture under 1 MB.' }
  if (!sniffImage(bytes)) return { ok: false, error: 'Use a PNG, JPG or WebP picture.' }
  let data: Buffer
  try {
    // Redrawn like logos: no hidden location or other data survives.
    data = await sharp(Buffer.from(bytes), { limitInputPixels: 40_000_000, failOn: 'error' })
      .rotate().resize(1400, 1400, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
  } catch { return { ok: false, error: 'That file could not be opened as a picture.' } }
  if (data.length > 600_000) return { ok: false, error: 'That picture is too detailed. Try another.' }
  const added = await db().begin(async (tx) => {
    await tx`SELECT 1 FROM businesses WHERE id = ${businessId} FOR UPDATE`
    const [{ n }] = await tx`SELECT count(*)::int AS n FROM business_photos WHERE business_id = ${businessId}`
    if (n >= PHOTO_MAX) return false
    await tx`INSERT INTO business_photos (business_id, mime, data, position) VALUES (${businessId}, 'image/webp', ${data}, ${n})`
    return true
  })
  return added ? { ok: true, message: 'Photo added.' } : { ok: false, error: `A page can show ${PHOTO_MAX} photos. Remove one first.` }
}

export async function removePhoto(businessId: string, id: string): Promise<void> {
  await db()`DELETE FROM business_photos WHERE id = ${uuid(id)} AND business_id = ${businessId}`
}

// Public: only photos of a business whose page is on.
export async function getPhoto(id: string): Promise<{ mime: string; data: Buffer } | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null
  const [r] = await db()`
    SELECT p.mime, p.data FROM business_photos p JOIN businesses b ON b.id = p.business_id
    WHERE p.id = ${id} AND b.page_on AND b.status IN ('active', 'trial')`
  return r ? { mime: r.mime as string, data: r.data as Buffer } : null
}

// Where "Book" goes: our own booking page when it is on, else the owner's own link.
export function bookingLinkFor(b: { slug: string; booking_url: string | null; booking_on?: boolean }, appUrl: string): string | null {
  if (b.booking_on) return `${appUrl}/p/${b.slug}/book`
  return b.booking_url && /^https:\/\/[^\s"<>]+$/.test(b.booking_url) ? b.booking_url : null
}
