'use server'

import { redirect } from 'next/navigation'
import { redeemInvite } from '@/lib/accounts'
import { setAccountCookie } from '@/lib/session'
import type { FormState } from '@/components/StateForm'

const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

export async function setPasswordAction(token: string, _prev: FormState, form: FormData): Promise<FormState> {
  const password = text(form, 'password')
  if (password !== text(form, 'confirm')) return { error: 'The two passwords do not match.' }
  const result = await redeemInvite(token, password)
  if (!result.ok) return { error: result.error }
  await setAccountCookie(result.token)
  redirect(result.account.role === 'operator' ? '/admin' : '/owner')
}
