'use client'

import { useActionState } from 'react'
import { joinAction, type FormState } from '@/lib/loyalty/actions'
import { Notice, PrimaryButton, inputClass, labelClass } from '@/components/loyalty/ui'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function JoinForm({ referral }: { referral: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(joinAction, {})

  return (
    <form action={action} className="space-y-5">
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <input type="hidden" name="ref" value={referral} />

      <div>
        <label htmlFor="name" className={labelClass}>Your name</label>
        <input id="name" name="name" required autoComplete="given-name" className={inputClass} placeholder="First name" />
      </div>

      <div>
        <label htmlFor="phone" className={labelClass}>Phone number</label>
        <input id="phone" name="phone" required type="tel" inputMode="tel" autoComplete="tel" className={inputClass} placeholder="868 555 1234" />
      </div>

      <div>
        <label htmlFor="birthday_month" className={labelClass}>Birthday month <span className="font-normal">(optional, for a birthday treat)</span></label>
        <select id="birthday_month" name="birthday_month" defaultValue="" className={inputClass}>
          <option value="">Choose a month</option>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </div>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="consent" className="mt-1 h-5 w-5 accent-terracotta" />
        <span>Send me reminders and offers on WhatsApp. You can ask us to stop at any time.</span>
      </label>

      {referral && <p className="text-sm">A friend sent you. They get a bonus stamp after your first purchase.</p>}

      <PrimaryButton type="submit" disabled={pending}>{pending ? 'Making your card…' : 'Get my card'}</PrimaryButton>
    </form>
  )
}
