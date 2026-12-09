// Loyalty card data access. Server-only: uses the service-role key, because the
// loyalty tables are closed to the anon key (see database/migrations/v4_loyalty_cards.sql).
// Never import this from a 'use client' file.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import { headers } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'

export type LoyaltySettings = {
  business_name: string
  stamps_needed: number
  reward_text: string
  min_spend: number
  referral_bonus: number
  rebook_days: number
  lapsed_days: number
  whatsapp_number: string | null
  reminder_template: string
  staff_pin_hash: string | null
}

export type LoyaltyCard = {
  id: string
  customer_id: string
  phone: string
  display_name: string
  token: string
  referral_code: string
  referred_by_card: string | null
  referral_paid: boolean
  consent_at: string | null
  created_at: string
}

export type StampRow = {
  id: string
  card_id: string
  kind: 'stamp' | 'referral_bonus' | 'redeem' | 'void'
  delta: number
  amount: number | null
  note: string | null
  created_at: string
}

export const STAFF_COOKIE = 'ahb_staff'

export function db() {
  return createAdminClient()
}

// ---------- settings ----------

export async function getSettings(): Promise<LoyaltySettings> {
  const { data, error } = await db().from('loyalty_settings').select('*').eq('id', 1).single()
  if (error || !data) {
    const msg = error?.message ?? 'no settings row'
    if (/does not exist|schema cache|no settings row/i.test(msg)) {
      throw new Error('Loyalty tables missing. Run database/migrations/v4_loyalty_cards.sql in Supabase.')
    }
    throw new Error(`Could not load loyalty settings: ${msg}. Check SUPABASE_SERVICE_ROLE_KEY is set.`)
  }
  return { ...data, min_spend: Number(data.min_spend) } as LoyaltySettings
}

// ---------- phone numbers ----------

// Trinidad and Tobago numbers: 7 local digits, area code 868, country code 1.
// Returns digits only (18685551234) or null if it can't be a phone number.
export function normalizePhone(input: string): string | null {
  const d = input.replace(/\D/g, '')
  if (d.length === 7) return '1868' + d
  if (d.length === 10 && d.startsWith('868')) return '1' + d
  if (d.length === 11 && d.startsWith('1')) return d
  if (d.length >= 8 && d.length <= 15) return d
  return null
}

export function formatPhone(digits: string): string {
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`
  }
  return '+' + digits
}

// ---------- tokens and PINs ----------

export function newToken(bytes = 18): string {
  return randomBytes(bytes).toString('base64url')
}

export function newReferralCode(name: string): string {
  const letters = name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'AHB'
  const digits = Array.from(randomBytes(3), b => (b % 10).toString()).join('')
  return letters + digits
}

export function hashPin(pin: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(pin, salt, 32).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPin(pin: string, stored: string | null): boolean {
  if (!stored) return false
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const test = scryptSync(pin, salt, 32)
  const real = Buffer.from(hash, 'hex')
  return real.length === test.length && timingSafeEqual(real, test)
}

// The staff cookie is an HMAC of the current PIN hash, so changing the PIN logs every device out.
export function staffSessionValue(pinHash: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
  return createHmac('sha256', secret).update('staff:' + pinHash).digest('base64url')
}

export function isStaffSession(cookieValue: string | undefined, pinHash: string | null): boolean {
  if (!cookieValue || !pinHash) return false
  const expected = Buffer.from(staffSessionValue(pinHash))
  const given = Buffer.from(cookieValue)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

// ---------- request helpers ----------

export async function siteOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}

export async function clientIp(): Promise<string> {
  const h = await headers()
  return (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || 'unknown'
}

// ---------- cards and stamps ----------

export async function getCardByToken(token: string): Promise<LoyaltyCard | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null
  const { data } = await db().from('loyalty_cards').select('*').eq('token', token).maybeSingle()
  return (data as LoyaltyCard | null) ?? null
}

export async function getCardByPhone(digits: string): Promise<LoyaltyCard | null> {
  const { data } = await db().from('loyalty_cards').select('*').eq('phone', digits).maybeSingle()
  return (data as LoyaltyCard | null) ?? null
}

export async function getStamps(cardId: string): Promise<StampRow[]> {
  const { data } = await db()
    .from('loyalty_stamps')
    .select('*')
    .eq('card_id', cardId)
    .order('created_at', { ascending: true })
  return (data as StampRow[] | null) ?? []
}

export function balanceOf(stamps: StampRow[]): number {
  return Math.max(0, stamps.reduce((sum, s) => sum + s.delta, 0))
}

export function lastPurchase(stamps: StampRow[]): string | null {
  const paid = stamps.filter(s => s.kind === 'stamp')
  return paid.length ? paid[paid.length - 1].created_at : null
}

export function fillTemplate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match
  )
}

export function waLink(phoneDigits: string | null, text: string): string {
  const base = phoneDigits ? `https://wa.me/${phoneDigits}` : 'https://wa.me/'
  return `${base}?text=${encodeURIComponent(text)}`
}
