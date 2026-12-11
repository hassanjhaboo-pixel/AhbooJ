// Cookie glue between Next.js and the login code in accounts.ts.
import 'server-only'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { ACCOUNT_DAYS, STAFF_HOURS, accountForToken, staffForToken, type Account, type StaffMember } from './accounts'
import { deviceAllowed } from './devices'

// When live, the __Host- prefix makes the browser refuse these cookies unless
// they are https-only, for this exact site, and not set by any subdomain.
const live = process.env.NODE_ENV === 'production'
const ACCOUNT_COOKIE = live ? '__Host-wc_session' : 'wc_session'
const STAFF_COOKIE = live ? '__Host-wc_staff' : 'wc_staff'
const DEVICE_COOKIE = live ? '__Host-wc_counter' : 'wc_counter'

const base = {
  httpOnly: true,                                   // scripts on the page cannot read it
  secure: live,                                     // only sent over https when live
  sameSite: 'lax' as const,
  path: '/',
}

export async function setAccountCookie(token: string) {
  ;(await cookies()).set(ACCOUNT_COOKIE, token, { ...base, maxAge: ACCOUNT_DAYS * 86400 })
}
export async function readAccountCookie() {
  return (await cookies()).get(ACCOUNT_COOKIE)?.value
}
export async function clearAccountCookie() {
  ;(await cookies()).delete(ACCOUNT_COOKIE)
}

export async function setStaffCookie(token: string) {
  ;(await cookies()).set(STAFF_COOKIE, token, { ...base, maxAge: STAFF_HOURS * 3600 })
}
export async function readStaffCookie() {
  return (await cookies()).get(STAFF_COOKIE)?.value
}
export async function clearStaffCookie() {
  ;(await cookies()).delete(STAFF_COOKIE)
}

// A counter device stays paired for 400 days (the longest browsers keep a cookie).
export async function setDeviceCookie(token: string) {
  ;(await cookies()).set(DEVICE_COOKIE, token, { ...base, maxAge: 400 * 86400 })
}
export async function readDeviceCookie() {
  return (await cookies()).get(DEVICE_COOKIE)?.value
}

// The visitor's address, for rate limits. On Vercel this header is written by
// Vercel itself and cannot be faked by the visitor.
export async function clientIp(): Promise<string> {
  const h = await headers()
  return (h.get('x-vercel-forwarded-for') ?? h.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
}

export async function currentAccount(): Promise<Account | null> {
  return accountForToken(await readAccountCookie())
}

export async function requireOperator(): Promise<Account> {
  const a = await currentAccount()
  if (!a || a.role !== 'operator') redirect('/login')
  return a
}

export async function requireOwner(): Promise<Account & { business_id: string }> {
  const a = await currentAccount()
  if (!a || a.role !== 'owner' || !a.business_id) redirect('/login')
  return a as Account & { business_id: string }
}

export async function requireContractor(): Promise<Account & { contractor_id: string }> {
  const a = await currentAccount()
  if (!a || a.role !== 'contractor' || !a.contractor_id) redirect('/login')
  return a as Account & { contractor_id: string }
}

// Where each kind of login lands.
export function homeFor(role: Account['role']): string {
  return role === 'operator' ? '/admin' : role === 'contractor' ? '/partner' : '/owner'
}

// Is this phone or tablet an approved counter screen for the business?
export async function onCounterDevice(businessId: string): Promise<boolean> {
  return deviceAllowed(await readDeviceCookie(), businessId)
}

// Staff are only logged in on an approved device: a staff cookie copied to
// another phone or computer does nothing.
export async function currentStaff(businessId: string): Promise<StaffMember | null> {
  if (!(await onCounterDevice(businessId))) return null
  return staffForToken(await readStaffCookie(), businessId)
}

export const appUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
