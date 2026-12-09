import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import {
  STAFF_COOKIE, balanceOf, fillTemplate, formatPhone, getCardByPhone, getSettings, getStamps,
  isStaffSession, normalizePhone, siteOrigin, waLink,
} from '@/lib/loyalty/server'
import { redeemAction, stampAction, staffLogoutAction, undoStampAction } from '@/lib/loyalty/actions'
import { Brand, Notice, PrimaryButton, PublicPage, SecondaryLink, StampRow, inputClass, labelClass } from '@/components/loyalty/ui'
import { PinForm } from './PinForm'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Counter: stamp a card', robots: { index: false, follow: false } }

export default async function StampPage({
  searchParams,
}: {
  searchParams: Promise<{ phone?: string; ok?: string; error?: string }>
}) {
  const sp = await searchParams
  const s = await getSettings()
  const jar = await cookies()

  if (!isStaffSession(jar.get(STAFF_COOKIE)?.value, s.staff_pin_hash)) {
    return (
      <PublicPage>
        <Brand name={s.business_name} />
        <h1 className="font-display text-3xl font-bold mb-6">Counter sign-in</h1>
        <PinForm />
      </PublicPage>
    )
  }

  const digits = sp.phone ? normalizePhone(sp.phone) : null
  const card = digits ? await getCardByPhone(digits) : null
  const stamps = card ? await getStamps(card.id) : []
  const balance = balanceOf(stamps)
  const origin = await siteOrigin()

  return (
    <PublicPage>
      <div className="flex items-baseline justify-between">
        <Brand name={s.business_name} />
        <form action={staffLogoutAction}>
          <button className="text-sm font-semibold underline underline-offset-4 hover:text-terracotta cursor-pointer">Sign out</button>
        </form>
      </div>

      <h1 className="font-display text-3xl font-bold mb-5">Stamp a card</h1>
      {sp.ok && <Notice kind="ok">{sp.ok}</Notice>}
      {sp.error && <Notice kind="error">{sp.error}</Notice>}

      <form method="get" className="flex gap-2 mb-8">
        <label htmlFor="phone" className="sr-only">Customer phone</label>
        <input id="phone" name="phone" type="tel" inputMode="tel" required defaultValue={sp.phone ?? ''} placeholder="Customer phone" className={inputClass} />
        <button className="shrink-0 rounded-lg bg-espresso px-5 font-semibold text-cream hover:bg-terracotta hover:text-espresso active:translate-y-px cursor-pointer">Find</button>
      </form>

      {sp.phone && !card && (
        <div className="space-y-4">
          <p>No card for {digits ? formatPhone(digits) : 'that number'}. Ask the customer to scan the QR at the counter to join.</p>
          <SecondaryLink href={`${origin}/join`}>Open the sign-up page</SecondaryLink>
        </div>
      )}

      {card && (
        <section className="space-y-5">
          <div className="rounded-2xl bg-espresso text-cream p-5">
            <p className="font-display text-2xl font-bold">{card.display_name}</p>
            <p className="text-sm mb-4">{formatPhone(card.phone)}</p>
            <div className="rounded-xl bg-cream p-3">
              <StampRow balance={balance} needed={s.stamps_needed} />
            </div>
            <p className="mt-3 font-semibold">
              {balance >= s.stamps_needed ? `Reward ready. ${s.reward_text}.` : `${balance} of ${s.stamps_needed} stamps.`}
            </p>
          </div>

          <form action={stampAction} className="space-y-3">
            <input type="hidden" name="card_id" value={card.id} />
            <div>
              <label htmlFor="amount" className={labelClass}>
                Purchase amount (TT$){s.min_spend > 0 ? `, minimum ${s.min_spend}` : ', optional'}
              </label>
              <input id="amount" name="amount" type="number" inputMode="decimal" step="0.01" min="0" required={s.min_spend > 0} className={inputClass} />
            </div>
            <PrimaryButton type="submit">Add stamp</PrimaryButton>
          </form>

          {balance >= s.stamps_needed && (
            <form action={redeemAction}>
              <input type="hidden" name="card_id" value={card.id} />
              <button className="w-full rounded-lg bg-terracotta px-4 py-3.5 font-semibold text-espresso hover:bg-gold active:translate-y-px cursor-pointer">
                Give reward and reset card
              </button>
            </form>
          )}

          <div className="grid grid-cols-2 gap-3">
            <form action={undoStampAction}>
              <input type="hidden" name="card_id" value={card.id} />
              <button className="w-full rounded-lg border-2 border-espresso px-3 py-3 text-sm font-semibold hover:bg-espresso hover:text-cream active:translate-y-px cursor-pointer">
                Undo last stamp
              </button>
            </form>
            <SecondaryLink
              className="text-sm"
              href={waLink(card.phone, fillTemplate('Hi {name}, here is your {business} loyalty card: {link}', {
                name: card.display_name.split(' ')[0], business: s.business_name, link: `${origin}/card/${card.token}`,
              }))}
            >
              Send card link
            </SecondaryLink>
          </div>

          {stamps.length > 0 && (
            <div>
              <h2 className="font-semibold mb-2">Recent</h2>
              <ul className="text-sm divide-y divide-espresso/15">
                {stamps.slice(-5).reverse().map(row => (
                  <li key={row.id} className="flex justify-between py-2">
                    <span>{LABELS[row.kind]}{row.amount ? `, TT$${Number(row.amount).toFixed(2)}` : ''}</span>
                    <span>{new Date(row.created_at).toLocaleDateString('en-TT', { day: 'numeric', month: 'short' })}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </PublicPage>
  )
}

const LABELS = { stamp: 'Stamp', referral_bonus: 'Referral bonus', redeem: 'Reward redeemed', void: 'Stamp undone' } as const
