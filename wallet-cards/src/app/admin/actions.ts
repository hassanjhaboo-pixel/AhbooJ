'use server'

import { logoUpload } from '@/lib/logoform'
import { createPairing, forgetDevices } from '@/lib/devices'
import { removeLogo } from '@/lib/logos'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createBusiness, extendTrial, getBusinessRow, setContractorFor, setPlanAndFee, setStatus } from '@/lib/businesses'
import { createInvite, endAllSessions, endBusinessSessions } from '@/lib/accounts'
import { addLead, createContractor, extendClaim, getContractor, recordPayout, releaseLead, setContractorActive, setLeadStage } from '@/lib/contractors'
import { recordPayment, removeLastPayment } from '@/lib/payments'
import { money } from '@/lib/commission'
import { shortDate } from '@/lib/billing'
import { readAccountCookie } from '@/lib/session'
import { saveCardSetup } from '@/lib/cardsetup'
import { setExtras } from '@/lib/site'
import { refreshWalletDesign } from '@/lib/walletsync'
import { addAsset, assetToLogo, assetToPhoto, removeAsset, saveProfile } from '@/lib/profile'
import { addPhotoForm, addServiceForm, bookingRulesForm, hoursForm, pageTextForm, removePhotoForm, removeServiceForm, updateServiceForm } from '@/lib/siteforms'
import { appUrl, requireOperator } from '@/lib/session'
import { createOffer, setOfferStatus } from '@/lib/offers'
import type { FormState } from '@/components/StateForm'
import { logEvent, recordChanges, tracked, type Actor } from '@/lib/changelog'

const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

// Saves that change a client's setup run through this, so the change log
// shows what you changed and when. System-wide actions log an event instead.
const operatorActor = (me: { name: string }): Actor => ({ role: 'operator', name: me.name })
async function asOperatorOn<T>(businessId: string, run: (me: Awaited<ReturnType<typeof requireOperator>>) => Promise<T>): Promise<T> {
  const me = await requireOperator()
  return tracked(businessId, operatorActor(me), () => run(me))
}

export async function addBusinessAction(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireOperator()
  const result = await createBusiness({
    name: text(form, 'name'), slug: text(form, 'slug'), kind: text(form, 'kind'), plan: text(form, 'plan'),
    status: text(form, 'status'), ownerName: text(form, 'owner_name'), ownerPhone: text(form, 'owner_phone'),
    stampsNeeded: text(form, 'stamps_needed'), rewardText: text(form, 'reward_text'), midStamp: text(form, 'mid_stamp'),
    midReward: text(form, 'mid_reward'), headStart: text(form, 'head_start'), bgColor: text(form, 'bg_color'),
    fgColor: text(form, 'fg_color'), labelColor: text(form, 'label_color'),
    trialDays: text(form, 'trial_days'), monthlyFee: text(form, 'monthly_fee'), contractor: text(form, 'contractor'),
  })
  if (!result.ok) return { error: result.error }
  await logEvent(null, operatorActor(me), 'Clients', `Added a client: ${text(form, 'name').trim()}`, `${text(form, 'plan') || 'starter'} plan`)
  await recordChanges(result.businessId, operatorActor(me))
  redirect(`/admin/b/${result.businessId}`)
}

// A one-time link for the owner to set (or reset) their password.
export async function ownerLinkAction(businessId: string, _prev: FormState): Promise<FormState> {
  const me = await requireOperator()
  const b = await getBusinessRow(businessId)
  if (!b || !b.owner_id || !b.owner_phone) return { error: 'This business has no owner login.' }
  const token = await createInvite(b.owner_id)
  await logEvent(businessId, operatorActor(me), 'Logins', b.owner_ready ? 'Made a password reset link for the owner' : 'Made a first login link for the owner')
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
  return asOperatorOn(businessId, async () => {
    await setStatus(businessId, text(form, 'status'))
    revalidatePath('/admin', 'layout')
    return { error: null, message: 'Status saved.' }
  })
}

export async function saveCardAdminAction(businessId: string, _prev: FormState, form: FormData): Promise<FormState> {
  return asOperatorOn(businessId, async () => {
    const fields = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']))
    const result = await saveCardSetup(businessId, fields, { levelsOn: form.get('levels_on') === 'on' })
    if (!result.ok) return { error: result.error }
    revalidatePath(`/admin/b/${businessId}`, 'layout')
    refreshWalletDesign(businessId)
    return { error: null, message: `Saved. Every customer’s card shows the change now.${result.warning ? ` Note: ${result.warning}` : ''}` }
  })
}

// ---------- Plan, trial, money ----------
export async function planAction(businessId: string, _prev: FormState, form: FormData): Promise<FormState> {
  return asOperatorOn(businessId, async () => {
    const r = await setPlanAndFee(businessId, text(form, 'plan'), text(form, 'monthly_fee'))
    if (!r.ok) return { error: r.error }
    revalidatePath('/admin', 'layout')
    return { error: null, message: 'Plan and price saved.' }
  })
}

export async function extendTrialAction(businessId: string, days: number): Promise<void> {
  return asOperatorOn(businessId, async () => {
    await extendTrial(businessId, days)
    revalidatePath('/admin', 'layout')
  })
}

export async function paymentAction(businessId: string, _prev: FormState, form: FormData): Promise<FormState> {
  return asOperatorOn(businessId, async (me) => {
    const r = await recordPayment(businessId, {
      amount: text(form, 'amount'), months: text(form, 'months'), method: text(form, 'method'), note: text(form, 'note'), paidOn: text(form, 'paid_on'),
    })
    if (!r.ok) return { error: r.error }
    await logEvent(businessId, operatorActor(me), 'Money', 'Payment recorded',
      `TT$${text(form, 'amount')} for ${text(form, 'months') || '1'} month(s), paid until ${shortDate(r.coversTo)}`)
    revalidatePath('/admin', 'layout')
    const earned = r.contractorName
      ? r.commission > 0 ? ` ${r.contractorName} earns ${money(r.commission)} from it (${Math.round((r.rate ?? 0) * 100)}%).` : ` ${r.contractorName}'s 12 months on this client are used up, so no commission.`
      : ''
    return { error: null, message: `Payment saved. Paid until ${shortDate(r.coversTo)}.${earned}` }
  })
}

export async function removePaymentAction(businessId: string, _prev: FormState): Promise<FormState> {
  return asOperatorOn(businessId, async (me) => {
    const r = await removeLastPayment(businessId)
    if (!r.ok) return { error: r.error }
    await logEvent(businessId, operatorActor(me), 'Money', 'Removed the newest payment')
    revalidatePath('/admin', 'layout')
    return { error: null, message: 'The newest payment was removed, with the commission it earned.' }
  })
}

export async function contractorForAction(businessId: string, _prev: FormState, form: FormData): Promise<FormState> {
  return asOperatorOn(businessId, async () => {
    const r = await setContractorFor(businessId, text(form, 'contractor'))
    if (!r.ok) return { error: r.error }
    revalidatePath('/admin', 'layout')
    return { error: null, message: 'Saved.' }
  })
}

// ---------- Logging people out ----------
export async function logoutBusinessAction(businessId: string, _prev: FormState): Promise<FormState> {
  const me = await requireOperator()
  const n = await endBusinessSessions(businessId)
  await logEvent(businessId, operatorActor(me), 'Logins', 'Logged out the owner and every counter screen', `${n} logged out`)
  return { error: null, message: n ? `Done. The owner and every counter screen must log in again (${n} logged out).` : 'Nobody was logged in.' }
}

export async function logoutMyOtherDevicesAction(_prev: FormState): Promise<FormState> {
  const me = await requireOperator()
  const n = await endAllSessions(me.id, await readAccountCookie())
  await logEvent(null, operatorActor(me), 'Logins', 'Logged out of your other devices', `${n} logged out`)
  return { error: null, message: n ? `Logged out of ${n} other device${n === 1 ? '' : 's'}. This one stays logged in.` : 'You were not logged in anywhere else.' }
}

// ---------- Contractors ----------
export async function addContractorAction(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireOperator()
  const r = await createContractor(text(form, 'name'), text(form, 'phone'))
  if (!r.ok) return { error: r.error }
  await logEvent(null, operatorActor(me), 'Contractors', `Added a contractor: ${text(form, 'name').trim()}`)
  redirect(`/admin/contractors/${r.contractorId}`)
}

export async function contractorLinkAction(contractorId: string, _prev: FormState): Promise<FormState> {
  await requireOperator()
  const k = await getContractor(contractorId)
  if (!k || !k.active) return { error: 'Switch this contractor on first.' }
  const token = await createInvite(k.account_id)
  const link = `${appUrl()}/invite/${token}`
  const first = k.name.split(' ')[0]
  const words = k.ready
    ? `Hi ${first}, here is a link to set a new password for your partner page. It works once, for 7 days: ${link}`
    : `Hi ${first}, welcome aboard! Set your password for your partner page here. You log your leads there and see what you have earned. It works once, for 7 days: ${link}`
  return {
    error: null,
    message: 'Send this to them. It works once and expires in 7 days. Making a new link cancels this one.',
    link,
    shareHref: `https://wa.me/${k.phone}?text=${encodeURIComponent(words)}`,
  }
}

export async function contractorActiveAction(contractorId: string, active: boolean): Promise<void> {
  const me = await requireOperator()
  await setContractorActive(contractorId, active)
  const k = await getContractor(contractorId)
  if (k) await logEvent(null, operatorActor(me), 'Contractors', `${active ? 'Switched on' : 'Switched off'} contractor ${k.name}`)
  revalidatePath('/admin', 'layout')
}

export async function logoutContractorAction(contractorId: string, _prev: FormState): Promise<FormState> {
  const me = await requireOperator()
  const k = await getContractor(contractorId)
  if (!k) return { error: 'Not found.' }
  const n = await endAllSessions(k.account_id)
  await logEvent(null, operatorActor(me), 'Contractors', `Logged out contractor ${k.name}`, `${n} logged out`)
  return { error: null, message: n ? `Logged out of ${n} device${n === 1 ? '' : 's'}.` : 'They were not logged in anywhere.' }
}

export async function payoutAction(contractorId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireOperator()
  const r = await recordPayout(contractorId, text(form, 'amount'), text(form, 'note'))
  if (!r.ok) return { error: r.error }
  const k = await getContractor(contractorId)
  await logEvent(null, operatorActor(me), 'Contractors', `Payout to ${k?.name ?? 'a contractor'}`,
    `TT$${text(form, 'amount')}${text(form, 'note') ? `, ${text(form, 'note')}` : ''}`)
  revalidatePath('/admin', 'layout')
  return { error: null, message: 'Payout saved.' }
}

// ---------- Leads ----------
export async function addLeadAdminAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireOperator()
  const who = text(form, 'contractor')
  const r = await addLead(/^[0-9a-f-]{36}$/.test(who) ? who : null, {
    businessName: text(form, 'business_name'), phone: text(form, 'phone'), instagram: text(form, 'instagram'), area: text(form, 'area'), notes: text(form, 'notes'),
  })
  if (!r.ok) return { error: r.error }
  revalidatePath('/admin/leads')
  return { error: null, message: 'Lead saved. It is held for 30 days.' }
}

export async function leadStageAdminAction(leadId: string, form: FormData): Promise<void> {
  await requireOperator()
  await setLeadStage(leadId, text(form, 'stage'), null)
  revalidatePath('/admin/leads')
}

export async function extendLeadAction(leadId: string): Promise<void> {
  await requireOperator()
  await extendClaim(leadId)
  revalidatePath('/admin/leads')
}

export async function releaseLeadAction(leadId: string): Promise<void> {
  await requireOperator()
  await releaseLead(leadId)
  revalidatePath('/admin/leads')
}

// ---------- A client's logo ----------
export async function uploadLogoAdminAction(businessId: string, _prev: FormState, form: FormData): Promise<FormState> {
  return asOperatorOn(businessId, async () => {
    const r = await logoUpload(businessId, form)
    if (!r.error) refreshWalletDesign(businessId)
    return r
  })
}

export async function removeLogoAdminAction(businessId: string, _prev: FormState): Promise<FormState> {
  return asOperatorOn(businessId, async () => {
    await removeLogo(businessId)
    revalidatePath('/', 'layout')
    refreshWalletDesign(businessId)
    return { error: null, message: 'Logo removed. The card shows the first letter of the name instead.' }
  })
}

// ---------- Counter screens ----------
export async function pairCounterAdminAction(businessId: string, _prev: FormState): Promise<FormState> {
  await requireOperator()
  const link = `${appUrl()}/counter/pair/${await createPairing(businessId)}`
  return {
    error: null,
    message: 'Open this on the shop’s phone or tablet within 30 minutes. It works once.',
    link,
    shareHref: `https://wa.me/?text=${encodeURIComponent(`Counter setup link (works once, for 30 minutes): ${link}`)}`,
  }
}

export async function forgetCountersAdminAction(businessId: string, _prev: FormState): Promise<FormState> {
  return asOperatorOn(businessId, async () => {
    const n = await forgetDevices(businessId)
    revalidatePath(`/admin/b/${businessId}`)
    return { error: null, message: `Removed ${n} counter screen${n === 1 ? '' : 's'}. Each one needs a new link to work again.` }
  })
}

// ---------- Extras: website and booking ----------
export async function extrasAction(businessId: string, _prev: FormState, form: FormData): Promise<FormState> {
  return asOperatorOn(businessId, async () => {
    if (!/^[0-9a-f-]{36}$/.test(businessId)) return { error: 'That client is gone.' }
    const booking = form.get('booking_on') === 'yes'
    await setExtras(businessId, booking || form.get('page_on') === 'yes', booking)
    revalidatePath('/', 'layout')
    return { error: null, message: 'Saved.' }
  })
}

// The same setup forms the owner has, for a client you are setting up.
const adminSite = async (businessId: string, run: (id: string, f: FormData) => Promise<FormState>, f: FormData) => {
  await requireOperator()
  if (!/^[0-9a-f-]{36}$/.test(businessId)) return { error: 'That client is gone.' }
  return asOperatorOn(businessId, () => run(businessId, f))
}
export async function pageTextAdminAction(id: string, _p: FormState, f: FormData) { return adminSite(id, pageTextForm, f) }
export async function addServiceAdminAction(id: string, _p: FormState, f: FormData) { return adminSite(id, addServiceForm, f) }
export async function updateServiceAdminAction(id: string, _p: FormState, f: FormData) { return adminSite(id, updateServiceForm, f) }
export async function removeServiceAdminAction(id: string, _p: FormState, f: FormData) { return adminSite(id, removeServiceForm, f) }
export async function hoursAdminAction(id: string, _p: FormState, f: FormData) { return adminSite(id, hoursForm, f) }
export async function bookingRulesAdminAction(id: string, _p: FormState, f: FormData) { return adminSite(id, bookingRulesForm, f) }
export async function addPhotoAdminAction(id: string, _p: FormState, f: FormData) { return adminSite(id, addPhotoForm, f) }
export async function removePhotoAdminAction(id: string, _p: FormState, f: FormData) { return adminSite(id, removePhotoForm, f) }

// ---------- Client profile and brand kit ----------
const profileDone = (r: { ok: true; message?: string } | { ok: false; error: string }): FormState => {
  if (!r.ok) return { error: r.error }
  revalidatePath('/', 'layout')
  return { error: null, message: r.message ?? 'Saved.' }
}
export async function saveProfileAction(businessId: string, _p: FormState, f: FormData): Promise<FormState> {
  if (!/^[0-9a-f-]{36}$/.test(businessId)) return { error: 'That client is gone.' }
  return asOperatorOn(businessId, async () => {
    return profileDone(await saveProfile(businessId, Object.fromEntries([...f.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']))))
  })
}
export async function addAssetAction(businessId: string, _p: FormState, f: FormData): Promise<FormState> {
  if (!/^[0-9a-f-]{36}$/.test(businessId)) return { error: 'That client is gone.' }
  return asOperatorOn(businessId, async () => {
    const file = f.get('photo')
    if (!(file instanceof File) || file.size === 0) return { error: 'Pick a picture first.' }
    return profileDone(await addAsset(businessId, new Uint8Array(await file.arrayBuffer()), text(f, 'label')))
  })
}
export async function removeAssetAction(businessId: string, _p: FormState, f: FormData): Promise<FormState> {
  if (!/^[0-9a-f-]{36}$/.test(businessId)) return { error: 'That client is gone.' }
  return asOperatorOn(businessId, async () => {
    await removeAsset(businessId, text(f, 'id'))
    return profileDone({ ok: true, message: 'Removed.' })
  })
}
export async function assetToLogoAction(businessId: string, _p: FormState, f: FormData): Promise<FormState> {
  if (!/^[0-9a-f-]{36}$/.test(businessId)) return { error: 'That client is gone.' }
  return asOperatorOn(businessId, async () => {
    const r = await assetToLogo(businessId, text(f, 'id'))
    if (r.ok) refreshWalletDesign(businessId)
    return profileDone(r)
  })
}
export async function assetToPhotoAction(businessId: string, _p: FormState, f: FormData): Promise<FormState> {
  if (!/^[0-9a-f-]{36}$/.test(businessId)) return { error: 'That client is gone.' }
  return asOperatorOn(businessId, async () => {
    return profileDone(await assetToPhoto(businessId, text(f, 'id')))
  })
}

// ---------- Offers: the operator suggests, the owner approves ----------
export async function suggestOfferAction(businessId: string, _prev: FormState, form: FormData): Promise<FormState> {
  return asOperatorOn(businessId, async () => {
    const fields: Record<string, string> = {}
    for (const [k, v] of form.entries()) if (typeof v === 'string') fields[k] = k === 'weekdays' ? (fields[k] ?? '') + v : v
    const r = await createOffer(businessId, fields, 'operator')
    if (!r.ok) return { error: r.error }
    revalidatePath(`/admin/b/${businessId}`)
    return { error: null, message: 'Sent to the owner. It shows on their home and Offers page, and nothing goes to customers until they say yes.' }
  })
}

export async function withdrawOfferAction(businessId: string, offerId: string, _prev: FormState): Promise<FormState> {
  return asOperatorOn(businessId, async () => {
    const ok = await setOfferStatus(businessId, offerId, 'withdraw')
    revalidatePath(`/admin/b/${businessId}`)
    return ok ? { error: null, message: 'Suggestion withdrawn.' } : { error: 'The owner has already answered it.' }
  })
}
