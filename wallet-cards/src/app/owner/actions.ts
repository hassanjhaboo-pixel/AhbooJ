'use server'

import { logoUpload } from '@/lib/logoform'
import { createPairing, forgetDevices } from '@/lib/devices'
import { removeLogo } from '@/lib/logos'
import { revalidatePath } from 'next/cache'
import { addStaff, removeStaff } from '@/lib/accounts'
import { saveCardSetup } from '@/lib/cardsetup'
import { logMessage } from '@/lib/messages'
import type { MessageKind } from '@/lib/compose'
import { appUrl, requireOwner } from '@/lib/session'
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

// ---------- Counter screens ----------
export async function pairCounterAction(_prev: FormState): Promise<FormState> {
  const me = await requireOwner()
  const link = `${appUrl()}/counter/pair/${await createPairing(me.business_id)}`
  return {
    error: null,
    message: 'Open this link on the shop’s phone or tablet within 30 minutes. It works once. On this phone? Tap it now.',
    link,
    shareHref: `https://wa.me/?text=${encodeURIComponent(`Counter setup link (works once, for 30 minutes): ${link}`)}`,
  }
}

export async function forgetCountersAction(_prev: FormState): Promise<FormState> {
  const me = await requireOwner()
  const n = await forgetDevices(me.business_id)
  revalidatePath('/owner')
  return { error: null, message: `Removed ${n} counter screen${n === 1 ? '' : 's'}. Each one needs a new link to work again.` }
}
