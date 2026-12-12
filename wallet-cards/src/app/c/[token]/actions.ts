'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { setOwnBirthday } from '@/lib/cardperks'
import { birthdayFrom } from '@/lib/counter'
import { syncCustomer } from '@/lib/gwallet'
import { appUrl, clientIp } from '@/lib/session'
import { db } from '@/lib/db'
import { underLimit } from '@/lib/limits'
import type { FormState } from '@/components/StateForm'

const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

// The customer adds their birthday on their card, once.
export async function birthdayOnCardAction(token: string, _prev: FormState, form: FormData): Promise<FormState> {
  if (!(await underLimit(`bday:${await clientIp()}`, 20, 60))) return { error: 'Too many tries. Try again later.' }
  const md = birthdayFrom(text(form, 'birthday_month'), text(form, 'birthday_day'))
  if (!md) return { error: 'Pick the month and the day.' }
  if (!(await setOwnBirthday(token, md))) return { error: 'Your birthday is already saved. To change it, ask at the counter.' }
  const [c] = await db()`SELECT id FROM customers WHERE token = ${token}`
  if (c) { const url = appUrl(); after(() => syncCustomer(c.id as string, url)) }
  revalidatePath(`/c/${token}`)
  return { error: null, message: 'Saved. Your treat will be waiting in your birthday month.' }
}
