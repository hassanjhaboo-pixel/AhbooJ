import type { Metadata } from 'next'
import QRCode from 'qrcode'
import { getSettings, siteOrigin } from '@/lib/loyalty/server'
import { PrintButton } from './PrintButton'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Counter QR poster', robots: { index: false, follow: false } }

// A5-ish sign for the counter. Print, laminate, stand it where people pay.
export default async function PosterPage() {
  const [s, origin] = await Promise.all([getSettings(), siteOrigin()])
  const joinUrl = `${origin}/join`
  const svg = await QRCode.toString(joinUrl, { type: 'svg', margin: 2, errorCorrectionLevel: 'M', color: { dark: '#2C1E16', light: '#00000000' } })

  return (
    <main className="min-h-full bg-warm-white py-8 print:py-0">
      <div className="mx-auto mb-6 flex max-w-[148mm] justify-end print:hidden">
        <PrintButton />
      </div>
      <article className="mx-auto flex w-[148mm] min-h-[210mm] flex-col justify-between bg-cream p-[12mm] text-espresso print:shadow-none shadow-card">
        <div>
          <p className="font-display text-2xl font-bold">{s.business_name}</p>
          <h1 className="font-display text-[34pt] font-bold leading-[1.05] mt-6">
            Collect {s.stamps_needed} stamps.<br />The next one&apos;s on us.
          </h1>
        </div>

        <div className="flex items-end gap-6">
          <div className="w-[62mm] shrink-0 bg-warm-white p-[2mm] [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
          <ol className="space-y-2 text-base font-medium pb-1">
            <li>1. Scan with your camera</li>
            <li>2. Add your name and number</li>
            <li>3. Your card is on your phone</li>
          </ol>
        </div>

        <p className="text-sm">
          {s.min_spend > 0 ? `One stamp per purchase of TT$${s.min_spend} or more. ` : 'One stamp per purchase. '}
          No app to download. {joinUrl.replace(/^https?:\/\//, '')}
        </p>
      </article>
    </main>
  )
}
