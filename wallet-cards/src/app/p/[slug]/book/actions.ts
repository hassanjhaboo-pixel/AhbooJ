'use server'

import { redirect } from 'next/navigation'
import { requestBooking } from '@/lib/booking'
import { clientIp } from '@/lib/session'
import type { FormState } from '@/components/StateForm'

const text = (f: FormData, k: string) => (typeof f.get(k) === 'string' ? (f.get(k) as string) : '')

export async function requestAction(slug: string, serviceId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const r = await requestBooking({
    slug, serviceId, start: text(form, 'start'), name: text(form, 'name'), phone: text(form, 'phone'),
    note: text(form, 'note'), trap: text(form, 'website'), ip: await clientIp(),
  })
  if (!r.ok) return { error: r.error }
  redirect(`/bk/${r.token}`)
}
