'use client'

// The buttons on one booking (confirm, decline, done...). After a change that the
// customer should hear about, the buttons give way to a ready WhatsApp message.
import { useActionState } from 'react'
import type { FormState } from './StateForm'

type Props = {
  id: string
  options: { status: string; label: string; quiet?: boolean }[]
  action: (prev: FormState, form: FormData) => Promise<FormState>
}

export function BookingButtons({ id, options, action }: Props) {
  const [state, formAction, pending] = useActionState(action, { error: null })
  if (state.message && state.shareHref) {
    return (
      <div className="booking-done">
        <p className="ok" role="status">{state.message}</p>
        <a className="btn small-btn" href={state.shareHref} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
      </div>
    )
  }
  return (
    <form action={formAction} className="booking-buttons">
      <input type="hidden" name="id" value={id} />
      {options.map((o) => (
        <button key={o.status} name="status" value={o.status} className={`btn small-btn${o.quiet ? ' secondary' : ''}`} disabled={pending}>
          {o.label}
        </button>
      ))}
      {state.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  )
}
