'use client'

import { useActionState } from 'react'
import { staffLoginAction, type FormState } from '@/lib/loyalty/actions'
import { Notice, PrimaryButton, inputClass, labelClass } from '@/components/loyalty/ui'

export function PinForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(staffLoginAction, {})
  return (
    <form action={action} className="space-y-4">
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <div>
        <label htmlFor="pin" className={labelClass}>Staff PIN</label>
        <input id="pin" name="pin" type="password" inputMode="numeric" autoComplete="off" required className={inputClass} />
      </div>
      <PrimaryButton type="submit" disabled={pending}>{pending ? 'Checking…' : 'Sign in'}</PrimaryButton>
    </form>
  )
}
