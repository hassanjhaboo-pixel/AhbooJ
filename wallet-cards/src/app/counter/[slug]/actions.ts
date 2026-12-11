'use server'

import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { syncCustomer } from '@/lib/gwallet'
import { revalidatePath } from 'next/cache'
import { endStaffSession, staffLogIn } from '@/lib/accounts'
import { businessForCounter } from '@/lib/businesses'
import { redeem, saveNotes, stamp, undo, useHalfway, type ActionResult } from '@/lib/counter'
import { logMessage, setConsent } from '@/lib/messages'
import type { MessageKind } from '@/lib/compose'
import { appUrl, clearStaffCookie, currentStaff, onCounterDevice, readStaffCookie, setStaffCookie } from '@/lib/session'
import type { FormState } from '@/components/StateForm'

const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

export async function pinAction(slug: string, _prev: FormState, form: FormData): Promise<FormState> {
  const b = await businessForCounter(slug)
  if (!b) return { error: 'This counter is closed.' }
  // Checked before the PIN, so guesses from an unapproved device never count
  // and can never lock out the real staff.
  if (!(await onCounterDevice(b.id))) return { error: 'This phone is not set up as a counter. Ask the owner for a counter link.' }
  const result = await staffLogIn(b.id, text(form, 'pin'))
  if (!result.ok) return { error: result.error }
  await setStaffCookie(result.token)
  redirect(`/counter/${slug}`)
}

export async function lockAction(slug: string): Promise<void> {
  await endStaffSession(await readStaffCookie())
  await clearStaffCookie()
  redirect(`/counter/${slug}`)
}

// Every card action checks the staff login again on the server. On success it
// reloads the customer page with a short code, so the page says what happened
// and every form on it starts fresh (no old "Stamped." left on screen).
async function asStaff(slug: string, code: string, run: (businessId: string, staffLabel: string) => Promise<ActionResult>, walletFor?: string): Promise<FormState> {
  const b = await businessForCounter(slug)
  if (!b) return { error: 'This counter is closed.' }
  const staff = await currentStaff(b.id)
  if (!staff) return { error: 'Your login ran out. Lock the screen and type your PIN again.' }
  const r = await run(b.id, staff.label)
  if (!r.ok) return { error: r.error }
  // The card in their Google Wallet catches up once the counter has its answer.
  if (walletFor) { const url = appUrl(); after(() => syncCustomer(walletFor, url)) }
  const path = `/counter/${slug}/c/${encodeURIComponent(code)}`
  revalidatePath(path)
  redirect(`${path}?done=${r.code}&t=${Date.now().toString(36)}`)
}

export async function stampAction(slug: string, code: string, customerId: string, _prev: FormState, form: FormData) {
  return asStaff(slug, code, (bid, who) => stamp(bid, customerId, who, text(form, 'amount')), customerId)
}
export async function redeemAction(slug: string, code: string, customerId: string, _prev: FormState) {
  return asStaff(slug, code, (bid, who) => redeem(bid, customerId, who), customerId)
}
export async function halfwayAction(slug: string, code: string, customerId: string, _prev: FormState) {
  return asStaff(slug, code, (bid, who) => useHalfway(bid, customerId, who), customerId)
}
export async function undoAction(slug: string, code: string, customerId: string, _prev: FormState) {
  return asStaff(slug, code, (bid, who) => undo(bid, customerId, who), customerId)
}
export async function notesAction(slug: string, code: string, customerId: string, _prev: FormState, form: FormData) {
  return asStaff(slug, code, (bid) => saveNotes(bid, customerId, text(form, 'usual'), text(form, 'note')))
}

export async function consentAction(slug: string, code: string, customerId: string, yes: boolean, _prev: FormState) {
  return asStaff(slug, code, (bid) => setConsent(bid, customerId, yes))
}

// Called when staff tap a WhatsApp button at the counter.
export async function logCounterMessageAction(slug: string, code: string, customerId: string, kind: MessageKind): Promise<void> {
  const b = await businessForCounter(slug)
  if (!b) return
  const staff = await currentStaff(b.id)
  if (!staff) return
  if (await logMessage(b.id, customerId, kind, staff.label)) revalidatePath(`/counter/${slug}/c/${encodeURIComponent(code)}`)
}
