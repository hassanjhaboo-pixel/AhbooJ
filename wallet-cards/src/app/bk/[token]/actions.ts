'use server'

import { revalidatePath } from 'next/cache'
import { cancelByCustomer } from '@/lib/booking'
import type { FormState } from '@/components/StateForm'

export async function cancelAction(token: string, _prev: FormState): Promise<FormState> {
  const r = await cancelByCustomer(token)
  if (!r.ok) return { error: r.error }
  revalidatePath(`/bk/${token}`)
  return { error: null, message: 'Cancelled. Thanks for letting them know.' }
}
