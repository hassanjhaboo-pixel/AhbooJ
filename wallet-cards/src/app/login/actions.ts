'use server'

import { redirect } from 'next/navigation'
import { endSession, logIn } from '@/lib/accounts'
import { clearAccountCookie, clientIp, readAccountCookie, setAccountCookie, homeFor } from '@/lib/session'
import type { FormState } from '@/components/StateForm'

const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const result = await logIn(text(form, 'phone'), text(form, 'password'), await clientIp())
  if (!result.ok) return { error: result.error }
  await setAccountCookie(result.token)
  redirect(homeFor(result.account.role))
}

export async function logoutAction(): Promise<void> {
  await endSession(await readAccountCookie())
  await clearAccountCookie()
  redirect('/login')
}
