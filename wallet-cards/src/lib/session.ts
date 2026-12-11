// Cookie glue between Next.js and the login code in accounts.ts.
import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ACCOUNT_DAYS, STAFF_HOURS, accountForToken, staffForToken, type Account, type StaffMember } from './accounts'

const ACCOUNT_COOKIE = 'wc_session'
const STAFF_COOKIE = 'wc_staff'

const base = {
  httpOnly: true,                                   // scripts on the page cannot read it
  secure: process.env.NODE_ENV === 'production',    // only sent over https when live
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

export async function currentStaff(businessId: string): Promise<StaffMember | null> {
  return staffForToken(await readStaffCookie(), businessId)
}

export const appUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
