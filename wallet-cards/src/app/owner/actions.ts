'use server'

import { revalidatePath } from 'next/cache'
import { addStaff, removeStaff } from '@/lib/accounts'
import { saveCardSetup } from '@/lib/cardsetup'
import { requireOwner } from '@/lib/session'
import type { FormState } from '@/components/StateForm'

const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

export async function addStaffAction(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner()
  const result = await addStaff(me.business_id, text(form, 'label'), text(form, 'pin'))
  if (!result.ok) return { error: result.error }
  revalidatePath('/owner')
  return { error: null, message: `${text(form, 'label').trim()} can now log in at the counter with that PIN.` }
}

export async function removeStaffAction(staffId: string): Promise<void> {
  const me = await requireOwner()
  await removeStaff(me.business_id, staffId)
  revalidatePath('/owner')
}

export async function saveCardAction(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner()
  const fields = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']))
  const result = await saveCardSetup(me.business_id, fields)
  if (!result.ok) return { error: result.error }
  revalidatePath('/owner', 'layout')
  return { error: null, message: 'Saved. Every customer’s card shows the change now.' }
}
