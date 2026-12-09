import type { Metadata } from 'next'
import { getSettings } from '@/lib/loyalty/server'
import { Brand, PublicPage } from '@/components/loyalty/ui'
import { JoinForm } from './JoinForm'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Get your loyalty card' }

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { ref } = await searchParams
  const s = await getSettings()

  return (
    <PublicPage>
      <Brand name={s.business_name} />
      <h1 className="font-display text-4xl font-bold leading-tight mb-3">Get your loyalty card</h1>
      <p className="text-base mb-8">
        Collect {s.stamps_needed} stamps and {s.reward_text.charAt(0).toLowerCase() + s.reward_text.slice(1)}.
        {s.min_spend > 0 ? ` One stamp for every purchase of TT$${s.min_spend} or more.` : ' One stamp for every purchase.'}
      </p>
      <JoinForm referral={ref?.slice(0, 12) ?? ''} />
    </PublicPage>
  )
}
