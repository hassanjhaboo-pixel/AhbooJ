'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import {
  STAFF_COOKIE, balanceOf, clientIp, db, getCardByPhone, getSettings, getStamps,
  hashPin, isStaffSession, newReferralCode, newToken, normalizePhone, staffSessionValue, verifyPin,
} from './server'

export type FormState = { error?: string; ok?: string }

// ============================================================
// Customer sign-up (public, opened from the station QR)
// ============================================================

export async function joinAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const name = String(formData.get('name') ?? '').trim().slice(0, 80)
  const phone = normalizePhone(String(formData.get('phone') ?? ''))
  const month = Number(formData.get('birthday_month') ?? 0)
  const consent = formData.get('consent') === 'on'
  const ref = String(formData.get('ref') ?? '').trim().toUpperCase().slice(0, 12)

  if (name.length < 2) return { error: 'Please enter your name.' }
  if (!phone) return { error: 'Please enter a valid phone number, for example 868 555 1234.' }

  const supabase = db()

  if (await getCardByPhone(phone)) {
    return { error: 'This number already has a card. Ask us at the counter and we will send your link on WhatsApp.' }
  }

  // Reuse the CRM customer if this phone is already on file, otherwise create one.
  const { data: existingId } = await supabase.rpc('loyalty_find_customer_by_phone', { p_digits: phone })
  let customerId = existingId as string | null

  let referrer: { id: string; customer_id: string; phone: string } | null = null
  if (ref) {
    const { data } = await supabase.from('loyalty_cards').select('id, customer_id, phone').eq('referral_code', ref).maybeSingle()
    if (data && data.phone !== phone) referrer = data
  }

  if (customerId) {
    const patch: Record<string, unknown> = {}
    if (consent) patch.on_whatsapp_list = true
    const { data: c } = await supabase.from('customers').select('birthday_month, referred_by').eq('id', customerId).single()
    if (c && !c.birthday_month && month >= 1 && month <= 12) patch.birthday_month = month
    if (c && !c.referred_by && referrer) patch.referred_by = referrer.customer_id
    if (Object.keys(patch).length) await supabase.from('customers').update(patch).eq('id', customerId)
  } else {
    const { data: created, error } = await supabase
      .from('customers')
      .insert({
        name,
        phone: '+' + phone,
        channel: 'loyalty',
        on_whatsapp_list: consent,
        birthday_month: month >= 1 && month <= 12 ? month : null,
        referred_by: referrer?.customer_id ?? null,
      })
      .select('id')
      .single()
    if (error || !created) return { error: 'Something went wrong saving your card. Please try again.' }
    customerId = created.id as string
  }

  // A customer created in the CRM before may already have a card under a differently typed number.
  const { data: cardForCustomer } = await supabase.from('loyalty_cards').select('id').eq('customer_id', customerId).maybeSingle()
  if (cardForCustomer) {
    return { error: 'You already have a card with us. Ask us at the counter and we will send your link on WhatsApp.' }
  }

  const token = newToken()
  for (let attempt = 0; attempt < 4; attempt++) {
    const { error } = await supabase.from('loyalty_cards').insert({
      customer_id: customerId,
      phone,
      display_name: name,
      token,
      referral_code: newReferralCode(name),
      referred_by_card: referrer?.id ?? null,
      consent_at: consent ? new Date().toISOString() : null,
    })
    if (!error) redirect(`/card/${token}?new=1`)
    if (!error || !String(error.message).includes('referral_code')) {
      return { error: 'Something went wrong saving your card. Please try again.' }
    }
  }
  return { error: 'Something went wrong saving your card. Please try again.' }
}

// ============================================================
// Staff: PIN sign-in
// ============================================================

export async function staffLoginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const pin = String(formData.get('pin') ?? '').trim()
  const settings = await getSettings()
  if (!settings.staff_pin_hash) return { error: 'No staff PIN set yet. Set one on the Loyalty page in AhbooJ OS.' }

  const supabase = db()
  const ip = await clientIp()
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString()
  const { count } = await supabase
    .from('loyalty_pin_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('ip', ip)
    .gte('created_at', since)
  if ((count ?? 0) >= 8) return { error: 'Too many wrong PINs. Wait 15 minutes and try again.' }

  if (!verifyPin(pin, settings.staff_pin_hash)) {
    await supabase.from('loyalty_pin_attempts').insert({ ip })
    return { error: 'Wrong PIN.' }
  }

  const jar = await cookies()
  jar.set(STAFF_COOKIE, staffSessionValue(settings.staff_pin_hash), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  })
  redirect('/stamp')
}

export async function staffLogoutAction() {
  const jar = await cookies()
  jar.delete(STAFF_COOKIE)
  redirect('/stamp')
}

async function requireStaff() {
  const settings = await getSettings()
  const jar = await cookies()
  if (!isStaffSession(jar.get(STAFF_COOKIE)?.value, settings.staff_pin_hash)) redirect('/stamp')
  return settings
}

function back(phone: string, msg: string, kind: 'ok' | 'error' = 'ok'): never {
  redirect(`/stamp?phone=${encodeURIComponent(phone)}&${kind}=${encodeURIComponent(msg)}`)
}

async function cardForStaff(formData: FormData) {
  const cardId = String(formData.get('card_id') ?? '')
  const { data } = await db().from('loyalty_cards').select('*').eq('id', cardId).maybeSingle()
  if (!data) redirect('/stamp?error=' + encodeURIComponent('Card not found.'))
  return data as { id: string; phone: string; customer_id: string; referred_by_card: string | null; referral_paid: boolean }
}

// ============================================================
// Staff: stamp, redeem, undo
// ============================================================

export async function stampAction(formData: FormData) {
  const settings = await requireStaff()
  const card = await cardForStaff(formData)
  const rawAmount = String(formData.get('amount') ?? '').trim()
  const amount = rawAmount ? Number(rawAmount) : null

  if (settings.min_spend > 0) {
    if (amount === null || Number.isNaN(amount)) back(card.phone, `Enter the purchase amount (minimum TT$${settings.min_spend}).`, 'error')
    if (amount < settings.min_spend) back(card.phone, `Purchases under TT$${settings.min_spend} don't earn a stamp.`, 'error')
  }

  const supabase = db()
  const before = await getStamps(card.id)
  const isFirstPurchase = !before.some(s => s.kind === 'stamp')

  await supabase.from('loyalty_stamps').insert({
    card_id: card.id, kind: 'stamp', delta: 1, amount: amount !== null && !Number.isNaN(amount) ? amount : null,
  })

  // Referral pays out on the friend's first paid purchase, once.
  let extra = ''
  if (isFirstPurchase && card.referred_by_card && !card.referral_paid && settings.referral_bonus > 0) {
    const { data: claimed } = await supabase
      .from('loyalty_cards')
      .update({ referral_paid: true })
      .eq('id', card.id)
      .eq('referral_paid', false)
      .select('id')
    if (claimed?.length) {
      await supabase.from('loyalty_stamps').insert({
        card_id: card.referred_by_card, kind: 'referral_bonus', delta: settings.referral_bonus, note: 'Friend made first purchase',
      })
      const { data: refCard } = await supabase.from('loyalty_cards').select('customer_id').eq('id', card.referred_by_card).single()
      if (refCard) {
        const { data: c } = await supabase.from('customers').select('referral_count').eq('id', refCard.customer_id).single()
        await supabase.from('customers').update({ referral_count: (c?.referral_count ?? 0) + 1 }).eq('id', refCard.customer_id)
      }
      extra = ' Their referrer got a bonus stamp.'
    }
  }

  const balance = balanceOf(before) + 1
  const unlocked = balance >= settings.stamps_needed ? ' Reward unlocked.' : ''
  back(card.phone, `Stamp added. ${balance} of ${settings.stamps_needed}.${unlocked}${extra}`)
}

export async function redeemAction(formData: FormData) {
  const settings = await requireStaff()
  const card = await cardForStaff(formData)
  const balance = balanceOf(await getStamps(card.id))
  if (balance < settings.stamps_needed) back(card.phone, 'Not enough stamps for the reward yet.', 'error')
  await db().from('loyalty_stamps').insert({
    card_id: card.id, kind: 'redeem', delta: -settings.stamps_needed, note: settings.reward_text,
  })
  back(card.phone, 'Reward redeemed. Card reset.')
}

export async function undoStampAction(formData: FormData) {
  await requireStaff()
  const card = await cardForStaff(formData)
  const stamps = await getStamps(card.id)
  const last = stamps[stamps.length - 1]
  const recent = last && Date.now() - new Date(last.created_at).getTime() < 30 * 60 * 1000
  if (!last || last.kind !== 'stamp' || !recent) back(card.phone, 'Only a stamp added in the last 30 minutes can be undone.', 'error')
  await db().from('loyalty_stamps').insert({ card_id: card.id, kind: 'void', delta: -1, note: 'Undo stamp ' + last.id })
  back(card.phone, 'Last stamp undone.')
}

// ============================================================
// Owner: settings (Loyalty page inside AhbooJ OS)
// ============================================================

export async function saveSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const num = (k: string) => Number(formData.get(k) ?? NaN)
  const text = (k: string) => String(formData.get(k) ?? '').trim()

  const patch: Record<string, unknown> = {
    business_name: text('business_name') || 'AhbooJ Desserts',
    stamps_needed: num('stamps_needed'),
    reward_text: text('reward_text') || 'Your next dessert is free',
    min_spend: num('min_spend') || 0,
    referral_bonus: num('referral_bonus'),
    rebook_days: num('rebook_days'),
    lapsed_days: num('lapsed_days'),
    whatsapp_number: normalizePhone(text('whatsapp_number')) ,
    reminder_template: text('reminder_template'),
    updated_at: new Date().toISOString(),
  }

  if (!Number.isInteger(patch.stamps_needed) || (patch.stamps_needed as number) < 1 || (patch.stamps_needed as number) > 50) return { error: 'Stamps needed must be between 1 and 50.' }
  if (!Number.isInteger(patch.referral_bonus) || (patch.referral_bonus as number) < 0 || (patch.referral_bonus as number) > 10) return { error: 'Referral bonus must be between 0 and 10.' }
  if (!Number.isInteger(patch.rebook_days) || (patch.rebook_days as number) < 1) return { error: 'Reminder days must be a whole number.' }
  if (!Number.isInteger(patch.lapsed_days) || (patch.lapsed_days as number) <= (patch.rebook_days as number)) return { error: 'Lapsed days must be more than reminder days.' }
  if ((patch.min_spend as number) < 0) return { error: 'Minimum spend cannot be negative.' }
  if (!patch.reminder_template) return { error: 'The reminder message cannot be empty.' }

  const pin = text('new_pin')
  if (pin) {
    if (!/^\d{4,8}$/.test(pin)) return { error: 'The staff PIN must be 4 to 8 digits.' }
    patch.staff_pin_hash = hashPin(pin)
  }

  const { error } = await db().from('loyalty_settings').update(patch).eq('id', 1)
  if (error) return { error: 'Could not save: ' + error.message }
  revalidatePath('/loyalty')
  return { ok: pin ? 'Saved. The new staff PIN is live, so staff devices need to sign in again.' : 'Saved.' }
}
