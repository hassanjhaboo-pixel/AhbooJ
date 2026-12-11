'use server'

import { redirect } from 'next/navigation'
import { createOperator, isLocked, recordFailure, LOCKED_MESSAGE } from '@/lib/accounts'
import { sameText } from '@/lib/secrets'
import { setAccountCookie } from '@/lib/session'
import type { FormState } from '@/components/StateForm'

const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

export async function setupAction(_prev: FormState, form: FormData): Promise<FormState> {
  const expected = process.env.OPERATOR_SETUP_CODE ?? ''
  if (expected.length < 12) return { error: 'Setup is switched off. Add OPERATOR_SETUP_CODE (12 or more characters) in Vercel first.' }
  if (await isLocked('setup')) return { error: LOCKED_MESSAGE }
  if (!sameText(text(form, 'code'), expected)) {
    await recordFailure('setup')
    return { error: 'That setup code is wrong.' }
  }
  const result = await createOperator(text(form, 'name'), text(form, 'phone'), text(form, 'password'))
  if (!result.ok) return { error: result.error }
  await setAccountCookie(result.token)
  redirect('/admin')
}
