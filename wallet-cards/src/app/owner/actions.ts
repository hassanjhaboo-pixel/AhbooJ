'use server'

import { logoUpload } from '@/lib/logoform'
import { createPairing, forgetDevices } from '@/lib/devices'
import { addPhotoForm, addServiceForm, bookingRulesForm, hoursForm, pageTextForm, removePhotoForm, removeServiceForm, updateServiceForm } from '@/lib/siteforms'
import { addOwnerBooking, bookingMessage, setBookingStatus, STATUS_LABEL, type BookingMessage } from '@/lib/booking'
import { siteFor } from '@/lib/site'
import { refreshWalletDesign } from '@/lib/walletsync'
import { whatsappLink } from '@/lib/compose'
import { removeLogo } from '@/lib/logos'
import { revalidatePath } from 'next/cache'
import { addStaff, removeStaff } from '@/lib/accounts'
import { saveCardSetup } from '@/lib/cardsetup'
import { logMessage, logOfferMessage } from '@/lib/messages'
import { createOffer, setOfferStatus } from '@/lib/offers'
import { redirect } from 'next/navigation'
import type { MessageKind } from '@/lib/compose'
import { appUrl, requireOwner } from '@/lib/session'
import type { FormState } from '@/components/StateForm'
import { tracked, type Actor } from '@/lib/changelog'

const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

// Every save that changes the shop's setup goes through this, so the
// operator's change log shows what changed, by whom and when.
async function asOwner<T>(run: (me: Awaited<ReturnType<typeof requireOwner>>) => Promise<T>): Promise<T> {
  const me = await requireOwner()
  const actor: Actor = { role: 'owner', name: me.name }
  return tracked(me.business_id, actor, () => run(me))
}

export async function addStaffAction(_prev: FormState, form: FormData): Promise<FormState> {
  return asOwner(async (me) => {
    const result = await addStaff(me.business_id, text(form, 'label'), text(form, 'pin'))
    if (!result.ok) return { error: result.error }
    revalidatePath('/owner')
    return { error: null, message: `${text(form, 'label').trim()} can now log in at the counter with that PIN.` }
  })
}

export async function removeStaffAction(staffId: string): Promise<void> {
  return asOwner(async (me) => {
    await removeStaff(me.business_id, staffId)
    revalidatePath('/owner')
  })
}

export async function saveCardAction(_prev: FormState, form: FormData): Promise<FormState> {
  return asOwner(async (me) => {
    const fields = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']))
    const result = await saveCardSetup(me.business_id, fields)
    if (!result.ok) return { error: result.error }
    revalidatePath('/owner', 'layout')
    refreshWalletDesign(me.business_id)
    return { error: null, message: `Saved. Every customer’s card shows the change now.${result.warning ? ` Note: ${result.warning}` : ''}` }
  })
}

// Called when the owner taps a WhatsApp button on her lists.
export async function logOwnerMessageAction(customerId: string, kind: MessageKind): Promise<void> {
  const me = await requireOwner()
  if (await logMessage(me.business_id, customerId, kind, me.name)) revalidatePath('/owner', 'layout')
}

// ---------- Logo ----------
export async function uploadLogoAction(_prev: FormState, form: FormData): Promise<FormState> {
  return asOwner(async (me) => {
    const r = await logoUpload(me.business_id, form)
    if (!r.error) refreshWalletDesign(me.business_id)
    return r
  })
}

export async function removeLogoAction(_prev: FormState): Promise<FormState> {
  return asOwner(async (me) => {
    await removeLogo(me.business_id)
    revalidatePath('/', 'layout')
    refreshWalletDesign(me.business_id)
    return { error: null, message: 'Logo removed. The card shows the first letter of the name instead.' }
  })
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
  return asOwner(async (me) => {
    const n = await forgetDevices(me.business_id)
    revalidatePath('/owner')
    return { error: null, message: `Removed ${n} counter screen${n === 1 ? '' : 's'}. Each one needs a new link to work again.` }
  })
}

// ---------- Business page (each one checks the login, then uses its business) ----------
const ownerSite = (run: (id: string, form: FormData) => Promise<FormState>) =>
  async (form: FormData) => asOwner((me) => run(me.business_id, form))
export async function pageTextAction(_p: FormState, f: FormData) { return ownerSite(pageTextForm)(f) }
export async function addServiceAction(_p: FormState, f: FormData) { return ownerSite(addServiceForm)(f) }
export async function updateServiceAction(_p: FormState, f: FormData) { return ownerSite(updateServiceForm)(f) }
export async function removeServiceAction(_p: FormState, f: FormData) { return ownerSite(removeServiceForm)(f) }
export async function hoursAction(_p: FormState, f: FormData) { return ownerSite(hoursForm)(f) }
export async function bookingRulesAction(_p: FormState, f: FormData) { return ownerSite(bookingRulesForm)(f) }
export async function addPhotoAction(_p: FormState, f: FormData) { return ownerSite(addPhotoForm)(f) }
export async function removePhotoAction(_p: FormState, f: FormData) { return ownerSite(removePhotoForm)(f) }

// ---------- Bookings ----------
const MESSAGE_FOR: Record<string, BookingMessage | null> = { confirmed: 'confirmed', declined: 'declined', cancelled: 'cancelled', done: null, no_show: null }
export async function bookingStatusAction(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner()
  const status = text(form, 'status')
  const r = await setBookingStatus(me.business_id, text(form, 'id'), status)
  if (!r.ok) return { error: r.error }
  const kind = MESSAGE_FOR[status]
  // Done and no-show just move the row. The others keep the page as it is, so the
  // owner can send the message first; the lists catch up on the next visit.
  if (!kind) { revalidatePath('/owner', 'layout'); return { error: null, message: 'Saved.' } }
  const site = await siteFor(me.business_id)
  const words = bookingMessage(kind, r.booking, site!.business, `${appUrl()}/bk/${r.booking.token}`)
  return { error: null, message: `${STATUS_LABEL[r.booking.status]}. Now let them know:`, shareHref: whatsappLink(r.booking.phone, words) }
}

export async function addBookingAction(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner()
  const fields = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']))
  const r = await addOwnerBooking(me.business_id, fields)
  if (!r.ok) return { error: r.error }
  revalidatePath('/owner', 'layout')
  return { error: null, message: 'Added to your bookings.' }
}

// ---------- Offers ----------
const fieldsOf = (form: FormData) => {
  const out: Record<string, string> = {}
  for (const [k, v] of form.entries()) if (typeof v === 'string') out[k] = k === 'weekdays' ? (out[k] ?? '') + v : v
  return out
}

export async function createOfferAction(_prev: FormState, form: FormData): Promise<FormState> {
  return asOwner(async (me) => {
    const r = await createOffer(me.business_id, fieldsOf(form), 'owner')
    if (!r.ok) return { error: r.error }
    revalidatePath('/owner', 'layout')
    refreshWalletDesign(me.business_id)
    redirect(`/owner/offers/${r.id}?new=1`)
  })
}

export async function offerStatusAction(offerId: string, action: 'approve' | 'decline' | 'stop', _prev: FormState): Promise<FormState> {
  return asOwner(async (me) => {
    const ok = await setOfferStatus(me.business_id, offerId, action)
    if (!ok) return { error: 'That offer has already changed. Refresh the page.' }
    revalidatePath('/owner', 'layout')
    if (action !== 'decline') refreshWalletDesign(me.business_id)
    if (action === 'approve') redirect(`/owner/offers/${offerId}?new=1`)
    return { error: null, message: action === 'decline' ? 'Declined. Nothing was sent.' : 'Stopped. It no longer shows on cards.' }
  })
}

export async function logOfferMessageAction(offerId: string, customerId: string): Promise<void> {
  const me = await requireOwner()
  if (await logOfferMessage(me.business_id, customerId, offerId, me.name)) revalidatePath(`/owner/offers/${offerId}`)
}
