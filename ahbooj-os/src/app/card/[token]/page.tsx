import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { balanceOf, fillTemplate, getCardByToken, getSettings, getStamps, siteOrigin, waLink } from '@/lib/loyalty/server'
import { Brand, Notice, PublicPage, SecondaryLink, StampRow } from '@/components/loyalty/ui'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'My loyalty card', robots: { index: false, follow: false } }

export default async function CardPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ new?: string }>
}) {
  const { token } = await params
  const { new: isNew } = await searchParams
  const card = await getCardByToken(token)
  if (!card) notFound()

  const [s, stamps, origin] = await Promise.all([getSettings(), getStamps(card.id), siteOrigin()])
  const balance = balanceOf(stamps)
  const unlocked = balance >= s.stamps_needed
  const toGo = Math.max(0, s.stamps_needed - balance)
  const referralUrl = `${origin}/join?ref=${card.referral_code}`
  const shareText = fillTemplate('Get a loyalty card at {business} and start collecting stamps: {link}', {
    business: s.business_name, link: referralUrl,
  })
  const firstName = card.display_name.split(' ')[0]

  return (
    <PublicPage>
      <Brand name={s.business_name} />
      {isNew && <Notice kind="ok">Your card is ready. Save this page to your Home Screen so it is always one tap away.</Notice>}

      <section className="rounded-2xl bg-espresso text-cream p-6 mb-6">
        <p className="text-sm font-semibold">Loyalty card</p>
        <p className="font-display text-3xl font-bold mt-1 mb-5">{firstName}</p>
        <div className="rounded-xl bg-cream p-4 mb-4">
          <StampRow balance={balance} needed={s.stamps_needed} />
        </div>
        <p className="text-lg font-semibold">
          {unlocked ? 'Reward ready. Show this card at the counter.' : `${toGo} more ${toGo === 1 ? 'stamp' : 'stamps'} to go.`}
        </p>
        <p className="mt-1">{s.reward_text}</p>
        <p className="text-sm mt-3">Card number ending {card.phone.slice(-4)}</p>
      </section>

      {s.whatsapp_number && (
        <SecondaryLink href={waLink(s.whatsapp_number, `Hi ${s.business_name}, I'd like to place an order.`)} className="mb-6">
          Order on WhatsApp
        </SecondaryLink>
      )}

      <section className="border-t-2 border-espresso pt-5 mb-6">
        <h2 className="font-display text-xl font-bold mb-2">Bring a friend, earn a stamp</h2>
        <p className="text-sm mb-3">
          Send a friend your link. After their first purchase you get {s.referral_bonus} bonus {s.referral_bonus === 1 ? 'stamp' : 'stamps'}.
        </p>
        <p className="rounded-lg bg-warm-white px-3 py-2 text-sm font-mono break-all mb-3">{referralUrl}</p>
        <SecondaryLink href={waLink(null, shareText)}>Share on WhatsApp</SecondaryLink>
      </section>

      <section className="border-t-2 border-espresso pt-5 text-sm space-y-2">
        <h2 className="font-display text-xl font-bold">Keep your card handy</h2>
        <p><b>iPhone:</b> tap the Share button in Safari, then Add to Home Screen.</p>
        <p><b>Android:</b> tap the menu in Chrome, then Add to Home screen.</p>
        <p>At the counter, just give us your phone number. Your stamps are saved to it.</p>
      </section>
    </PublicPage>
  )
}
