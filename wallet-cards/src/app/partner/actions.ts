'use server'

import { revalidatePath } from 'next/cache'
import { endAllSessions } from '@/lib/accounts'
import { addLead, setLeadStage } from '@/lib/contractors'
import { readAccountCookie, requireContractor } from '@/lib/session'
import type { FormState } from '@/components/StateForm'

const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

export async function addLeadAction(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireContractor()
  const r = await addLead(me.contractor_id, {
    businessName: text(form, 'business_name'), phone: text(form, 'phone'), instagram: text(form, 'instagram'), area: text(form, 'area'), notes: text(form, 'notes'),
  })
  if (!r.ok) return { error: r.error }
  revalidatePath('/partner', 'layout')
  return { error: null, message: 'Saved. This business is yours for 30 days.' }
}

export async function leadStageAction(leadId: string, form: FormData): Promise<void> {
  const me = await requireContractor()
  await setLeadStage(leadId, text(form, 'stage'), me.contractor_id)
  revalidatePath('/partner', 'layout')
}

export async function logoutOtherDevicesAction(_prev: FormState): Promise<FormState> {
  const me = await requireContractor()
  const n = await endAllSessions(me.id, await readAccountCookie())
  return { error: null, message: n ? `Logged out of ${n} other device${n === 1 ? '' : 's'}.` : 'You were not logged in anywhere else.' }
}
