'use server'

import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { joinCustomer } from '@/lib/cards'
import { underLimit } from '@/lib/limits'

export type JoinState = { error: string | null }

export async function joinAction(_prev: JoinState, form: FormData): Promise<JoinState> {
  const text = (key: string) => {
    const v = form.get(key)
    return typeof v === 'string' ? v : ''
  }
  if (text('consent') !== 'yes') {
    return { error: 'Please tick the box so the business can message you about your card.' }
  }
  // One connection can add at most 40 cards an hour, across all businesses,
  // so nobody can fill a shop's list with made-up customers.
  const ip = ((await headers()).get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
  if (!(await underLimit(`join:${ip}`, 40, 60))) {
    return { error: 'Too many cards made from this phone in the last hour. Please try again later.' }
  }
  const result = await joinCustomer({
    slug: text('slug'),
    name: text('name'),
    phone: text('phone'),
    birthdayMonth: text('birthday_month') || undefined,
    birthdayDay: text('birthday_day') || undefined,
    consent: true,
    ref: text('ref') || undefined,
  })
  if (!result.ok) return { error: result.error }
  redirect(`/c/${result.token}`)
}
