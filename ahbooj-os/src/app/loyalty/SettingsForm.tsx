'use client'

import { useActionState } from 'react'
import { saveSettingsAction, type FormState } from '@/lib/loyalty/actions'
import type { LoyaltySettings } from '@/lib/loyalty/server'

const field = 'w-full rounded-lg border-2 border-espresso/20 bg-warm-white px-3 py-2 text-sm focus:border-espresso focus:outline-none'
const label = 'block text-sm font-semibold mb-1'

export function SettingsForm({ settings: s }: { settings: LoyaltySettings }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSettingsAction, {})

  return (
    <form action={action} className="space-y-4">
      {state.error && <p role="alert" className="rounded-lg bg-status-red text-white px-3 py-2 text-sm font-medium">{state.error}</p>}
      {state.ok && <p role="status" className="rounded-lg bg-espresso text-cream px-3 py-2 text-sm font-medium">{state.ok}</p>}

      <div>
        <label className={label} htmlFor="business_name">Business name on cards</label>
        <input id="business_name" name="business_name" defaultValue={s.business_name} className={field} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={label} htmlFor="stamps_needed">Stamps for a reward</label>
          <input id="stamps_needed" name="stamps_needed" type="number" min={1} max={50} defaultValue={s.stamps_needed} className={field} />
        </div>
        <div>
          <label className={label} htmlFor="min_spend">Min. spend (TT$)</label>
          <input id="min_spend" name="min_spend" type="number" min={0} step="0.01" defaultValue={s.min_spend} className={field} />
        </div>
      </div>

      <div>
        <label className={label} htmlFor="reward_text">Reward</label>
        <input id="reward_text" name="reward_text" defaultValue={s.reward_text} className={field} />
        <p className="text-xs mt-1">Shown on the card, e.g. &quot;Your next dessert is free (up to TT$60)&quot;.</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className={label} htmlFor="referral_bonus">Referral stamps</label>
          <input id="referral_bonus" name="referral_bonus" type="number" min={0} max={10} defaultValue={s.referral_bonus} className={field} />
        </div>
        <div>
          <label className={label} htmlFor="rebook_days">Nudge after (days)</label>
          <input id="rebook_days" name="rebook_days" type="number" min={1} defaultValue={s.rebook_days} className={field} />
        </div>
        <div>
          <label className={label} htmlFor="lapsed_days">Gone quiet (days)</label>
          <input id="lapsed_days" name="lapsed_days" type="number" min={2} defaultValue={s.lapsed_days} className={field} />
        </div>
      </div>

      <div>
        <label className={label} htmlFor="whatsapp_number">Your WhatsApp number</label>
        <input id="whatsapp_number" name="whatsapp_number" type="tel" defaultValue={s.whatsapp_number ?? ''} placeholder="868 555 1234" className={field} />
        <p className="text-xs mt-1">Adds an &quot;Order on WhatsApp&quot; button to every card.</p>
      </div>

      <div>
        <label className={label} htmlFor="reminder_template">Nudge message</label>
        <textarea id="reminder_template" name="reminder_template" rows={4} defaultValue={s.reminder_template} className={field} />
        <p className="text-xs mt-1">Fill-ins: {'{name} {business} {stamps} {needed} {link}'}</p>
      </div>

      <div>
        <label className={label} htmlFor="new_pin">{s.staff_pin_hash ? 'Change staff PIN' : 'Set staff PIN'}</label>
        <input id="new_pin" name="new_pin" type="password" inputMode="numeric" autoComplete="new-password" placeholder="4 to 8 digits" className={field} />
        <p className="text-xs mt-1">{s.staff_pin_hash ? 'Leave blank to keep the current PIN.' : 'Staff need this to stamp cards.'}</p>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-espresso px-4 py-2.5 text-sm font-semibold text-cream hover:bg-terracotta hover:text-espresso active:translate-y-px disabled:bg-espresso/60 cursor-pointer"
      >
        {pending ? 'Saving…' : 'Save settings'}
      </button>
    </form>
  )
}
