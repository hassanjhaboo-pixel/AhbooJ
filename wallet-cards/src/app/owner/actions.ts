'use server'

import { logoUpload } from '@/lib/logoform'
import { removeLogo } from '@/lib/logos'
import { revalidatePath } from 'next/cache'
import { addStaff, removeStaff } from '@/lib/accounts'
import { saveCardSetup } from '@/lib/cardsetup'
import { logMessage } from '@/lib/messages'
import type { MessageKind } from '@/lib/compose'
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
  return { error: null, message: `Saved. Every customer’s card shows the change now.${result.warning ? ` Note: ${result.warning}` : ''}` }
}

// Called when the owner taps a WhatsApp button on her lists.
export async function logOwnerMessageAction(customerId: string, kind: MessageKind): Promise<void> {
  const me = await requireOwner()
  if (await logMessage(me.business_id, customerId, kind, me.name)) revalidatePath('/owner', 'layout')
}

// ---------- Logo ----------
export async function uploadLogoAction(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner()
  return logoUpload(me.business_id, form)
}

export async function removeLogoAction(_prev: FormState): Promise<FormState> {
  const me = await requireOwner()
  await removeLogo(me.business_id)
  revalidatePath('/', 'layout')
  return { error: null, message: 'Logo removed. The card shows the first letter of the name instead.' }
}
