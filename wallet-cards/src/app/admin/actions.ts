'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createBusiness, getBusinessRow, setStatus } from '@/lib/businesses'
import { createInvite } from '@/lib/accounts'
import { saveCardSetup } from '@/lib/cardsetup'
import { appUrl, requireOperator } from '@/lib/session'
import type { FormState } from '@/components/StateForm'

const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

export async function addBusinessAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireOperator()
  const result = await createBusiness({
    name: text(form, 'name'), slug: text(form, 'slug'), kind: text(form, 'kind'), plan: text(form, 'plan'),
    status: text(form, 'status'), ownerName: text(form, 'owner_name'), ownerPhone: text(form, 'owner_phone'),
    stampsNeeded: text(form, 'stamps_needed'), rewardText: text(form, 'reward_text'), midStamp: text(form, 'mid_stamp'),
    midReward: text(form, 'mid_reward'), headStart: text(form, 'head_start'), bgColor: text(form, 'bg_color'),
    fgColor: text(form, 'fg_color'), labelColor: text(form, 'label_color'),
  })
  if (!result.ok) return { error: result.error }
  redirect(`/admin/b/${result.businessId}`)
}

// A one-time link for the owner to set (or reset) their password.
export async function ownerLinkAction(businessId: string, _prev: FormState): Promise<FormState> {
  await requireOperator()
  const b = await getBusinessRow(businessId)
  if (!b || !b.owner_id || !b.owner_phone) return { error: 'This business has no owner login.' }
  const token = await createInvite(b.owner_id)
  const link = `${appUrl()}/invite/${token}`
  const first = (b.owner_name ?? '').split(' ')[0]
  const words = b.owner_ready
    ? `Hi ${first}, here is a link to set a new password for your ${b.name} loyalty card dashboard. It works once, for 7 days: ${link}`
    : `Hi ${first}, welcome! Set your password for the ${b.name} loyalty card dashboard here. It works once, for 7 days: ${link}`
  return {
    error: null,
    message: 'Send this to the owner. It works once and expires in 7 days. Making a new link cancels this one.',
    link,
    shareHref: `https://wa.me/${b.owner_phone}?text=${encodeURIComponent(words)}`,
  }
}

export async function statusAction(businessId: string, _prev: FormState, form: FormData): Promise<FormState> {
  await requireOperator()
  await setStatus(businessId, text(form, 'status'))
  revalidatePath(`/admin/b/${businessId}`)
  return { error: null, message: 'Status saved.' }
}

export async function saveCardAdminAction(businessId: string, _prev: FormState, form: FormData): Promise<FormState> {
  await requireOperator()
  const fields = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']))
  const result = await saveCardSetup(businessId, fields, { levelsOn: form.get('levels_on') === 'on' })
  if (!result.ok) return { error: result.error }
  revalidatePath(`/admin/b/${businessId}`, 'layout')
  return { error: null, message: `Saved. Every customer’s card shows the change now.${result.warning ? ` Note: ${result.warning}` : ''}` }
}
