'use server'

import { redirect } from 'next/navigation'
import { redeemPairing } from '@/lib/devices'
import { setDeviceCookie } from '@/lib/session'
import type { FormState } from '@/components/StateForm'

export async function pairAction(token: string, _prev: FormState, form: FormData): Promise<FormState> {
  const label = typeof form.get('label') === 'string' ? (form.get('label') as string) : ''
  const r = await redeemPairing(token, label)
  if (!r.ok) return { error: r.error }
  await setDeviceCookie(r.deviceToken)
  redirect(`/counter/${r.slug}`)
}
