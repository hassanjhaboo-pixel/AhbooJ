'use client'

import { useActionState } from 'react'
import { joinAction, type JoinState } from './actions'
import { useKeepOnError } from '@/components/useKeepOnError'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function JoinForm({ slug, refCode, businessName }: { slug: string; refCode: string; businessName: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinAction, { error: null })
  const keep = useKeepOnError(state, action)

  return (
    <form ref={keep.ref} onSubmit={keep.onSubmit} className="form">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="ref" value={refCode} />

      <div className="field">
        <label htmlFor="name">Your name</label>
        <input id="name" name="name" autoComplete="given-name" required maxLength={60} />
      </div>

      <div className="field">
        <label htmlFor="phone">WhatsApp number</label>
        <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="868 555 1234" />
        <span className="hint">Your card link is sent here, and it is how the counter finds you.</span>
      </div>

      <fieldset className="field">
        <legend>Birthday (optional)</legend>
        <span className="hint">For a birthday treat. No year needed.</span>
        <div className="pair">
          <select name="birthday_month" aria-label="Birthday month" defaultValue="">
            <option value="">Month</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={String(i + 1)}>{m}</option>
            ))}
          </select>
          <select name="birthday_day" aria-label="Birthday day" defaultValue="">
            <option value="">Day</option>
            {Array.from({ length: 31 }, (_, i) => (
              <option key={i} value={String(i + 1)}>{i + 1}</option>
            ))}
          </select>
        </div>
      </fieldset>

      <label className="check">
        <input type="checkbox" name="consent" value="yes" required />
        <span>{businessName} can message me on WhatsApp about my card, rewards and bookings. I can ask them to stop at any time.</span>
      </label>

      {state.error && <p className="error" role="alert">{state.error}</p>}

      <button className="btn" disabled={pending}>{pending ? 'Making your card…' : 'Get my card'}</button>
    </form>
  )
}
