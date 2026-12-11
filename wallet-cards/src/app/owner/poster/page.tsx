import type { Metadata } from 'next'
import { PrintButton } from '@/components/PrintButton'
import { getCardSetup } from '@/lib/cardsetup'
import { qrSvg } from '@/lib/qr'
import { appUrl, requireOwner } from '@/lib/session'
import { lowerFirst } from '@/lib/ladder'

export const metadata: Metadata = { title: 'QR poster', robots: { index: false } }

// A counter poster in the card's own colours. Prints on one A5 or A4 page.
export default async function PosterPage() {
  const me = await requireOwner()
  const setup = await getCardSetup(me.business_id)
  if (!setup) throw new Error('Business setup missing')
  const { business: b, program: p } = setup
  const url = `${appUrl()}/j/${b.slug}`
  const qr = await qrSvg(url)

  return (
    <main className="owner-main">
      <div className="no-print poster-intro">
        <h1 className="title">Your QR poster</h1>
        <p className="muted">Print it and stand it by the till, or stick it on the mirror. On a phone, choose Print then Save as PDF to send it to a print shop.</p>
        <PrintButton label="Print poster" />
      </div>

      <article
        className="poster"
        style={{ ['--card-bg' as string]: b.bg_color, ['--card-fg' as string]: b.fg_color, ['--card-label' as string]: b.label_color }}
      >
        <h2 className="poster-headline">{b.name}</h2>
        <p className="poster-ask">Scan for your loyalty card</p>
        <p className="poster-offer">
          {p.stamps_needed} stamps = {lowerFirst(p.reward_text)}
          {p.head_start > 0 ? `. Your first ${p.head_start === 1 ? 'stamp is' : `${p.head_start} stamps are`} free when you join.` : '.'}
        </p>
        <div className="poster-qr" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`QR code for ${url}`} />
        <p className="poster-steps">Point your camera at the code, type your name and number, and the card is on your phone. No app to download.</p>
        <p className="poster-url">{url.replace(/^https?:\/\//, '')}</p>
      </article>
    </main>
  )
}
